import { Award, Check, Clock, PlayCircle } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import { STAGE_NEED_LABEL } from '@/lib/career-paths';
import type { LearnerPath } from '@/lib/path-progress';
import Link from 'next/link';

const STATE = {
  done: { label: 'Done', icon: Check, cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300' },
  learning: { label: 'Learning now', icon: PlayCircle, cls: 'border-primary/40 bg-primary/10 text-primary' },
  open: { label: 'Not started', icon: null, cls: 'border-border text-foreground' },
  soon: { label: 'Opening soon', icon: Clock, cls: 'border-dashed border-border text-muted-foreground' },
} as const;

/** The learner's career paths: what is done, what is under way and what to take next. */
export function MyPaths({ paths }: { paths: LearnerPath[] }) {
  if (paths.length === 0) {
    return (
      <p className="text-base text-muted-foreground">
        Your courses are not part of a career path yet. <Link href="/digitika/paths" className="font-semibold text-primary underline underline-offset-2">See all career paths</Link>.
      </p>
    );
  }
  return (
    <div className="space-y-6">
      {paths.map((p) => (
        <section key={p.slug} aria-labelledby={`path-${p.slug}`} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={`path-${p.slug}`} className="text-lg font-bold text-foreground">
              <a href={`/digitika/paths/${p.slug}`} className="hover:underline">{p.name}</a>
            </h2>
            <p className="text-sm text-muted-foreground">{p.done} of {p.total} required stages done</p>
          </div>
          {p.certificateUrl && (
            <a href={p.certificateUrl} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline underline-offset-2">
              <Award aria-hidden="true" className="h-4 w-4" /> View your path certificate
            </a>
          )}
          <ol className="mt-4 space-y-4">
            {p.stages.map((s) => (
              <li key={s.title}>
                <p className="text-sm font-semibold text-foreground">
                  {s.title} <span className="font-normal text-muted-foreground">({STAGE_NEED_LABEL[s.need].toLowerCase()})</span>
                </p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {s.courses.filter((c) => c.name).map((c) => {
                    const st = STATE[c.state];
                    const Icon = st.icon;
                    const mine = c.state === 'learning' || c.state === 'done';
                    return (
                      <li key={c.id}>
                        <a href={`/digitika/${c.id}${mine ? '/learn' : ''}`} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm hover:underline', st.cls)}>
                          {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5" />} {c.name} <span className="sr-only">({st.label})</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
          {p.next.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-foreground">What to take next</h3>
              <ul className="mt-2 divide-y divide-border">
                {p.next.map((c) => (
                  <li key={c.id}>
                    <a href={`/digitika/${c.id}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-sm hover:underline">
                      <span className="font-semibold text-foreground">{c.name}</span>
                      <span className="text-muted-foreground">{c.duration}, {formatCurrency(c.price, c.currency)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
