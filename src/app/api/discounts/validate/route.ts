// POST /api/discounts/validate: previews a discount code on a course, for the public
// enrollment form and the staff enrollment form. The same check runs again when the
// enrollment is saved (src/lib/discount-codes.ts), with the price read from the course row.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { resolveDiscount } from '@/lib/discount-codes';

const schema = z.object({
  code: z.string().trim().min(1),
  courseId: z.string().min(1),
  // Ignored: older clients sent the price; it now comes from the course.
  amount: z.number().int().optional(),
});

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ valid: false, error: 'Enter a code and pick a course' });
  const { code, courseId } = parsed.data;

  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { price: true } });
  if (!course) return NextResponse.json({ valid: false, error: 'Course not found' });

  const result = await resolveDiscount({ code, courseId, price: course.price });
  if (!result.ok) return NextResponse.json({ valid: false, error: result.error });
  const d = result.discount;
  return NextResponse.json({
    valid: true,
    ruleId: d.ruleId.toString(),
    code: d.code,
    name: d.name,
    discountPct: d.discountPct,
    discountAmount: d.discountAmount,
    discountedAmount: d.total,
    remaining: d.remaining,
    remainingSlots: d.remaining,
  });
}
