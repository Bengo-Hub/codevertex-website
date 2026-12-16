import type { CourseMindMap as MindMap } from '@/types/course';
import { cn } from '@/lib/utils';

const ROW = 132;
const LINK = 48;

/** Lines from the centre to each branch on one side. */
function Links({ count, rows, color, flip }: { count: number; rows: number; color: string; flip?: boolean }) {
  const height = rows * ROW;
  const top = (height - count * ROW) / 2;
  return (
    <svg aria-hidden="true" width={LINK} height={height} viewBox={`0 0 ${LINK} ${height}`} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" className={cn('hidden shrink-0 lg:block', flip && '-scale-x-100')}>
      {Array.from({ length: count }, (_, i) => {
        const y = top + i * ROW + ROW / 2;
        return <path key={i} d={`M0 ${height / 2}C${LINK * 0.7} ${height / 2} ${LINK * 0.3} ${y} ${LINK} ${y}`} />;
      })}
    </svg>
  );
}

function Branches({ branches, color }: { branches: MindMap['branches']; color: string }) {
  return (
    <ul className="flex min-w-0 flex-1 flex-col gap-3 lg:justify-center lg:gap-0">
      {branches.map((b) => (
        <li key={b.title} className="flex items-center lg:h-[132px]">
          <div className="w-full rounded-lg border border-border border-l-4 bg-card px-4 py-3" style={{ borderLeftColor: color }}>
            <h3 className="text-sm font-bold text-foreground">{b.title}</h3>
            <p className="mt-1 text-sm leading-snug text-muted-foreground">{b.items.join(', ')}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * The subject of a course on one picture: a centre and its branches (Course.metadata.mindMap).
 * Wide screens draw it as a map; on a phone the same branches read from top to bottom.
 */
export function CourseMindMap({ map, color }: { map: MindMap; color: string }) {
  const half = Math.ceil(map.branches.length / 2);
  const left = map.branches.slice(0, half);
  const right = map.branches.slice(half);
  return (
    <section>
      <h2 className="text-xl font-bold text-foreground">{map.title}</h2>
      {map.intro && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{map.intro}</p>}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-0">
        <Branches branches={left} color={color} />
        <Links count={left.length} rows={half} color={color} flip />
        <p className="order-first flex items-center justify-center rounded-lg bg-primary px-4 py-3 text-center text-base font-bold leading-tight text-primary-foreground lg:order-none lg:h-28 lg:w-28 lg:shrink-0 lg:rounded-full lg:px-2">
          {map.centre}
        </p>
        <Links count={right.length} rows={half} color={color} />
        <Branches branches={right} color={color} />
      </div>
    </section>
  );
}
