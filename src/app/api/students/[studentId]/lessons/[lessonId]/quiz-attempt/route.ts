import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { onQuizPassed } from '@/lib/badges';
import { lessonRefusal, requireLearner } from '@/lib/digitika-access';
import { lessonMetadata } from '@/lib/lesson-metadata';

const bodySchema = z.object({
  answers: z.array(z.number().int().min(0)),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; lessonId: string }> }
) {
  const { studentId, lessonId } = await params;
  const who = await requireLearner(req, studentId, { write: true });
  if ('response' in who) return who.response;
  const { student } = who;
  const sid = student.id;

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { module: true, quiz: { include: { questions: { orderBy: { sortOrder: 'asc' } } } } },
  });
  if (!lesson || !lesson.quiz) {
    return NextResponse.json({ error: 'Quiz not found' }, { status: 404 });
  }

  const { access, response } = await lessonRefusal(sid, lesson.module.courseId, lesson.isPreview);
  if (response) return response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Answer every question first' }, { status: 400 });
  const { answers } = parsed.data;
  const questions = lesson.quiz.questions;

  if (answers.length !== questions.length) {
    return NextResponse.json({ error: `Expected ${questions.length} answers, got ${answers.length}` }, { status: 400 });
  }

  // Graded server-side only — the client never receives correctIndex (see content route).
  const explanations = lessonMetadata(lesson.metadata).explanations ?? [];
  const correctCount = questions.reduce((n, q, i) => n + (q.correctIndex === answers[i] ? 1 : 0), 0);
  const scorePct = Math.round((correctCount / questions.length) * 100);
  const passed = scorePct >= lesson.quiz.passingScore;

  const alreadyDone = await prisma.lessonProgress.findFirst({
    where: { lessonId, studentUserId: sid, completedAt: { not: null } },
    select: { id: true },
  });

  const attempt = await prisma.$transaction(async (tx) => {
    const created = await tx.quizAttempt.create({
      data: { quizId: lesson.quiz!.id, studentUserId: sid, scorePct, passed, answers },
    });

    if (passed) {
      await tx.lessonProgress.upsert({
        where: { lessonId_studentUserId: { lessonId, studentUserId: sid } },
        create: { lessonId, studentUserId: sid, completedAt: new Date() },
        // A retake after a pass keeps the first completion date.
        update: alreadyDone ? {} : { completedAt: new Date() },
      });
    }

    return created;
  });

  // Badges and certificates are for enrolled learners only, not free previews.
  if (passed && access.paid) await onQuizPassed(student, lesson.module.courseId, lessonId, scorePct);

  return NextResponse.json({
    attemptId: attempt.id,
    scorePct,
    passed,
    passingScore: lesson.quiz.passingScore,
    correctCount,
    totalQuestions: questions.length,
    // Which answers were right, and why. The right option itself is named only after a pass, so a
    // learner who failed goes back to the lesson instead of copying the answers.
    review: questions.map((q, i) => ({
      correct: q.correctIndex === answers[i],
      ...(passed ? { correctIndex: q.correctIndex } : {}),
      why: passed || q.correctIndex === answers[i] ? (explanations[i] ?? '') : '',
    })),
  });
}
