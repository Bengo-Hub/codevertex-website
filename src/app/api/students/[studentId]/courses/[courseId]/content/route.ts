import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolvePaidAccess } from '@/lib/digitika-access';
import { externalProviderOf } from '@/lib/external-provider';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const { student, hasAccess, levelLock } = await resolvePaidAccess(studentId, courseId);

  if (!student) {
    return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  }

  const modules = await prisma.courseModule.findMany({
    where: { courseId },
    orderBy: { sortOrder: 'asc' },
    include: {
      lessons: {
        orderBy: { sortOrder: 'asc' },
        include: {
          // Same order the quiz-attempt route grades in, or answers would be marked against
          // the wrong questions.
          quiz: { include: { questions: { orderBy: { sortOrder: 'asc' } } } },
          progress: { where: { studentUserId: student.id } },
        },
      },
    },
  });

  // Strip content the student hasn't paid for (unless it's a free-preview lesson),
  // and strip quiz answer keys either way — never send correctIndex to the client.
  const shaped = modules.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    lessons: m.lessons.map((l) => {
      const locked = !l.isPreview && !hasAccess;
      return {
        id: l.id,
        title: l.title,
        type: l.type,
        isPreview: l.isPreview,
        durationSec: l.durationSec,
        locked,
        completedAt: l.progress[0]?.completedAt ?? null,
        lastPositionSec: l.progress[0]?.lastPositionSec ?? null,
        content: locked ? null : l.content,
        videoUrl: locked ? null : l.videoUrl,
        videoUrlSd: locked ? null : l.videoUrlSd,
        resourceUrl: locked ? null : l.resourceUrl,
        resourceName: l.resourceName,
        quiz: locked || !l.quiz ? null : {
          id: l.quiz.id,
          title: l.quiz.title,
          passingScore: l.quiz.passingScore,
          questions: l.quiz.questions.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options })),
        },
      };
    }),
  }));

  const totalLessons = modules.reduce((n, m) => n + m.lessons.length, 0);
  const completedLessons = modules.reduce(
    (n, m) => n + m.lessons.filter((l) => l.progress[0]?.completedAt).length,
    0
  );

  const [badges, course, certificate] = await Promise.all([
    prisma.badgeAward.findMany({
      where: { studentUserId: student.id, courseId, revoked: false },
      orderBy: { issuedAt: 'asc' },
      select: { name: true, emoji: true, kind: true, verifyToken: true },
    }),
    prisma.course.findUnique({ where: { id: courseId }, select: { metadata: true } }),
    prisma.certificate.findFirst({
      where: { studentUserId: student.id, courseId, revoked: false },
      select: { verifyToken: true, externalUrl: true },
    }),
  ]);

  return NextResponse.json({
    hasAccess,
    // Set when the learner paid for this level but the previous level is not finished yet.
    levelLock: levelLock.locked ? levelLock : null,
    badges,
    // Certified on a provider's LMS (ICDL, Cisco): the learner collects the certificate there.
    externalProvider: externalProviderOf(course?.metadata),
    certificate: certificate ? { url: `/certificates/${certificate.verifyToken}`, external: Boolean(certificate.externalUrl) } : null,
    modules: shaped,
    progressPct: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
    completedLessons,
    totalLessons,
  });
}
