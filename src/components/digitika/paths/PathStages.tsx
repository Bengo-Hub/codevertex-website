import Image from 'next/image';
import Link from 'next/link';
import { Award } from 'lucide-react';
import { PhotoCredit } from '@/components/site/PhotoCredit';
import { COURSE_COVER_CREDITS } from '@/config/courses';
import { formatCurrency, cn } from '@/lib/utils';
import { STAGE_NEED_LABEL, type CareerPathData } from '@/lib/career-paths';
import type { PathCourse } from '@/lib/path-progress';

function CourseTile({ course: c, level }: { course: PathCourse; level?: number }) {
  return (
    <Link
      href={`/digitika/${c.id}`}
      className="group flex h-full overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex-col"
    >
      {c.cover && (
        <span className="relative block w-24 shrink-0 bg-muted sm:aspect-[16/9] sm:w-full">
          <Image src={c.cover} alt="" fill sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 96px" className="object-cover" />
          {COURSE_COVER_CREDITS[c.cover] && <PhotoCredit credit={COURSE_COVER_CREDITS[c.cover]} className="hidden sm:flex" />}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        {level && <span className="text-sm font-semibold text-muted-foreground">Level {level}</span>}
        <span className="font-semibold leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{c.name}</span>
        {c.audience && <span className="mt-1 text-sm text-muted-foreground">{c.audience}</span>}
        <span className="mt-2 hidden text-sm leading-relaxed text-muted-foreground sm:line-clamp-3">{c.description}</span>
        <span className="mt-auto flex flex-wrap gap-x-4 pt-2.5 text-sm">
          <span className="font-semibold text-foreground">{formatCurrency(c.price, c.currency)}</span>
          <span className="text-muted-foreground">{c.duration}</span>
        </span>
      </span>
    </Link>
  );
}

/** Joins a course to the trunk on phones, where this list is the map. */
const Branch = ({ color, dashed }: { color: string; dashed: boolean }) => (
  <span aria-hidden="true" className={cn('absolute -left-9 top-0 h-12 w-9 rounded-bl-2xl border-b-2 border-l-2 sm:hidden', dashed && 'border-dashed')} style={{ borderColor: color }} />
);

/** The path from the first stage to the certificate, one stop per stage. */
export function PathStages({ path, courses }: { path: CareerPathData; courses: Map<string, PathCourse> }) {
  return (
    <ol>
      {path.stages.map((stage, i) => {
        const shown = stage.tracks.filter((t) => t.some((id) => courses.has(id)));
        const waiting = stage.tracks.length - shown.length;
        const optional = stage.need === 'optional';
        return (
          <li key={stage.title} className="relative pb-12 pl-14 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:pb-14">
            <span aria-hidden="true" className={cn('absolute bottom-0 left-[1.1875rem] top-10 border-l-2', optional && 'border-dashed')} style={{ borderColor: path.color }} />
            <span
              aria-hidden="true"
              className={cn('absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full border-2 text-base font-bold', optional ? 'border-dashed bg-background text-foreground' : 'bg-foreground text-background')}
              style={{ borderColor: path.color }}
            >
              {i + 1}
            </span>
            <div className="pt-1.5">
              <h2 className="text-xl font-bold leading-tight text-foreground sm:text-2xl">{stage.title}</h2>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">{STAGE_NEED_LABEL[stage.need]}</p>
              {stage.note && <p className="mt-2 max-w-prose text-base text-muted-foreground">{stage.note}</p>}
            </div>
            <div className="mt-4 min-w-0 lg:mt-1.5">
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {shown.flatMap((track) =>
                  track.map((id, level) => {
                    const c = courses.get(id);
                    return (
                      <li key={id} className="relative">
                        <Branch color={path.color} dashed={optional} />
                        {c ? (
                          <CourseTile course={c} level={track.length > 1 ? level + 1 : undefined} />
                        ) : (
                          <p className="flex h-full min-h-20 items-center rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Level {level + 1} is opening soon.</p>
                        )}
                      </li>
                    );
                  })
                )}
              </ul>
              {waiting > 0 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  {shown.length === 0 ? 'Courses for this step are opening soon.' : `${waiting} more ${waiting === 1 ? 'course' : 'courses'} opening soon.`}
                </p>
              )}
            </div>
          </li>
        );
      })}
      <li className="relative pl-14">
        <span aria-hidden="true" className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Award className="h-5 w-5" />
        </span>
        <h2 className="pt-1.5 text-xl font-bold text-foreground sm:text-2xl">{path.name} certificate</h2>
        <p className="mt-1 max-w-prose text-base text-muted-foreground">
          Finish the required stages and you receive the path badge and certificate, on top of the certificate for each course. Both have a public link that anyone you share it with can check.
        </p>
      </li>
    </ol>
  );
}
