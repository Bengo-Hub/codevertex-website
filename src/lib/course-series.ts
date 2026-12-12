/**
 * Course series: levelled courses grouped under one umbrella name (ICDL Levels 1 to 5,
 * Scratch Levels 1 to 3). Pure functions, safe on the client and the server.
 *
 * A course joins a series through Course.metadata.series ({ key, name, level }), set in
 * the course editor. SERIES_DEFAULTS covers the series that existed before that field, so
 * they group without a data migration; metadata always wins over the default.
 *
 * Rules:
 * - A learner may enrol in one level or in the whole series. The whole series is one
 *   checkout at the bundle price: the sum of the level prices less the series discount.
 * - Every level is its own enrollment, so progress, badges and certificates stay per level.
 * - Level N opens once the learner holds the certificate for level N-1 (issued when every
 *   lesson is done or when the instructor completes the level), or an admin unlocks it.
 */

export interface CourseSeriesLink {
  /** Stable series id, e.g. "scratch". */
  key: string;
  /** Umbrella name shown in the catalog, e.g. "Scratch Programming". */
  name: string;
  /** 1-based position in the series. */
  level: number;
  /** Discount, in percent, on the whole-series bundle. Read from level 1. */
  bundleDiscountPct?: number;
}

export interface SeriesCourse {
  id: string;
  name: string;
  price: number;
  currency?: string;
  isActive?: boolean;
  metadata?: unknown;
}

export const SERIES_DEFAULTS: Record<string, { name: string; courseIds: string[] }> = {
  icdl: { name: 'ICDL Digital Skills', courseIds: ['icdl-l1', 'icdl-l2', 'icdl-l3', 'icdl-l4', 'icdl-l5'] },
  scratch: { name: 'Scratch Programming', courseIds: ['kids-scratch', 'kids-scratch-l2', 'kids-scratch-l3'] },
};

function isLink(v: unknown): v is CourseSeriesLink {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.key === 'string' && s.key.length > 0 && typeof s.name === 'string' && Number.isInteger(s.level) && (s.level as number) >= 1;
}

/** The series a course belongs to, or null for a standalone course. */
export function seriesOf(course: Pick<SeriesCourse, 'id' | 'metadata'>): CourseSeriesLink | null {
  const meta = (course.metadata ?? {}) as Record<string, unknown>;
  if (isLink(meta.series)) return meta.series;
  if (meta.series === null) return null; // explicitly taken out of its default series
  for (const [key, def] of Object.entries(SERIES_DEFAULTS)) {
    const i = def.courseIds.indexOf(course.id);
    if (i >= 0) return { key, name: def.name, level: i + 1 };
  }
  return null;
}

export interface CourseSeries<C extends SeriesCourse = SeriesCourse> {
  key: string;
  name: string;
  /** Levels in order. */
  levels: C[];
  bundleDiscountPct: number;
}

/** Groups the courses of each series, levels in order. Standalone courses are left out. */
export function groupSeries<C extends SeriesCourse>(courses: C[]): CourseSeries<C>[] {
  const map = new Map<string, { name: string; items: { level: number; course: C }[]; discount: number }>();
  for (const course of courses) {
    const s = seriesOf(course);
    if (!s) continue;
    const entry = map.get(s.key) ?? { name: s.name, items: [], discount: 0 };
    entry.items.push({ level: s.level, course });
    if (s.level === 1) {
      entry.name = s.name;
      entry.discount = clampPct(s.bundleDiscountPct ?? 0);
    }
    map.set(s.key, entry);
  }
  return [...map.entries()]
    .map(([key, e]) => ({
      key,
      name: e.name,
      levels: e.items.sort((a, b) => a.level - b.level || a.course.id.localeCompare(b.course.id)).map((i) => i.course),
      bundleDiscountPct: e.discount,
    }))
    .filter((s) => s.levels.length > 1);
}

function clampPct(n: number): number {
  return Number.isFinite(n) ? Math.min(90, Math.max(0, Math.round(n))) : 0;
}

/** The series that contains a course, with its levels, or null. */
export function seriesFor<C extends SeriesCourse>(courseId: string, courses: C[]): CourseSeries<C> | null {
  return groupSeries(courses).find((s) => s.levels.some((l) => l.id === courseId)) ?? null;
}

export interface BundleQuote {
  subtotal: number;
  discount: number;
  total: number;
  /** Each level's share of the total, rounded so the shares add up to the total exactly. */
  shares: { courseId: string; amount: number }[];
}

/** Whole-series price: the sum of the level prices less the series discount. */
export function bundleQuote(levels: Pick<SeriesCourse, 'id' | 'price'>[], discountPct: number): BundleQuote {
  const subtotal = levels.reduce((s, l) => s + l.price, 0);
  const discount = Math.round((subtotal * clampPct(discountPct)) / 100);
  const total = subtotal - discount;
  let allocated = 0;
  const shares = levels.map((l, i) => {
    const amount = i === levels.length - 1 ? total - allocated : subtotal > 0 ? Math.round((l.price / subtotal) * total) : 0;
    allocated += amount;
    return { courseId: l.id, amount };
  });
  return { subtotal, discount, total, shares };
}

/** What a course page needs to show its series: the levels in order and the bundle price. */
export interface SeriesSummary {
  key: string;
  name: string;
  levels: { id: string; name: string; shortName: string | null; price: number }[];
  /** Index of the course being viewed in `levels`. */
  index: number;
  bundleDiscountPct: number;
  bundleSubtotal: number;
  bundleTotal: number;
}

export function summarizeSeries(
  courseId: string,
  courses: (SeriesCourse & { shortName?: string | null })[]
): SeriesSummary | null {
  const series = seriesFor(courseId, courses);
  if (!series) return null;
  const quote = bundleQuote(series.levels, series.bundleDiscountPct);
  return {
    key: series.key,
    name: series.name,
    levels: series.levels.map((l) => ({ id: l.id, name: l.name, shortName: l.shortName ?? null, price: l.price })),
    index: series.levels.findIndex((l) => l.id === courseId),
    bundleDiscountPct: series.bundleDiscountPct,
    bundleSubtotal: quote.subtotal,
    bundleTotal: quote.total,
  };
}

/** The level before this one in its series, or null for level 1 and standalone courses. */
export function previousLevel<C extends SeriesCourse>(courseId: string, courses: C[]): C | null {
  const series = seriesFor(courseId, courses);
  if (!series) return null;
  const i = series.levels.findIndex((l) => l.id === courseId);
  return i > 0 ? series.levels[i - 1] : null;
}
