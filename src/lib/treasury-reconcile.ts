import { TREASURY } from '@/lib/constants';
import { prisma } from '@/lib/db';
import { provisionEnrollmentAccounts } from '@/lib/portal-accounts';
import {
  applyEnrollmentPayment,
  DuplicatePayment,
  PaymentRejected,
  publishPaymentReceipt,
  treasuryIntentKey,
  type AppliedPayment,
} from '@/lib/enrollment-payments';

// Applies an online payment that treasury holds as succeeded but the enrollment never received
// (the NATS event was lost or the subscriber was down). Nothing is booked in treasury: the money
// is already there. The payment is applied under the same idempotency key the subscriber uses
// (the treasury intent id), so a late event and a reconcile can never both count it.

const TREASURY_API_URL = process.env.TREASURY_API_URL ?? 'https://booksapi.codevertexafrica.com';

export interface TreasuryIntent {
  id: string;
  status: string;
  amount: string | number;
  currency: string;
  reference_id?: string;
  reference_type?: string;
  metadata?: Record<string, unknown> | null;
}

export class ReconcileError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** The checks a treasury intent must pass before it may be applied to this enrollment. */
export function checkIntentForEnrollment(intent: TreasuryIntent, enrollmentId: bigint, currency: string): { amount: number; paymentRef: string } {
  if (intent.status !== 'succeeded') throw new ReconcileError(`Treasury shows this payment as ${intent.status}, not succeeded.`, 409);
  if (intent.reference_type !== 'digitika_enrollment') throw new ReconcileError('This treasury payment is not for a Digitika enrollment.', 400);
  const m = /^DGT-(\d+)-/.exec(intent.reference_id ?? '');
  if (!m || BigInt(m[1]) !== enrollmentId) throw new ReconcileError('This treasury payment belongs to another enrollment.', 400);
  if (intent.currency !== currency) throw new ReconcileError(`Currency ${intent.currency} does not match the enrollment (${currency}).`, 400);
  const amount = Math.round(Number(intent.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new ReconcileError('Treasury shows no amount for this payment.', 400);
  const meta = intent.metadata ?? {};
  const receipt = [meta.mpesa_receipt, meta.provider_reference].find((v) => typeof v === 'string' && v.trim()) as string | undefined;
  return { amount, paymentRef: receipt ?? intent.id };
}

async function fetchIntent(intentId: string, accessToken: string): Promise<TreasuryIntent> {
  const res = await fetch(
    `${TREASURY_API_URL}/api/v1/${encodeURIComponent(TREASURY.tenant)}/payments/intents/${encodeURIComponent(intentId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) },
  );
  if (res.status === 404) throw new ReconcileError('Treasury has no payment with that id.', 404);
  if (res.status === 401 || res.status === 403) throw new ReconcileError('Treasury refused the lookup for this account.', 403);
  if (!res.ok) throw new ReconcileError(`Treasury lookup failed (${res.status}).`, 502);
  const body = (await res.json()) as TreasuryIntent | { data: TreasuryIntent };
  return 'data' in body ? body.data : body;
}

export async function reconcileTreasuryIntent(
  enrollmentId: bigint,
  intentId: string,
  accessToken: string,
): Promise<{ applied: AppliedPayment | null; alreadyApplied: boolean }> {
  const enrollment = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, select: { id: true, currency: true } });
  if (!enrollment) throw new ReconcileError('Enrollment not found.', 404);

  const intent = await fetchIntent(intentId.trim(), accessToken);
  const { amount, paymentRef } = checkIntentForEnrollment(intent, enrollmentId, enrollment.currency);

  let applied: AppliedPayment;
  try {
    applied = await applyEnrollmentPayment(enrollmentId, amount, {
      paymentRef,
      claim: { key: treasuryIntentKey(intent.id), source: 'treasury-reconcile' },
    });
  } catch (err) {
    if (err instanceof DuplicatePayment) return { applied: null, alreadyApplied: true };
    if (err instanceof PaymentRejected) throw new ReconcileError(err.message, 409);
    throw err;
  }

  publishPaymentReceipt(applied, paymentRef).catch((err) => console.error('[treasury-reconcile] receipt event failed:', err));
  provisionEnrollmentAccounts(enrollmentId).catch((err) => console.error('[treasury-reconcile] portal accounts failed:', err));
  console.log(`[treasury-reconcile] enrollment ${enrollmentId} applied treasury intent ${intent.id} (ref=${paymentRef})`);
  return { applied, alreadyApplied: false };
}
