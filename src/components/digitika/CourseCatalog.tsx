import { Suspense } from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';
import { getCourseCategories, categoryFrom, hiddenCategoryIds, type CourseCategory } from '@/lib/course-categories';
import { getCareerPaths } from '@/lib/path-progress';
import { isContinuous } from '@/lib/course-mode';
import { groupSeries } from '@/lib/course-series';
import { CourseCatalogClient, type CatalogCourse } from './CourseCatalogClient';

async function fetchCourses(): Promise<CatalogCourse[]> {
  try {
    // Query the DB directly (server component) rather than self-fetching /api/courses.
    // Cards never render page-only content, so only the age range and the continuous flag
    // are lifted out of metadata.
    const courses = await cached(
      'courses:catalog',
      () =>
        prisma.course.findMany({
          where: { isActive: true },
          orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }],
        }),
      { ttlMs: 2 * 60_000 },
    );
    // A series level's card names its umbrella series and its place in it.
    const seriesList = groupSeries(courses);
    const seriesById = new Map(
      seriesList.flatMap((s) => s.levels.map((l, i) => [l.id, { name: s.name, level: i + 1, levels: s.levels.length }] as const))
    );
    return courses.map(({ metadata, createdAt: _c, updatedAt: _u, ...c }) => ({
      ...(c as unknown as Omit<CatalogCourse, 'ageRange' | 'continuous'>),
      ageRange: (metadata as { ageRange?: string } | null)?.ageRange || undefined,
      continuous: isContinuous(metadata) || undefined,
      series: seriesById.get(c.id),
    }));
  } catch {
    return [];
  }
}

export async function CourseCatalog() {
  const [all, active, hidden, paths] = await Promise.all([fetchCourses(), getCourseCategories(), hiddenCategoryIds(), getCareerPaths()]);

  // Courses in a hidden category are hidden with it. Active categories render in their
  // admin order; a categoryId with no row at all still shows under a neutral placeholder,
  // so an active course is never silently lost. Empty categories are dropped.
  const courses = all.filter((c) => !hidden.has(c.categoryId));
  const used = new Set(courses.map((c) => c.categoryId));
  const known = new Set(active.map((c) => c.id));
  const categories: CourseCategory[] = [
    ...active.filter((c) => used.has(c.id)),
    ...[...used].filter((id) => !known.has(id)).map((id) => categoryFrom(active, id)),
  ];

  return (
    <section id="courses" className="scroll-mt-20 py-16 px-4 sm:px-6 lg:px-8 bg-background">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground tracking-tight">Find the right course</h2>
          <p className="text-muted-foreground mt-2 max-w-2xl">
            {courses.length} courses for adults, teens and kids. Search, filter by level, format, duration or price, or browse by category.
          </p>
          {paths.length > 0 && (
            <nav aria-label="Career paths" className="mt-5">
              <p className="text-base font-semibold text-foreground">
                Know the job you want? <Link href="/digitika/paths" className="text-primary underline underline-offset-2">Follow a career path</Link>
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-base">
                {paths.map((p) => (
                  <li key={p.id}>
                    <Link href={`/digitika/paths/${p.slug}`} className="text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground">{p.name}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        {/* useSearchParams() needs a Suspense boundary */}
        <Suspense fallback={<div className="h-96 rounded-2xl bg-muted/40 animate-pulse" />}>
          <CourseCatalogClient courses={courses} categories={categories} />
        </Suspense>
      </div>
    </section>
  );
}
