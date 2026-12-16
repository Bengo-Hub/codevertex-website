import { Award, ArrowRight } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';
import type { CourseContent } from './types';

/** Shown once a course is finished: the next course in each career path it belongs to. */
export function NextInPath({ paths }: { paths: NonNullable<CourseContent['paths']> }) {
  return (
    <section aria-labelledby="next-in-path" className="mt-4 space-y-3 border-t border-border pt-4">
      <h2 id="next-in-path" className="text-sm font-bold text-foreground">Next in your path</h2>
      {paths.map((p) => (
        <div key={p.slug} className="space-y-2">
          <a href={`/digitika/paths/${p.slug}`} className="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground">
            {p.name}
          </a>
          {p.certificateUrl && (
            <a href={p.certificateUrl} className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Award aria-hidden="true" className="h-4 w-4" /> View your path certificate
            </a>
          )}
          <ul className="space-y-2">
            {p.next.map((c) => (
              <li key={c.id}>
                <a href={`/digitika/${c.id}`} className="block rounded-lg border border-border p-3 transition-colors hover:border-primary">
                  <span className="flex items-start justify-between gap-2 text-sm font-semibold text-foreground">
                    {c.name} <ArrowRight aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">{c.description}</span>
                  <span className="mt-1.5 block text-xs font-semibold text-foreground">{formatCurrency(c.price, c.currency)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
