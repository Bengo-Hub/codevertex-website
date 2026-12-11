import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { DigitikaHero } from '@/components/digitika/DigitikaHero';
import { AlumniBar } from '@/components/digitika/AlumniBar';
import { LifeAtDigitika } from '@/components/digitika/LifeAtDigitika';
import { TestimonialsSection } from '@/components/digitika/TestimonialsSection';
import { CourseCatalog } from '@/components/digitika/CourseCatalog';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';
import { getCourseCategories, hiddenCategoryIds } from '@/lib/course-categories';

// Render at request time so the catalog reads courses from the DB on the running
// pod, rather than baking an empty list at build time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Digitika Academy',
  description: 'Industry-aligned certification programmes in software engineering, AI, networking, data analytics, and ICDL. Learn in class or online.',
  path: '/digitika',
  image: { ...DEFAULT_OG_IMAGE, alt: 'Digitika Academy by Codevertex Africa Limited' },
});

// Active courses per category, leaving out categories an admin hid. Null when the DB is unreadable.
async function countsByCategory(): Promise<Map<string, number> | null> {
  try {
    const [rows, hidden] = await Promise.all([
      cached(
        'courses:counts',
        () => prisma.course.groupBy({ by: ['categoryId'], where: { isActive: true }, _count: { _all: true } }),
        { ttlMs: 2 * 60_000 },
      ),
      hiddenCategoryIds(),
    ]);
    return new Map(rows.filter((r) => !hidden.has(r.categoryId)).map((r) => [r.categoryId, r._count._all]));
  } catch {
    return null;
  }
}

export default async function DigitikaPage() {
  const [counts, categories] = await Promise.all([countsByCategory(), getCourseCategories()]);
  // Hero chips link into the catalog, so only categories with courses get one.
  const withCourses = counts ? categories.filter((c) => (counts.get(c.id) ?? 0) > 0) : categories;
  const courseCount = counts ? [...counts.values()].reduce((s, n) => s + n, 0) : 0;
  return (
    <>
      <DigitikaHero courseCount={courseCount} categoryCount={counts ? counts.size : categories.length} categories={withCourses} />
      <AlumniBar />
      {/* Catalog right under the hero: browsing courses is the main job of this page */}
      <CourseCatalog />
      <LifeAtDigitika />
      <TestimonialsSection />
    </>
  );
}
