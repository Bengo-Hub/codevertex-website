import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { awardBadge, checkCourseCompletion } from '@/lib/badges';
import { badgeForQuizLesson, courseBadges } from '@/lib/badge-rules';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { DEFAULT_PASS_PCT, lessonMetadata, lessonWork, projectMark, reviewState } from '@/lib/lesson-metadata';
import { notifyProjectMarked } from '@/lib/project-marked';

type Ctx = { params: Promise<{ id: string }> };

// The instructor's marking queue: projects that need a mark before the lesson counts as done.

/** GET: projects sent in for this course, the ones waiting for a mark first. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'view'), { courseId });
  if ('response' in guard) return guard.response;

  const rows = await prisma.lessonProgress.findMany({
    where: {
      lesson: { module: { courseId }, metadata: { path: ['lab', 'reviewed'], equals: true } },
      metadata: { path: ['submittedAt'], not: Prisma.AnyNull },
    },
    select: {
      metadata: true,
      studentUser: { select: { id: true, fullName: true } },
      lesson: { select: { id: true, title: true, metadata: true, module: { select: { title: true } } } },
    },
    take: 1000,
  });

  const order = { waiting: 0, changes: 1, passed: 2 } as Record<string, number>;
  const submissions = rows
    .map((r) => {
      const meta = lessonMetadata(r.lesson.metadata);
      const work = lessonWork(r.metadata);
      return {
        studentId: r.studentUser.id,
        studentName: r.studentUser.fullName,
        lessonId: r.lesson.id,
        lessonTitle: r.lesson.title,
        moduleTitle: r.lesson.module.title,
        url: work.submissionUrl ?? null,
        submittedAt: work.submittedAt ?? null,
        state: reviewState(meta, work),
        passPct: meta.lab?.passPct ?? DEFAULT_PASS_PCT,
        rubric: meta.lab?.rubric ?? [],
        review: work.review ?? null,
      };
    })
    // Waiting: the oldest first, so nobody is left behind. Marked: the newest first.
    .sort((a, b) => {
      const byState = (order[a.state] ?? 3) - (order[b.state] ?? 3);
      const byDate = String(a.submittedAt).localeCompare(String(b.submittedAt));
      return byState || (a.state === 'waiting' ? byDate : -byDate);
    });
  return NextResponse.json({ submissions }, { headers: { 'Cache-Control': 'private, no-store' } });
}

const markSchema = z.object({
  studentId: z.string().min(1).max(60),
  lessonId: z.string().min(1).max(60),
  /** Points per rubric line, in order, or one score out of 100 when the project has no rubric. */
  points: z.array(z.number().int().min(0).max(100)).min(1).max(12),
  remarks: z.string().trim().max(2000).optional(),
});

/**
 * POST: marks one project. A pass finishes the lesson, awards the project badge with the link and
 * the mark as evidence, and runs the course completion check. Marking again replaces the mark.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'manage'), { courseId });
  if ('response' in guard) return guard.response;

  const parsed = markSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
  const body = parsed.data;

  const row = await prisma.lessonProgress.findUnique({
    where: { lessonId_studentUserId: { lessonId: body.lessonId, studentUserId: body.studentId } },
    select: {
      id: true,
      completedAt: true,
      studentUser: true,
      lesson: { select: { title: true, metadata: true, module: { select: { courseId: true, course: { select: { id: true, name: true, metadata: true } } } } } },
    },
  });
  const meta = lessonMetadata(row?.lesson.metadata);
  if (!row || row.lesson.module.courseId !== courseId || !meta.lab?.reviewed) {
    return NextResponse.json({ error: 'No project from this learner to mark' }, { status: 404 });
  }
  const mark = projectMark(meta.lab, body.points);
  if ('error' in mark) return NextResponse.json({ error: mark.error }, { status: 400 });

  const by = guard.session.email || guard.session.userId;
  const now = new Date();
  // The row is locked while it is read and written, so saved work arriving at the same moment is kept.
  const result = await prisma.$transaction(async (tx) => {
    const [fresh] = await tx.$queryRaw<{ metadata: unknown }[]>(Prisma.sql`SELECT metadata FROM lesson_progress WHERE id = ${row.id} FOR UPDATE`);
    const work = lessonWork(fresh?.metadata);
    if (!work.submittedAt) return null;
    const title = row.lesson.title.slice(0, 200);
    const assessment = await tx.learnerAssessment.create({
      data: {
        studentUserId: body.studentId,
        courseId,
        title,
        kind: 'project',
        score: mark.score,
        maxScore: mark.maxScore,
        assessedOn: now,
        remarks: body.remarks?.slice(0, 500) || null,
        recordedBy: by,
      },
    });
    await tx.lessonProgress.update({
      where: { id: row.id },
      data: {
        metadata: {
          ...work,
          review: { score: mark.score, maxScore: mark.maxScore, passed: mark.passed, remarks: body.remarks || undefined, by, at: now.toISOString() },
        } as unknown as Prisma.InputJsonValue,
        // A lower second mark never takes back a lesson the learner already finished.
        ...(mark.passed && !row.completedAt ? { completedAt: now } : {}),
      },
    });
    return { url: work.submissionUrl, assessmentId: assessment.id };
  });
  if (!result) return NextResponse.json({ error: 'The learner has not sent this project yet' }, { status: 400 });

  const { course } = row.lesson.module;
  notifyProjectMarked({
    student: row.studentUser,
    course,
    lesson: { id: body.lessonId, title: row.lesson.title },
    mark,
    remarks: body.remarks,
    assessmentId: result.assessmentId,
    markedAt: now,
  });
  if (!mark.passed) return NextResponse.json({ ok: true, ...mark, complete: false });

  const def = badgeForQuizLesson(courseBadges(course.metadata), body.lessonId);
  if (def) {
    await awardBadge(row.studentUser, course, def, {
      awardedBy: by,
      evidence: {
        narrative: `Marked ${mark.score} out of ${mark.maxScore} by an instructor.`,
        scorePct: mark.scorePct,
        assessmentId: result.assessmentId,
        ...(result.url ? { url: result.url } : {}),
      },
    });
  }
  const { complete } = await checkCourseCompletion(row.studentUser, course);
  return NextResponse.json({ ok: true, ...mark, complete });
}
