import Link from 'next/link';
import { Check } from 'lucide-react';
import { formatCurrency, cn } from '@/lib/utils';
import { STAGE_NEED_LABEL, type CareerPathData } from '@/lib/career-paths';
import type { PathCourse } from '@/lib/path-progress';

/** Courses of a stage that are not on sale yet, in one line instead of empty boxes. */
function OpeningSoon({ count, of }: { count: number; of: number }) {
  if (count === 0) return null;
  const text = count === of ? 'Courses for this step are opening soon.' : `${count} more ${count === 1 ? 'course' : 'courses'} opening soon.`;
  return <p className="mt-3 text-sm text-muted-foreground">{text}</p>;
}

/** The path from the first stage to the certificate, one stop per stage. */
export function PathStages({ path, courses }: { path: CareerPathData; courses: Map<string, PathCourse> }) {
  return (
    <ol>
      {path.stages.map((stage, i) => (
        <li key={stage.title} className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 pb-12 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-6">
          <span aria-hidden="true" className="absolute bottom-0 left-5 top-10 w-px bg-border sm:left-6 sm:top-12" />
          <span
            aria-hidden="true"
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-full text-base font-bold sm:h-12 sm:w-12',
              stage.need === 'optional' ? 'border-2 border-dashed border-border bg-background text-foreground' : 'bg-foreground text-background'
            )}
          >
            {i + 1}
          </span>
          <div className="min-w-0 pt-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">{stage.title}</h2>
              <span className="text-sm font-semibold text-muted-foreground">{STAGE_NEED_LABEL[stage.need]}</span>
            </div>
            {stage.note && <p className="mt-1 max-w-prose text-base text-muted-foreground">{stage.note}</p>}
            <ul className="mt-4 grid gap-3 md:grid-cols-2">
              {stage.tracks.filter((t) => t.some((id) => courses.has(id))).map((track) => {
                const listed = track.flatMap((id) => courses.get(id) ?? []);
                return (
                  <li key={track.join('+')} className="rounded-lg border border-border bg-card">
                    {track.length > 1 && (
                      <p className="border-b border-border px-4 py-2 text-sm font-semibold text-muted-foreground">{track.length} levels, taken in order</p>
                    )}
                    <ul className="divide-y divide-border">
                      {listed.map((c) => (
                        <li key={c.id}>
                          <Link href={`/digitika/${c.id}`} className="block px-4 py-3.5 transition-colors hover:bg-muted/50">
                            <span className="block font-semibold text-foreground">{c.name}</span>
                            <span className="mt-1 line-clamp-2 block text-sm leading-relaxed text-muted-foreground">{c.description}</span>
                            <span className="mt-2 flex flex-wrap gap-x-4 text-sm">
                              <span className="font-semibold text-foreground">{formatCurrency(c.price, c.currency)}</span>
                              <span className="text-muted-foreground">{c.duration}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                      {listed.length < track.length && (
                        <li className="px-4 py-3 text-sm text-muted-foreground">
                          The next level is opening soon.
                        </li>
                      )}
                    </ul>
                  </li>
                );
              })}
            </ul>
            <OpeningSoon count={stage.tracks.filter((t) => !t.some((id) => courses.has(id))).length} of={stage.tracks.length} />
          </div>
        </li>
      ))}
      <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-6">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground sm:h-12 sm:w-12">
          <Check className="h-5 w-5" />
        </span>
        <div className="min-w-0 pt-1.5">
          <h2 className="text-xl font-bold text-foreground sm:text-2xl">{path.name} certificate</h2>
          <p className="mt-1 max-w-prose text-base text-muted-foreground">
            Finish the required stages and you receive the path badge and certificate, on top of the certificate for each course. Both have a public link that an employer can check.
          </p>
        </div>
      </li>
    </ol>
  );
}
