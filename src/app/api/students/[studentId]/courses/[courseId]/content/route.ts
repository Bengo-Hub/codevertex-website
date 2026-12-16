import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { courseAccess, extendLessonSession, requireLearner } from '@/lib/digitika-access';
import { externalProviderOf } from '@/lib/external-provider';
import { courseOutline } from '@/lib/lesson-view';
import { nextAfterCourse } from '@/lib/path-progress';
import { creditSharedLessons } from '@/lib/shared-lessons';

// The course outline with the learner's progress. Lesson text comes from the lesson route.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const who = await requireLearner(req, studentId, { courseId });
  if ('response' in who) return who.response;
  const { student, viewer } = who;
  const { hasAccess, levelLock } = await courseAccess(student.id, courseId);

  // Staff only look: their visit must not change the learner's progress.
  if (hasAccess && viewer !== 'staff') {
    await creditSharedLessons(student.id, courseId).catch((err) => console.error('[content] shared lesson credit failed', err));
  }

  const [outline, badges, course, certificate] = await Promise.all([
    courseOutline(courseId, { hasAccess, studentUserId: student.id }),
    prisma.badgeAward.findMany({
      where: { studentUserId: student.id, courseId, revoked: false },
      orderBy: { issuedAt: 'asc' },
      select: { name: true, emoji: true, kind: true, verifyToken: true },
    }),
    prisma.course.findUnique({ where: { id: courseId }, select: { metadata: true } }),
    prisma.certificate.findFirst({
      where: { studentUserId: student.id, courseId, pathId: null, revoked: false },
      select: { verifyToken: true, externalUrl: true },
    }),
  ]);

  // A finished course points to the next one. Never worth failing the course for.
  const paths = outline.progressPct === 100 || certificate ? await nextAfterCourse(student.id, courseId).catch(() => []) : [];

  const res = NextResponse.json(
    {
      viewer,
      learner: { id: student.id, name: student.fullName },
      hasAccess,
      // Set when the learner paid for this level but the previous level is not finished yet.
      levelLock: levelLock.locked ? levelLock : null,
      badges,
      // Certified on a provider's LMS (ICDL, Cisco): the learner collects the certificate there.
      externalProvider: externalProviderOf(course?.metadata),
      certificate: certificate ? { url: `/certificates/${certificate.verifyToken}`, external: Boolean(certificate.externalUrl) } : null,
      paths,
      ...outline,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
  await extendLessonSession(req, res, who);
  return res;
}
