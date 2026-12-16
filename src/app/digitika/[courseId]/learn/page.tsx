import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { LearnClient } from '@/components/digitika/LearnClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Course Content | Digitika Academy',
  robots: { index: false, follow: false },
};

export default async function LearnPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  // Not limited to active courses: a learner keeps a course they paid for after it leaves the
  // catalogue. The APIs behind the page decide who may open it.
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      name: true,
      isActive: true,
      modules: { where: { lessons: { some: { isPreview: true } } }, take: 1, select: { id: true } },
    },
  });
  if (!course) notFound();

  return <LearnClient courseId={courseId} courseName={course.name} hasPreview={course.isActive && course.modules.length > 0} />;
}
