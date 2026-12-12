'use client';

import { useState } from 'react';
import { BadgePercent, Loader2 } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

/** A code the server accepted for one course, priced from the course row (resolveDiscount). */
export interface ValidatedDiscount {
  ruleId: string;
  code: string;
  name: string;
  discountPct?: number | null;
  /** Shillings taken off the course price. */
  saving: number;
  discountedTotal: number;
  remaining: number | null;
}

/** State for one discount code box. The public checkout and the staff enrollment form both use
 *  it, so a code is checked the same way (POST /api/discounts/validate) on either side. */
export function useDiscountCode(courseId: string | undefined) {
  const [input, setInput] = useState('');
  const [validating, setValidating] = useState(false);
  const [discount, setDiscount] = useState<ValidatedDiscount | null>(null);
  const [error, setError] = useState('');

  async function apply() {
    const code = input.trim();
    if (!code || !courseId) return;
    setValidating(true);
    setError('');
    setDiscount(null);
    try {
      const res = await fetch('/api/discounts/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, courseId }),
      });
      const data = await res.json();
      if (!data.valid) {
        setError(data.error ?? 'Invalid code');
        return;
      }
      setDiscount({
        ruleId: data.ruleId,
        code: data.code,
        name: data.name,
        discountPct: data.discountPct,
        saving: data.discountAmount ?? 0,
        discountedTotal: data.discountedAmount,
        remaining: data.remaining ?? null,
      });
    } catch {
      setError('Could not validate code. Please try again.');
    } finally {
      setValidating(false);
    }
  }

  function clear() {
    setDiscount(null);
    setInput('');
    setError('');
  }

  return { input, setInput, validating, discount, error, setError, apply, clear };
}

export type DiscountCodeState = ReturnType<typeof useDiscountCode>;

export function DiscountCodeField({ state, currency, label = 'Have a promo code?' }: {
  state: DiscountCodeState;
  currency: string;
  label?: string;
}) {
  const { input, setInput, validating, discount, error, setError, apply, clear } = state;
  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-muted-foreground block">{label}</label>
      {discount ? (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/8 px-3 py-2.5">
          <BadgePercent className="h-4 w-4 text-emerald-600 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{discount.code}: {discount.name}</p>
            <p className="text-[10px] text-emerald-600">
              {discount.discountPct ? `${discount.discountPct}% off · ` : ''}
              Saves <strong>{formatCurrency(discount.saving, currency)}</strong>, new total {formatCurrency(discount.discountedTotal, currency)}
              {discount.remaining != null && ` · ${discount.remaining} use${discount.remaining !== 1 ? 's' : ''} left`}
            </p>
          </div>
          <button type="button" onClick={clear} className="text-xs text-muted-foreground hover:text-foreground transition-colors">Remove</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => { setInput(e.target.value.toUpperCase()); setError(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }}
            placeholder="e.g. EARLY10"
            aria-label="Discount code"
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="button"
            onClick={apply}
            disabled={validating || !input.trim()}
            className="px-3 py-2 rounded-lg bg-muted border border-border text-xs font-bold hover:bg-accent transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            {validating ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Apply'}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
