import { SUBSCRIPTIONS_API_URL } from '@/lib/constants';
import { MASKANI, POWER_SUITE, productNameForServiceTag } from '@/config/services';

// Server-only fetch from subscriptions-api's public plan catalogue. It is never called from the
// browser: subscriptions-api's CORS allowlist does not include this site, so it stays server side.

interface RawPlan {
  planCode: string;
  name: string;
  description: string;
  billingCycle: string;
  basePrice: number;
  setupFee: number;
  currency: string;
  isActive: boolean;
  isPublic: boolean;
  serviceTag: string;
  freeTrialDays: number;
  tierOrder: number;
  tierLimits?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  discountRules?: { type?: string; min_months?: number; free_months?: number }[];
}

export interface ProductPricing {
  key: string;
  name: string;
  fromPrice: number;
  currency: string;
  description: string;
  freeTrialDays: number;
}

export interface TierPricing {
  code: string;
  name: string;
  price: number;
  setupFee: number;
  currency: string;
  waiverMonths: number;
  freeMonths: number;
  limits: Record<string, number>;
  description: string;
}

export interface CreditPack {
  code: string;
  units: number;
  price: number;
}

// Display names come from the product config so a product is named the same everywhere.
// Tags with no product there (an API-only plan) fall back to a title-cased tag.
const EXTRA_NAMES: Record<string, string> = { etims_api: 'eTIMS API' };

// Display order follows the product list on /services, extras last.
const PRODUCT_ORDER = [...POWER_SUITE, MASKANI].map((p) => p.serviceTag).filter(Boolean) as string[];

// The catalogue pages at 20 by default; one page of 200 holds every plan.
async function fetchPlans(): Promise<RawPlan[]> {
  const res = await fetch(`${SUBSCRIPTIONS_API_URL}/api/v1/plans?active=true&limit=200`, {
    next: { revalidate: 3600 },
  });
  if (!res.ok) return [];
  const body = (await res.json()) as { data: RawPlan[] };
  return (body.data ?? []).filter((p) => p.isPublic && p.isActive && p.billingCycle === 'MONTHLY');
}

export async function fetchPublicPricing(): Promise<ProductPricing[]> {
  try {
    const plans = await fetchPlans();

    const cheapestByTag = new Map<string, RawPlan>();
    for (const plan of plans) {
      const current = cheapestByTag.get(plan.serviceTag);
      if (!current || plan.basePrice < current.basePrice) {
        cheapestByTag.set(plan.serviceTag, plan);
      }
    }

    const products: ProductPricing[] = Array.from(cheapestByTag.entries()).map(([tag, plan]) => ({
      key: tag,
      name: productNameForServiceTag(tag) ?? EXTRA_NAMES[tag] ?? tag.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      fromPrice: plan.basePrice,
      currency: plan.currency,
      description: plan.description,
      freeTrialDays: plan.freeTrialDays,
    }));

    products.sort((a, b) => {
      const ai = PRODUCT_ORDER.indexOf(a.key);
      const bi = PRODUCT_ORDER.indexOf(b.key);
      if (ai === -1 && bi === -1) return a.name.localeCompare(b.name);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });

    return products;
  } catch {
    return [];
  }
}

function toTier(plan: RawPlan, name: string): TierPricing {
  const limits: Record<string, number> = {};
  for (const [k, v] of Object.entries(plan.tierLimits ?? {})) {
    if (typeof v === 'number') limits[k] = v;
  }
  const waiver = Number(plan.metadata?.setup_fee_waiver_min_months);
  const prepay = (plan.discountRules ?? []).find((r) => r.type === 'PREPAY_FREE_MONTHS');
  return {
    code: plan.planCode,
    name,
    price: plan.basePrice,
    setupFee: plan.setupFee,
    currency: plan.currency,
    waiverMonths: Number.isFinite(waiver) && waiver > 0 ? waiver : 6,
    freeMonths: prepay?.free_months ?? 0,
    limits,
    description: plan.description,
  };
}

// The tiers of one family, cheapest first, each named by its tier word: "MarketFlow Growth" is
// shown as "Growth", "PowerSuite Retail (Duka) Professional" as "Pro".
function tiersOf(plans: RawPlan[], match: (code: string) => boolean): TierPricing[] {
  return plans
    .filter((p) => match(p.planCode))
    .sort((a, b) => a.tierOrder - b.tierOrder)
    .map((p) => {
      const word = p.name.trim().split(/\s+/).pop() ?? p.name;
      return toTier(p, word === 'Professional' ? 'Pro' : word);
    });
}

export interface TierPricingSet {
  duka: TierPricing[];
  hosp: TierPricing[];
  marketflow: TierPricing[];
}

export async function fetchTierPricing(): Promise<TierPricingSet> {
  try {
    const plans = await fetchPlans();
    return {
      duka: tiersOf(plans, (c) => c.startsWith('POWERSUITE_DUKA_')),
      hosp: tiersOf(plans, (c) => c.startsWith('POWERSUITE_HOSP_')),
      marketflow: tiersOf(plans, (c) => c.startsWith('MARKETFLOW_')),
    };
  } catch {
    return { duka: [], hosp: [], marketflow: [] };
  }
}

export async function fetchAICreditPacks(): Promise<CreditPack[]> {
  try {
    const res = await fetch(`${SUBSCRIPTIONS_API_URL}/api/v1/credits/catalog`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const body = (await res.json()) as {
      services?: { service: string; bundles?: { code: string; units: number; price_kes: number }[] }[];
    };
    const ai = (body.services ?? []).find((s) => s.service === 'ai_credits');
    return (ai?.bundles ?? []).map((b) => ({ code: b.code, units: b.units, price: b.price_kes }));
  } catch {
    return [];
  }
}
