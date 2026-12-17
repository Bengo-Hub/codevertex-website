import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { isExtraModule } from '@/lib/learner-rules';

// GET /api/admin/courses/[id]/grades
// Roster of every student paid-enrolled in the course, with lesson-completion
// progress and quiz scores — the "grading" surface. There's nothing to hand-grade
// beyond marking completion, since lessons are auto-completed/auto-scored; this
// gives admins visibility plus a manual override (see lessons/[lessonId]/override).
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'view'), { courseId });
  if ('response' in guard) return guard.response;


  const [modules, enrollments] = await Promise.all([
    prisma.courseModule.findMany({
      where: { courseId },
      orderBy: { sortOrder: 'asc' },
      include: { lessons: { orderBy: { sortOrder: 'asc' }, include: { quiz: true } } },
    }),
    prisma.enrollment.findMany({
      where: { courseId, paymentStatus: { in: ['succeeded', 'paid'] }, studentUserId: { not: null } },
      orderBy: { createdAt: 'desc' },
      distinct: ['studentUserId'],
      include: { studentUser: true },
    }),
  ]);

  const lessons = modules.flatMap((m) => m.lessons);
  const lessonIds = lessons.map((l) => l.id);
  const quizIds = lessons.filter((l) => l.quiz).map((l) => l.quiz!.id);
  const studentIds = enrollments.map((e) => e.studentUserId).filter((id): id is string => Boolean(id));

  const [progressRows, attemptRows] = await Promise.all([
    prisma.lessonProgress.findMany({
      where: { lessonId: { in: lessonIds }, studentUserId: { in: studentIds } },
    }),
    prisma.quizAttempt.findMany({
      where: { quizId: { in: quizIds }, studentUserId: { in: studentIds } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  // Indexed once, so the roster stays linear in learners times lessons as a course grows.
  const doneBy = new Map<string, Set<string>>();
  for (const p of progressRows) {
    if (!p.completedAt) continue;
    if (!doneBy.has(p.studentUserId)) doneBy.set(p.studentUserId, new Set());
    doneBy.get(p.studentUserId)!.add(p.lessonId);
  }
  // Best attempt per learner and quiz (a pass beats a higher failed score cannot happen: passing is
  // a score threshold, so the highest score is also the passing one when there is one).
  const best = new Map<string, { scorePct: number; passed: boolean }>();
  for (const a of attemptRows) {
    const key = `${a.studentUserId}:${a.quizId}`;
    const cur = best.get(key);
    if (!cur || a.scorePct > cur.scorePct) best.set(key, { scorePct: a.scorePct, passed: a.passed });
  }
  const quizLessons = lessons.filter((l) => l.quiz);
  // Extra modules are optional, so progress is measured without them.
  const required = modules.filter((m) => !isExtraModule(m.title)).flatMap((m) => m.lessons);

  const roster = enrollments
    .filter((e) => e.studentUser)
    .map((e) => {
      const sid = e.studentUser!.id;
      const done = doneBy.get(sid) ?? new Set<string>();
      const completed = required.filter((l) => done.has(l.id)).length;
      const progressPct = required.length > 0 ? Math.round((completed / required.length) * 100) : 0;

      // status: scored online, credited in class (lesson done without an attempt) or not yet.
      const quizScores = quizLessons.map((l) => {
        const b = best.get(`${sid}:${l.quiz!.id}`);
        const status = b ? 'scored' : done.has(l.id) ? 'in-class' : 'pending';
        return { lessonTitle: l.title, scorePct: b?.scorePct ?? null, passed: b?.passed ?? done.has(l.id), status };
      });

      return {
        studentId: sid,
        fullName: e.studentUser!.fullName,
        email: e.studentUser!.email,
        completedLessons: completed,
        totalLessons: required.length,
        progressPct,
        quizScores,
      };
    });

  return NextResponse.json({
    roster,
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, type: l.type })),
  });
}
