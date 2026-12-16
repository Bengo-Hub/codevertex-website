import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { courseOutline, findLessonForView, lessonBody } from '@/lib/lesson-view';

const CACHE = { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } };

// GET /api/courses/[id]/preview            the outline, with every lesson but the previews locked
// GET /api/courses/[id]/preview?lesson=ID  one free-preview lesson
// Open to everyone: nothing here belongs to a learner.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const course = await prisma.course.findFirst({ where: { id, isActive: true }, select: { id: true } });
  if (!course) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const lessonId = req.nextUrl.searchParams.get('lesson');
  if (!lessonId) {
    return NextResponse.json({ hasAccess: false, ...(await courseOutline(id, { hasAccess: false })) }, CACHE);
  }
  const lesson = await findLessonForView(lessonId);
  if (!lesson || lesson.module.courseId !== id || !lesson.isPreview) {
    return NextResponse.json({ error: 'Sign in to open this lesson.' }, { status: 404 });
  }
  return NextResponse.json(await lessonBody(lesson), CACHE);
}
