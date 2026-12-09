import type { Metadata } from 'next';
import { JsonLd, productOffersJsonLd } from '@/lib/json-ld';
import { pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageIntro } from '@/components/site/PageIntro';
import { CTASection } from '@/components/home/CTASection';
import { formatCurrency } from '@/lib/utils';
import { fetchAICreditPacks, fetchPublicPricing, fetchTierPricing, type TierPricing } from '@/lib/subscriptions';
import { GENERAL_DOCS, MASKANI, POWER_SUITE } from '@/config/services';
import { SSO_URL, docsUrl } from '@/lib/constants';

export const metadata: Metadata = pageMetadata({
  title: 'Pricing',
  description: 'Live monthly prices for the Codevertex PowerSuite POS, MarketFlow and every other product, straight from our billing system.',
  path: '/pricing',
});

// Live catalogue data: refetched hourly.
export const revalidate = 3600;

// Who each tier suits, keyed by the tier word at the end of its plan code.
const POS_BEST_FOR: Record<string, string> = {
  LITE: 'Kiosks, small salons, barbers and small cafés with one counter',
  BASIC: 'One shop or outlet moving off paper and Excel',
  PRO: 'Growing businesses that want online orders, delivery and customer follow-up',
  GOLD: '2 or more branches or 10 or more staff, with payroll and full accounts',
};

const MARKETFLOW_BEST_FOR: Record<string, string> = {
  STARTER: 'Trying lead capture',
  LITE: 'A first campaign and the AI chat assistant',
  GROWTH: 'Daily WhatsApp enquiries and a full sales pipeline',
  PRO: 'Sales teams and busy businesses',
  BUSINESS: 'Agencies and businesses with several brands',
};

// Products shown in full above, so the "from" list leaves them out.
const TIERED_TAGS = new Set(['pos', 'marketflow']);

function tierKey(code: string) {
  return code.split('_').pop() ?? code;
}

function count(n: number | undefined) {
  if (n === undefined) return undefined;
  return n < 0 ? 'Unlimited' : n.toLocaleString('en-KE');
}

// A limit line, with the Hosp value beside it when the hospitality edition differs.
function limitLine(label: string, key: string, duka: TierPricing, hosp?: TierPricing) {
  const d = count(duka.limits[key]);
  if (d === undefined) return null;
  const h = hosp ? count(hosp.limits[key]) : undefined;
  return h && h !== d ? `${d} ${label} (Hosp ${h})` : `${d} ${label}`;
}

function TierCard({ tier, bestFor, lines, highlight }: { tier: TierPricing; bestFor?: string; lines: (string | null)[]; highlight?: boolean }) {
  return (
    <li className={`flex flex-col rounded-xl border bg-card p-5 ${highlight ? 'border-primary shadow-md' : 'border-border'}`}>
      <h3 className="font-display text-lg font-bold text-primary">{tier.name}</h3>
      {bestFor && <p className="mt-1 min-h-10 text-sm text-muted-foreground">{bestFor}</p>}
      <p className="mt-4 font-display text-3xl font-bold text-foreground">
        {tier.price === 0 ? 'Free' : formatCurrency(tier.price, tier.currency)}
      </p>
      {tier.price > 0 && <p className="text-sm text-muted-foreground">a month</p>}
      {tier.setupFee > 0 && (
        <p className="mt-3 border-t border-dashed border-border pt-3 text-sm text-muted-foreground">
          Onboarding {formatCurrency(tier.setupFee, tier.currency)}, free on {tier.waiverMonths} months upfront
        </p>
      )}
      <ul className="mt-4 space-y-1.5 text-sm text-foreground">
        {lines.filter(Boolean).map((line) => (
          <li key={line} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default async function PricingPage() {
  const [plans, tiers, packs] = await Promise.all([fetchPublicPricing(), fetchTierPricing(), fetchAICreditPacks()]);
  const others = plans.filter((p) => !TIERED_TAGS.has(p.key));
  const priced = new Set(plans.map((p) => p.key));
  const quoteOnly = [...POWER_SUITE, MASKANI].filter((p) => !p.serviceTag || !priced.has(p.serviceTag));
  const hospByKey = new Map(tiers.hosp.map((t) => [tierKey(t.code), t]));
  const freeMonths = Math.max(0, ...tiers.duka.map((t) => t.freeMonths));
  const loaded = plans.length > 0;

  return (
    <>
      {plans.length > 0 && <JsonLd data={productOffersJsonLd(plans)} />}
      <PageIntro
        title="Pricing"
        lead="Monthly prices in Kenya shillings, straight from our billing system. Every plan starts with a free trial."
      />

      <section className="bg-background px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="max-w-6xl mx-auto">
          {!loaded && (
            <div className="rounded-lg border border-border p-8">
              <p className="font-semibold text-foreground">Prices could not be loaded just now.</p>
              <p className="text-muted-foreground mt-1">Call or message us and we will send you a quote today.</p>
              <Button className="mt-5" asChild><Link href="/contact">Ask for a quote</Link></Button>
            </div>
          )}

          {tiers.duka.length > 0 && (
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">PowerSuite POS</h2>
              <p className="mt-2 max-w-3xl text-muted-foreground">
                The same prices for Duka (retail) and Hosp (hospitality). Every tier works offline and includes M-Pesa, KRA eTIMS invoices and receipts on WhatsApp.
              </p>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {tiers.duka.map((t) => {
                  const key = tierKey(t.code);
                  const hosp = hospByKey.get(key);
                  return (
                    <TierCard
                      key={t.code}
                      tier={t}
                      bestFor={POS_BEST_FOR[key]}
                      highlight={key === 'PRO'}
                      lines={[
                        limitLine(t.limits.max_devices === 1 ? 'till' : 'tills', 'max_devices', t, hosp),
                        limitLine(t.limits.max_cashiers === 1 ? 'cashier' : 'cashiers', 'max_cashiers', t, hosp),
                        limitLine('products', 'inventory_max_sku', t, hosp),
                        limitLine(t.limits.max_outlets === 1 ? 'branch' : 'branches', 'max_outlets', t, hosp),
                      ]}
                    />
                  );
                })}
              </ul>
              {freeMonths > 0 && (
                <p className="mt-4 text-muted-foreground">
                  Pay 12 months upfront and get {freeMonths} months free, with no onboarding fee.
                </p>
              )}
              <details className="mt-4 rounded-lg border border-border p-4">
                <summary className="cursor-pointer font-semibold text-foreground">Usage limits</summary>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="py-2 pr-4 font-medium">Per tier</th>
                        {tiers.duka.map((t) => <th key={t.code} className="py-2 pr-4 font-medium">{t.name}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {[
                        ['System (API) calls a month', 'api_calls_per_month'],
                        ['Emails a month', 'email_notifications_per_month'],
                        ['Vera AI chat replies a day', 'chat_turns_daily'],
                        ['Customer contacts', 'max_contacts'],
                      ].map(([label, key]) => (
                        <tr key={key}>
                          <td className="py-2 pr-4 text-foreground">{label}</td>
                          {tiers.duka.map((t) => <td key={t.code} className="py-2 pr-4 text-foreground">{count(t.limits[key]) ?? 'None'}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          )}

          {tiers.marketflow.length > 0 && (
            <div className="mt-16">
              <h2 className="font-display text-2xl font-bold text-foreground">MarketFlow and Vera AI</h2>
              <p className="mt-2 max-w-3xl text-muted-foreground">
                Enquiries from your website and WhatsApp in one sales pipeline, with Vera AI answering your customers from your own information. No setup fee.
              </p>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {tiers.marketflow.map((t) => {
                  const key = tierKey(t.code);
                  return (
                    <TierCard
                      key={t.code}
                      tier={t}
                      bestFor={MARKETFLOW_BEST_FOR[key]}
                      highlight={key === 'GROWTH'}
                      lines={[
                        limitLine('contacts', 'max_contacts', t),
                        limitLine('chat replies a day', 'chat_turns_daily', t),
                        t.limits.ai_credits_monthly ? `${count(t.limits.ai_credits_monthly)} AI credits a month` : null,
                      ]}
                    />
                  );
                })}
              </ul>
              {packs.length > 0 && (
                <div className="mt-8">
                  <h3 className="font-display text-lg font-bold text-foreground">AI credit packs</h3>
                  <p className="mt-1 text-muted-foreground">For videos, posters and Vera replies beyond your plan's allowance.</p>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {packs.map((p) => (
                      <li key={p.code} className="rounded-lg border border-border p-4">
                        <p className="font-semibold text-foreground">{p.units.toLocaleString('en-KE')} credits</p>
                        <p className="font-display text-xl font-bold text-foreground">{formatCurrency(p.price)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {others.length > 0 && (
            <div className="mt-16">
              <h2 className="font-display text-2xl font-bold text-foreground">Other products</h2>
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {others.map((p) => (
                  <li key={p.key} className="grid gap-4 py-8 sm:grid-cols-12 sm:items-start">
                    <div className="sm:col-span-4">
                      <h3 className="font-display text-xl font-bold text-foreground">{p.name}</h3>
                      {p.freeTrialDays > 0 && <p className="text-sm text-muted-foreground mt-1">{p.freeTrialDays}-day free trial</p>}
                    </div>
                    <p className="sm:col-span-5 text-muted-foreground leading-relaxed">{p.description}</p>
                    <div className="sm:col-span-3 sm:text-right">
                      <p className="text-sm text-muted-foreground">From</p>
                      <p className="font-display text-2xl font-bold text-foreground">{formatCurrency(p.fromPrice, p.currency)}</p>
                      <p className="text-sm text-muted-foreground">a month</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loaded && (
            <p className="mt-6 text-muted-foreground">
              Every tier, one-time licence and limit is on the{' '}
              <a href={`${SSO_URL}/pricing`} className="text-primary font-semibold hover:underline underline-offset-4">full price list</a>,
              where you can start a free trial.
            </p>
          )}

          {quoteOnly.length > 0 && (
            <div className="mt-14">
              <h2 className="font-display text-2xl font-bold text-foreground">Priced on request</h2>
              <p className="mt-2 text-muted-foreground max-w-2xl">
                These depend on your number of users, branches or sites. Tell us your setup and we will quote within one business day.
              </p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {quoteOnly.map((p) => (
                  <li key={p.id}>
                    <Link href={`/contact?service=${p.id}`} className="inline-block rounded-full border border-border px-3 py-1.5 text-sm text-foreground hover:border-primary hover:text-primary">
                      {p.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-14 text-sm text-muted-foreground">
            Prices exclude VAT, which is added on the invoice where it applies. Digitika Academy courses are priced separately:{' '}
            <Link href="/digitika#courses" className="text-primary font-semibold hover:underline underline-offset-4">see course fees</Link>.
            How trials, renewals and invoices work is explained in the{' '}
            <a href={docsUrl(GENERAL_DOCS.billing)} target="_blank" rel="noreferrer" className="text-primary font-semibold hover:underline underline-offset-4">subscriptions and billing guide</a>.
          </p>
        </div>
      </section>

      <CTASection />
    </>
  );
}
