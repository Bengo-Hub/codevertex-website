import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'view'), { courseId });
  if ('response' in guard) return guard.response;

  const announcements = await prisma.courseAnnouncement.findMany({
    where: { courseId },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ announcements });
}

const createSchema = z.object({
  title: z.string().min(2).max(200),
  body: z.string().min(2).max(5000),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'manage'), { courseId });
  if ('response' in guard) return guard.response;

  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }

  const body = await req.json();
  const data = createSchema.parse(body);

  const announcement = await prisma.courseAnnouncement.create({ data: { courseId, ...data } });
  return NextResponse.json(announcement, { status: 201 });
}
