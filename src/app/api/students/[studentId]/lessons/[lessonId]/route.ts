import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { lessonRefusal, requireLearner } from '@/lib/digitika-access';
import { findLessonForView, lessonBody } from '@/lib/lesson-view';

// GET /api/students/[studentId]/lessons/[lessonId]: one lesson with the learner's saved work.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; lessonId: string }> }
) {
  const { studentId, lessonId } = await params;
  const lesson = await findLessonForView(lessonId);
  const who = await requireLearner(req, studentId, { courseId: lesson?.module.courseId });
  if ('response' in who) return who.response;
  if (!lesson) return NextResponse.json({ error: 'Lesson not found' }, { status: 404 });

  const { response } = await lessonRefusal(who.student.id, lesson.module.courseId, lesson.isPreview);
  if (response) return response;

  const mine = await prisma.lessonProgress.findUnique({
    where: { lessonId_studentUserId: { lessonId, studentUserId: who.student.id } },
    select: { completedAt: true, lastPositionSec: true, metadata: true },
  });
  return NextResponse.json(await lessonBody(lesson, mine), { headers: { 'Cache-Control': 'private, no-store' } });
}
