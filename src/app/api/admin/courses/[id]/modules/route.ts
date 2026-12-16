import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

const createSchema = z.object({
  title: z.string().min(2),
  description: z.string().optional(),
  sortOrder: z.number().int().default(0),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('content', 'view'), { courseId });
  if ('response' in guard) return guard.response;


  const modules = await prisma.courseModule.findMany({
    where: { courseId },
    orderBy: { sortOrder: 'asc' },
    include: {
      lessons: {
        orderBy: { sortOrder: 'asc' },
        include: { quiz: { include: { questions: { orderBy: { sortOrder: 'asc' } } } } },
      },
    },
  });

  return NextResponse.json(modules);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: courseId } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('content', 'manage'), { courseId });
  if ('response' in guard) return guard.response;

  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }

  const body = await req.json();
  const data = createSchema.parse(body);

  const courseModule = await prisma.courseModule.create({
    data: { courseId, ...data },
  });

  return NextResponse.json(courseModule, { status: 201 });
}
