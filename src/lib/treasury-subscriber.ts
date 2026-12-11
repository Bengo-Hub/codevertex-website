// Background NATS subscriber that listens for treasury.payment.succeeded events
// and updates the local Prisma DB so the enrollment success page shows correct payment status.
// Runs in the Next.js Node.js process via instrumentation.ts.
// Stream: treasury  Subject: treasury.payment.succeeded  Consumer: codevertex-website-treasury

import { prisma } from './db';
import { ensureDurableConsumer } from './nats-consumer';
import { provisionEnrollmentAccounts } from './portal-accounts';
import { applyEnrollmentPayment, DuplicatePayment, publishPaymentReceipt, PaymentRejected, treasuryIntentKey } from './enrollment-payments';

interface TreasuryEventEnvelope {
  id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  tenant_id: string;
  tenant_slug: string;
  payload: {
    reference_id?: string;
    reference_type?: string;
    amount?: string;
    currency?: string;
    payment_method?: string;
    status?: string;
    provider?: string;
    provider_reference?: string;
    intent_id?: string;
  };
  timestamp: string;
  version?: string;
}

export async function startTreasuryEventSubscriber(): Promise<void> {
  const NATS_URL = process.env.EVENTS_NATS_URL;
  if (!NATS_URL) {
    console.log('[treasury-subscriber] EVENTS_NATS_URL not set — skipping subscriber');
    return;
  }

  const { connect, StringCodec, AckPolicy, DeliverPolicy } = await import('nats');
  const sc = StringCodec();

  const attemptConnect = async (): Promise<void> => {
    let nc: Awaited<ReturnType<typeof connect>> | null = null;
    try {
      nc = await connect({
        servers: NATS_URL,
        timeout: 5000,
        maxReconnectAttempts: -1,
        reconnectTimeWait: 2000,
      });

      console.log('[treasury-subscriber] connected to NATS');

      const jsm = await nc.jetstreamManager();
      const js = nc.jetstream();

      // Reuse the durable consumer as it is, or create it when missing (src/lib/nats-consumer.ts).
      await ensureDurableConsumer(jsm.consumers, 'treasury', {
        durable_name: 'codevertex-website-treasury',
        filter_subject: 'treasury.payment.succeeded',
        ack_policy: AckPolicy.Explicit,
        deliver_policy: DeliverPolicy.New,
      });

      const consumer = await js.consumers.get('treasury', 'codevertex-website-treasury');
      const messages = await consumer.consume();

      console.log('[treasury-subscriber] subscribed to treasury.payment.succeeded');

      (async () => {
        for await (const msg of messages) {
          try {
            const raw = sc.decode(msg.data);
            const event: TreasuryEventEnvelope = JSON.parse(raw);

            if (event.event_type !== 'payment.succeeded') {
              msg.ack();
              continue;
            }

            const { reference_id, reference_type, amount, provider_reference } = event.payload;

            if (reference_type !== 'digitika_enrollment' || !reference_id) {
              msg.ack();
              continue;
            }

            const match = reference_id.match(/^DGT-(\d+)-/);
            if (!match) {
              msg.ack();
              continue;
            }

            const enrollmentId = BigInt(match[1]);
            const paidAmount = amount ? parseFloat(amount) : 0;

            await updateEnrollmentPayment(enrollmentId, paidAmount, provider_reference ?? null, event.id, event.payload.intent_id ?? event.aggregate_id ?? null);
            msg.ack();
          } catch (err) {
            console.error('[treasury-subscriber] error processing message:', err);
            // Don't ack — JetStream will redeliver
          }
        }
      })().catch((err) => {
        console.error('[treasury-subscriber] subscription loop error:', err);
      });

      nc.closed().then(() => {
        console.log('[treasury-subscriber] NATS connection closed, reconnecting in 5s...');
        setTimeout(attemptConnect, 5000);
      });
    } catch (err) {
      console.warn('[treasury-subscriber] connect failed, retrying in 10s:', err);
      if (nc) {
        nc.close().catch(() => {});
      }
      setTimeout(attemptConnect, 10000);
    }
  };

  attemptConnect().catch(() => {});
}

async function updateEnrollmentPayment(
  enrollmentId: bigint,
  paidAmount: number,
  paymentRef: string | null,
  eventId: string,
  intentId: string | null,
): Promise<void> {
  // Idempotency per platform-standards/idempotency-and-outbox: keyed on the payment itself
  // (the treasury intent, shared with the admin reconcile action), never on enrollment state,
  // which would swallow a genuine later installment. The claim is written in the same
  // transaction as the payment (applyEnrollmentPayment). It used to be committed first, on its
  // own: when the payment then failed, the redelivery found the claim and was acked as a
  // "duplicate", losing the payment (Brendah Chebet, 11 Dec 2026). Older claims were keyed on
  // the event id, which still counts as seen.
  const claim = {
    key: treasuryIntentKey(intentId ?? eventId),
    source: 'treasury-nats',
    alsoSeen: [eventId],
  };

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: { installments: { where: { status: { not: 'paid' } }, orderBy: { installmentNo: 'asc' }, take: 1 } },
  });
  if (!enrollment) {
    console.error('[treasury-subscriber] enrollment not found:', enrollmentId.toString());
    return;
  }

  // The amount treasury says was paid; an event without one counts as the next installment
  // (or the full first payment of an upfront enrollment).
  const received = Math.round(paidAmount > 0 ? paidAmount : (enrollment.installments[0]?.amount ?? enrollment.amount));
  let applied;
  try {
    applied = await applyEnrollmentPayment(enrollmentId, received, { paymentRef, claim });
  } catch (err) {
    if (err instanceof DuplicatePayment) {
      console.log(`[treasury-subscriber] duplicate delivery ignored: ${err.key}`);
      return;
    }
    if (err instanceof PaymentRejected) {
      console.warn(`[treasury-subscriber] enrollment ${enrollmentId}: ${err.message} (ref=${paymentRef})`);
      return;
    }
    throw err;
  }
  publishPaymentReceipt(applied, paymentRef).catch((err) =>
    console.error('[treasury-subscriber] receipt event failed:', err)
  );

  // First confirmed payment: the learner (and a minor's guardian) get their portal accounts.
  // Idempotent, so later installments just find the accounts already there.
  provisionEnrollmentAccounts(enrollmentId).catch((err) =>
    console.error('[treasury-subscriber] portal account provisioning failed:', err)
  );

  console.log(`[treasury-subscriber] enrollment ${enrollmentId} payment recorded (ref=${paymentRef})`);
}
