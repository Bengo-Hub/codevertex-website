import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { courseCover } from '@/config/courses';
import { getCourseCategory } from '@/lib/course-categories';
import { type DbCourse } from '@/types/course';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';
import { CourseDetailClient } from '@/components/digitika/CourseDetailClient';
import { summarizeSeries } from '@/lib/course-series';
import { getCareerPaths } from '@/lib/path-progress';
import { JsonLd, breadcrumbJsonLd, courseJsonLd } from '@/lib/json-ld';
import { absoluteUrl, DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';

// Rendered per-request so course data comes straight from the DB on the running
// pod (where Postgres is reachable). Avoids the previous build-time self-fetch to
// /api/courses, which baked stale 404s when the CI build couldn't reach the API.
export const dynamic = 'force-dynamic';


interface Props {
  params: Promise<{ courseId: string }>;
}

// The DB row is the single source of truth for every section of the course page
// (including curriculum, testimonials, brochure etc. in Course.metadata), so anything
// an admin edits in /admin/courses shows here on the next request.
// The row stays in the in-process cache for two minutes and admin writes drop it at once;
// cache() dedupes the lookup between generateMetadata() and the page render.
const getCourse = cache(async (courseId: string): Promise<DbCourse | null> => {
  try {
    const course = await cached(
      `courses:detail:${courseId}`,
      () => prisma.course.findFirst({ where: { id: courseId, isActive: true } }),
      { ttlMs: 2 * 60_000 },
    );
    return (course as unknown as DbCourse) ?? null;
  } catch {
    return null;
  }
});

// Every active course's series fields, to place this course among its levels.
const getSeriesIndex = () =>
  cached(
    'courses:series-index',
    () => prisma.course.findMany({
      where: { isActive: true },
      select: { id: true, name: true, shortName: true, price: true, metadata: true },
    }),
    { ttlMs: 2 * 60_000 },
  ).catch(() => []);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { courseId } = await params;
  const dbCourse = await getCourse(courseId);
  if (!dbCourse) return { title: 'Course Not Found' };

  const category = await getCourseCategory(dbCourse.categoryId);
  const title = `${dbCourse.shortName ?? dbCourse.name} | Digitika Academy`;
  const cover = courseCover(dbCourse, category);
  const image = cover
    ? { url: absoluteUrl(cover), width: 1200, height: 630, alt: dbCourse.name }
    : { ...DEFAULT_OG_IMAGE, alt: dbCourse.name };

  return {
    ...pageMetadata({ title, description: dbCourse.description, path: `/digitika/${dbCourse.id}`, image }),
    keywords: [
      'Digitika', 'Codevertex', category.name, dbCourse.name, 'Kenya', 'Kisumu',
      'tech training', 'coding', 'certification',
      ...(dbCourse.categoryId === 'kids' ? ['kids coding', 'robotics for kids', 'holiday bootcamp', 'CBC'] : []),
    ],
  };
}

export default async function CourseDetailPage({ params }: Props) {
  const { courseId } = await params;
  const dbCourse = await getCourse(courseId);
  if (!dbCourse) notFound();
  const [category, seriesIndex, careerPaths] = await Promise.all([getCourseCategory(dbCourse.categoryId), getSeriesIndex(), getCareerPaths()]);
  const series = summarizeSeries(dbCourse.id, seriesIndex);
  const paths = careerPaths.flatMap((p) => {
    const i = p.stages.findIndex((s) => s.tracks.flat().includes(dbCourse.id));
    return i < 0 ? [] : [{ slug: p.slug, name: p.name, step: i + 1, steps: p.stages.length, stage: p.stages[i].title, next: p.stages[i + 1]?.title ?? null }];
  });

  return (
    <>
      <JsonLd
        data={[
          courseJsonLd({
            id: dbCourse.id,
            name: dbCourse.name,
            description: dbCourse.longDescription ?? dbCourse.description,
            price: dbCourse.price,
            duration: dbCourse.duration,
          }),
          breadcrumbJsonLd([
            { name: 'Home', path: '/' },
            { name: 'Digitika Academy', path: '/digitika' },
            { name: dbCourse.name, path: `/digitika/${dbCourse.id}` },
          ]),
        ]}
      />
      <CourseDetailClient course={dbCourse} category={category} series={series} paths={paths} />
    </>
  );
}
