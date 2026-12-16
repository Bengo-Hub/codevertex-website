import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { editedExplanations, lessonMetadata } from '@/lib/lesson-metadata';

const questionSchema = z.object({
  prompt: z.string().min(1),
  options: z.array(z.string()).min(2),
  correctIndex: z.number().int().min(0),
  /** Why the answer is right. Left out: the question keeps the one it had. */
  explanation: z.string().max(1000).optional(),
});

const upsertSchema = z.object({
  title: z.string().min(2),
  passingScore: z.number().int().min(0).max(100).default(70),
  questions: z.array(questionSchema).min(1).max(60),
});

/**
 * Creates or fully replaces the quiz (and all its questions) attached to a
 * QUIZ-type lesson. Replacing rather than diffing keeps the admin quiz editor
 * simple — a course's quiz bank is small enough that this is cheap, and it
 * avoids stale-question bugs from partial updates.
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: lessonId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('content', 'manage'), { lessonId });
  if ('response' in guard) return guard.response;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { quiz: { include: { questions: { orderBy: { sortOrder: 'asc' }, select: { prompt: true } } } } },
  });
  if (!lesson) {
    return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });
  }
  if (lesson.type !== 'QUIZ') {
    return NextResponse.json({ error: 'Lesson is not a QUIZ-type lesson' }, { status: 400 });
  }

  const body = await req.json();
  const data = upsertSchema.parse(body);

  const explanations = editedExplanations(data.questions, {
    prompts: lesson.quiz?.questions.map((q) => q.prompt) ?? [],
    explanations: lessonMetadata(lesson.metadata).explanations ?? [],
  });
  const metadata = { ...((lesson.metadata as Prisma.JsonObject | null) ?? {}), explanations };

  const quiz = await prisma.$transaction(async (tx) => {
    const upserted = await tx.quiz.upsert({
      where: { lessonId },
      create: { lessonId, title: data.title, passingScore: data.passingScore },
      update: { title: data.title, passingScore: data.passingScore },
    });

    await tx.quizQuestion.deleteMany({ where: { quizId: upserted.id } });
    await tx.quizQuestion.createMany({
      data: data.questions.map((q, i) => ({
        quizId: upserted.id,
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        sortOrder: i,
      })),
    });

    await tx.lesson.update({ where: { id: lessonId }, data: { metadata } });

    return tx.quiz.findUnique({ where: { id: upserted.id }, include: { questions: { orderBy: { sortOrder: 'asc' } } } });
  });

  return NextResponse.json(quiz);
}
