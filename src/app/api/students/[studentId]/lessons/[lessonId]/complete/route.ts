import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { afterLessonCompleted } from '@/lib/badges';
import { lessonRefusal, requireLearner } from '@/lib/digitika-access';
import { completionProblem, lessonMetadata, lessonWork } from '@/lib/lesson-metadata';

const bodySchema = z.object({
  completed: z.boolean().default(true),
  lastPositionSec: z.number().int().min(0).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; lessonId: string }> }
) {
  const { studentId, lessonId } = await params;
  const who = await requireLearner(req, studentId, { write: true });
  if ('response' in who) return who.response;
  const { student } = who;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: true,
      quiz: { select: { id: true } },
      progress: { where: { studentUserId: student.id }, select: { metadata: true, completedAt: true } },
    },
  });
  if (!lesson) return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });

  const { access, response } = await lessonRefusal(student.id, lesson.module.courseId, lesson.isPreview);
  if (response) return response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const data = parsed.data;

  const current = lesson.progress[0];
  if (data.completed && !current?.completedAt) {
    const problem = completionProblem(lesson.type, Boolean(lesson.quiz), lessonMetadata(lesson.metadata), lessonWork(current?.metadata));
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  // A lesson already done keeps its first completion date.
  const completedAt = data.completed && !current?.completedAt ? new Date() : undefined;
  const progress = await prisma.lessonProgress.upsert({
    where: { lessonId_studentUserId: { lessonId, studentUserId: student.id } },
    create: { lessonId, studentUserId: student.id, completedAt: completedAt ?? null, lastPositionSec: data.lastPositionSec },
    update: {
      ...(completedAt ? { completedAt } : {}),
      ...(data.lastPositionSec !== undefined ? { lastPositionSec: data.lastPositionSec } : {}),
    },
  });

  if (data.completed && access.paid) await afterLessonCompleted(student, lesson.module.courseId);

  return NextResponse.json(progress);
}
