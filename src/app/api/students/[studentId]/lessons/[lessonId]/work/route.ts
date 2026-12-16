import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { lessonRefusal, requireLearner } from '@/lib/digitika-access';
import { lessonMetadata, lessonWork, lessonWorkSchema, reviewState } from '@/lib/lesson-metadata';

// PUT /api/students/[studentId]/lessons/[lessonId]/work
// Saves a learner's work on a lesson: ticked steps, code and tool answers, and the link to a
// project. Only the fields sent are changed. It never marks the lesson done.
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; lessonId: string }> }
) {
  const { studentId, lessonId } = await params;
  const who = await requireLearner(req, studentId, { write: true });
  if ('response' in who) return who.response;
  const { student } = who;

  const parsed = lessonWorkSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' }, { status: 400 });
  }

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { isPreview: true, metadata: true, module: { select: { courseId: true } } },
  });
  if (!lesson) return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });
  const { response } = await lessonRefusal(student.id, lesson.module.courseId, lesson.isPreview);
  if (response) return response;

  const key = { lessonId_studentUserId: { lessonId, studentUserId: student.id } };
  const row = await prisma.lessonProgress.findUnique({ where: key, select: { metadata: true } });
  const before = lessonWork(row?.metadata);
  const { submissionUrl, ...rest } = parsed.data;
  const after = {
    ...before,
    ...rest,
    ...(submissionUrl ? { submissionUrl, submittedAt: new Date().toISOString() } : {}),
  };

  const metadata = after as unknown as Prisma.InputJsonValue;
  await prisma.lessonProgress.upsert({
    where: key,
    create: { lessonId, studentUserId: student.id, metadata },
    update: { metadata },
  });
  return NextResponse.json({
    ok: true,
    submissionUrl: after.submissionUrl ?? null,
    submittedAt: after.submittedAt ?? null,
    reviewState: reviewState(lessonMetadata(lesson.metadata), after),
  });
}
