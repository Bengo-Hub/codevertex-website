import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { lessonMetadata } from '@/lib/lesson-metadata';
import { courseOutline, findLessonForView, lessonBody } from '@/lib/lesson-view';

// GET /api/admin/courses/[id]/preview            the whole course as a learner sees it
// GET /api/admin/courses/[id]/preview?lesson=ID  one lesson, with the answers when it is a quiz
// For admins, and for instructors on their own courses. Works for hidden courses too, so a course
// can be read before it goes on sale. No learner record is read or written.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('content', 'view'), { courseId: id });
  if ('response' in guard) return guard.response;

  const lessonId = req.nextUrl.searchParams.get('lesson');
  if (!lessonId) {
    const course = await prisma.course.findUnique({ where: { id }, select: { id: true } });
    if (!course) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ viewer: 'staff', hasAccess: true, ...(await courseOutline(id, { hasAccess: true })) });
  }

  const lesson = await findLessonForView(lessonId);
  if (!lesson || lesson.module.courseId !== id) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await lessonBody(lesson);
  if (!lesson.quiz) return NextResponse.json(body);

  const rows = await prisma.quizQuestion.findMany({ where: { quizId: lesson.quiz.id }, select: { id: true, correctIndex: true } });
  const right = new Map(rows.map((r) => [r.id, r.correctIndex]));
  const why = lessonMetadata(lesson.metadata).explanations ?? [];
  // In the order of body.quiz.questions, which is also the order of the explanations.
  const answerKey = lesson.quiz.questions.map((q, i) => ({ correctIndex: right.get(q.id) ?? -1, why: why[i] ?? '' }));
  return NextResponse.json({ ...body, answerKey });
}
