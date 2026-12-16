import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireLearner } from '@/lib/digitika-access';

// GET /api/students/[studentId]/referral-code
//
// Returns the student's existing referral code, creating one on first
// request. Referral codes are plain DiscountRule rows (isReferral: true,
// referrerStudentId set) so they redeem through the exact same
// /api/discounts/validate + enrollment flow every other promo code uses —
// no new checkout logic needed.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await params;
  const who = await requireLearner(req, studentId);
  if ('response' in who) return who.response;
  const { student } = who;
  const id = student.id;

  let rule = await prisma.discountRule.findFirst({
    where: { referrerStudentId: id, isReferral: true },
  });

  if (!rule) {
    const code = `REF-${id.replace('DGT-', '')}`;
     rule = await prisma.discountRule.create({
      data: {
        name: `Referral: ${student.fullName}`,
        code,
        description: `Referral: ${student.fullName} (${id})`,
        discountPct: 10, // default; admins can adjust in the Discounts panel like any other code
        isReferral: true,
        referrerStudentId: id,
        active: true,
        maxUses: 20, // default cap; admins can raise/remove it in the Discounts panel like any other code
      },
    });
  }

  return NextResponse.json({
    code: rule.code,
    discountPct: rule.discountPct,
    usedCount: rule.usedCount,
    active: rule.active,
  });
}
