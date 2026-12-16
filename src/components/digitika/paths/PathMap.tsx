import Image from 'next/image';
import Link from 'next/link';
import { Award } from 'lucide-react';
import { cn } from '@/lib/utils';
import { STAGE_NEED_LABEL, type CareerPathData } from '@/lib/career-paths';
import type { PathCourse } from '@/lib/path-progress';

const NODE = 76;
const GAP = 14;
const LINK = 40;

/** Middle of each box in a column of `count`, centred in the map. */
const middles = (count: number, height: number) => {
  const used = count * NODE + (count - 1) * GAP;
  return Array.from({ length: count }, (_, i) => (height - used) / 2 + i * (NODE + GAP) + NODE / 2);
};

/** Lines from one column to the next, meeting in the middle so the choices stay readable. */
function Links({ from, to, height, dashed, color }: { from: number; to: number; height: number; dashed: boolean; color: string }) {
  const mid = height / 2;
  const half = LINK / 2;
  const curve = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
  return (
    <svg width={LINK} height={height} viewBox={`0 0 ${LINK} ${height}`} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={dashed ? '2 7' : undefined}>
      {middles(from, height).map((y) => <path key={`f${y}`} d={curve(0, y, half, mid)} />)}
      {middles(to, height).map((y) => <path key={`t${y}`} d={curve(half, mid, LINK, y)} />)}
    </svg>
  );
}

/**
 * The whole path on one line, from the first course to the certificate, drawn from the path's own
 * stages so an admin's edit shows here too. Wide screens only: on a phone the stage list below
 * draws the same route from top to bottom.
 */
export function PathMap({ path, courses }: { path: CareerPathData; courses: Map<string, PathCourse> }) {
  const columns = path.stages.map((s) => ({ ...s, shown: s.tracks.filter((t) => t.some((id) => courses.has(id))) }));
  const size = (i: number) => Math.max(columns[i]?.shown.length ?? 1, 1);
  const height = Math.max(...columns.map((_, i) => size(i))) * (NODE + GAP) - GAP;

  return (
    <nav aria-label={`Map of the ${path.name} path`} className="hidden lg:block">
      <ol className="flex">
        {columns.map((stage, i) => (
          <li key={stage.title} className="flex min-w-0 flex-1">
            <div className="min-w-0 flex-1">
              <p className="flex h-12 items-end text-sm font-bold leading-tight text-foreground">{stage.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{STAGE_NEED_LABEL[stage.need]}</p>
              <ul className="mt-4 flex flex-col justify-center" style={{ height, gap: GAP }}>
                {stage.shown.length === 0 && (
                  <li className="flex items-center justify-center rounded-lg border border-dashed border-border px-2 text-center text-sm text-muted-foreground" style={{ height: NODE }}>
                    Opening soon
                  </li>
                )}
                {stage.shown.map((track) => {
                  const listed = track.flatMap((id) => courses.get(id) ?? []);
                  const c = listed[0];
                  return (
                    <li key={track.join('+')} style={{ height: NODE }}>
                      <Link
                        href={`/digitika/${c.id}`}
                        className={cn(
                          'flex h-full items-center gap-2.5 overflow-hidden rounded-lg border bg-card pr-2 transition-colors hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                          stage.need === 'optional' ? 'border-dashed border-foreground/25' : 'border-border'
                        )}
                      >
                        {c.cover && (
                          <span className="relative h-full w-11 shrink-0 bg-muted xl:w-14">
                            <Image src={c.cover} alt="" fill sizes="112px" className="object-cover" />
                          </span>
                        )}
                        <span className="min-w-0 text-sm font-semibold leading-tight text-foreground">
                          <span className="line-clamp-3">{c.shortName ?? c.name}</span>
                          {listed.length > 1 && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{listed.length} levels</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            <span aria-hidden="true" className="mt-[5.25rem] shrink-0">
              <Links from={size(i)} to={i + 1 < columns.length ? size(i + 1) : 1} height={height} dashed={stage.need === 'optional'} color={path.color} />
            </span>
          </li>
        ))}
        <li className="flex w-24 shrink-0 flex-col items-center justify-center pt-[5.25rem] text-center xl:w-28">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Award aria-hidden="true" className="h-7 w-7" />
          </span>
          <span className="mt-2 text-sm font-bold leading-tight text-foreground">Path certificate</span>
        </li>
      </ol>
    </nav>
  );
}
