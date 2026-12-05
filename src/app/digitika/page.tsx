import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE, pageMetadata } from '@/lib/seo';
import { DigitikaHero } from '@/components/digitika/DigitikaHero';
import { AlumniBar } from '@/components/digitika/AlumniBar';
import { LifeAtDigitika } from '@/components/digitika/LifeAtDigitika';
import { TestimonialsSection } from '@/components/digitika/TestimonialsSection';
import { CourseCatalog } from '@/components/digitika/CourseCatalog';
import { COURSE_CATEGORIES } from '@/config/courses';
import { prisma } from '@/lib/db';

// Render at request time so the catalog reads courses from the DB on the running
// pod, rather than baking an empty list at build time.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Digitika Academy',
  description: 'Industry-aligned certification programmes in software engineering, AI, networking, data analytics, and ICDL. Learn in class or online.',
  path: '/digitika',
  image: { ...DEFAULT_OG_IMAGE, alt: 'Digitika Academy by Codevertex Africa Limited' },
});

async function catalogCounts(): Promise<{ courseCount: number; categoryCount: number }> {
  try {
    const rows = await prisma.course.groupBy({ by: ['categoryId'], where: { isActive: true }, _count: { _all: true } });
    return { courseCount: rows.reduce((s, r) => s + r._count._all, 0), categoryCount: rows.length };
  } catch {
    return { courseCount: 0, categoryCount: COURSE_CATEGORIES.length };
  }
}

export default async function DigitikaPage() {
  const counts = await catalogCounts();
  return (
    <>
      <DigitikaHero {...counts} />
      <AlumniBar />
      {/* Catalog right under the hero: browsing courses is the main job of this page */}
      <CourseCatalog />
      <LifeAtDigitika />
      <TestimonialsSection />
    </>
  );
}
