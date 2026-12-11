import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { reconcileTreasuryIntent, ReconcileError } from '@/lib/treasury-reconcile';

const bodySchema = z.object({
  // The treasury payment intent id (Treasury, Payments, or the payment's receipt).
  intentId: z.string().trim().uuid('Use the treasury payment id'),
});

/**
 * POST /api/admin/enrollments/[id]/reconcile: apply an online payment that treasury shows as
 * succeeded but this enrollment never received. Books nothing in treasury (the money is already
 * there) and is idempotent with the payment event, so it is safe to run more than once.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePermission(req, digitikaPerm('installments', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'Invalid enrollment id' }, { status: 400 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (err) {
    const msg = err instanceof z.ZodError ? err.issues[0]?.message : 'Body is not valid JSON';
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  try {
    const result = await reconcileTreasuryIntent(BigInt(id), body.intentId, guard.session.accessToken);
    if (result.alreadyApplied) return NextResponse.json({ ok: true, alreadyApplied: true });
    const a = result.applied!;
    return NextResponse.json({
      ok: true,
      installmentNo: a.installmentNo,
      amount: a.amount,
      amountPaid: a.amountPaid,
      remainingBalance: a.remainingBalance,
    });
  } catch (err) {
    if (err instanceof ReconcileError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
