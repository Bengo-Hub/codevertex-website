import { NextRequest, NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma } from '@/lib/db';
import { requirePermission } from '@/lib/auth/rbac';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

// Instructors assigned to a course. GET lists them with the staff who could be assigned
// (anyone holding a Digitika role); PUT replaces the list and needs courses.manage, so an
// instructor can see who teaches with them but only an admin or staff member assigns.

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('courses', 'view'), { courseId: id });
  if ('response' in guard) return guard.response;

  const [assigned, staff] = await Promise.all([
    prisma.courseInstructor.findMany({ where: { courseId: id }, orderBy: { createdAt: 'asc' } }),
    prisma.siteUser.findMany({
      where: { digitikaRoleCode: { not: null } },
      select: { id: true, email: true, fullName: true, digitikaRoleCode: true },
      orderBy: [{ fullName: 'asc' }, { email: 'asc' }],
    }),
  ]);
  return NextResponse.json({
    instructorIds: assigned.map((a) => a.siteUserId),
    staff,
  });
}

const putSchema = z.object({ siteUserIds: z.array(z.string().min(1)).max(20) });

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;
  const { id } = await params;

  let body;
  try {
    body = putSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return NextResponse.json({ error: 'Invalid request', issues: err.issues }, { status: 400 });
    return NextResponse.json({ error: 'Body is not valid JSON' }, { status: 400 });
  }

  const course = await prisma.course.findUnique({ where: { id }, select: { id: true } });
  if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  const ids = [...new Set(body.siteUserIds)];
  const known = await prisma.siteUser.count({ where: { id: { in: ids }, digitikaRoleCode: { not: null } } });
  if (known !== ids.length) {
    return NextResponse.json({ error: 'Every instructor must be a staff member with a Digitika role' }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.courseInstructor.deleteMany({ where: { courseId: id, siteUserId: { notIn: ids } } }),
    prisma.courseInstructor.createMany({
      data: ids.map((siteUserId) => ({ courseId: id, siteUserId, assignedBy: guard.session.email || guard.session.userId })),
      skipDuplicates: true,
    }),
  ]);
  return NextResponse.json({ instructorIds: ids });
}
