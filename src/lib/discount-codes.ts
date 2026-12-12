import { prisma } from '@/lib/db';

/**
 * One check for a discount code, used by the public checkout (/api/enrollments), the code
 * preview (/api/discounts/validate) and staff enrollment (/api/admin/enrollments), so a
 * code means the same thing wherever it is typed. The price always comes from the course
 * row, never from the browser.
 */

export interface AppliedDiscount {
  ruleId: bigint;
  code: string;
  name: string;
  discountPct: number | null;
  /** Shillings taken off the price. */
  discountAmount: number;
  /** Price after the discount. */
  total: number;
  /** Uses left after this one, or null when unlimited. */
  remaining: number | null;
}

export type DiscountResult = { ok: true; discount: AppliedDiscount } | { ok: false; error: string; status: number };

export function discountedPrice(price: number, rule: { discountPct: number | null; discountAmount: number | null }): number {
  if (rule.discountPct != null) return Math.round(price * (1 - rule.discountPct / 100));
  if (rule.discountAmount != null) return Math.max(0, price - rule.discountAmount);
  return price;
}

export async function resolveDiscount(input: {
  code?: string | null;
  ruleId?: string | bigint | null;
  courseId: string;
  price: number;
  now?: Date;
}): Promise<DiscountResult> {
  const code = input.code?.trim().toUpperCase();
  if (!code && input.ruleId == null) return { ok: false, error: 'Enter a discount code', status: 400 };
  const rule = await prisma.discountRule.findUnique({
    where: input.ruleId != null ? { id: BigInt(input.ruleId) } : { code: code! },
    include: { _count: { select: { enrollments: true } } },
  });
  if (!rule || !rule.active || (code && rule.code !== code)) {
    return { ok: false, error: 'Invalid or expired discount code', status: 400 };
  }
  const now = input.now ?? new Date();
  if (rule.validFrom && now < rule.validFrom) return { ok: false, error: 'Discount code is not yet active', status: 400 };
  if (rule.validUntil && now > rule.validUntil) return { ok: false, error: 'Discount code has expired', status: 400 };
  if (rule.courseId && rule.courseId !== input.courseId) {
    return { ok: false, error: 'Discount code does not apply to this course', status: 400 };
  }
  if (rule.maxUses != null && rule._count.enrollments >= rule.maxUses) {
    return { ok: false, error: 'Discount code has reached its usage limit', status: 409 };
  }
  const total = discountedPrice(input.price, rule);
  return {
    ok: true,
    discount: {
      ruleId: rule.id,
      code: rule.code,
      name: rule.name,
      discountPct: rule.discountPct,
      discountAmount: input.price - total,
      total,
      remaining: rule.maxUses != null ? Math.max(0, rule.maxUses - rule._count.enrollments) : null,
    },
  };
}

/** The enrollment columns that record an applied discount. */
export function discountColumns(d: AppliedDiscount | null) {
  return d
    ? { discountRuleId: d.ruleId, discountCode: d.code, discountPct: d.discountPct, discountAmount: d.discountAmount }
    : { discountRuleId: null, discountCode: null, discountPct: null, discountAmount: null };
}
