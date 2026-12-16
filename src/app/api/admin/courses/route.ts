import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { invalidateCache } from '@/lib/server-cache';
import { hasPermission, requirePermission } from '@/lib/auth/rbac';
import { scopedCourseIds } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { categoryExists, courseCreateSchema, courseWriteError } from '@/lib/course-schema';
import { durationProblem } from '@/lib/course-mode';

export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'view'));
  if ('response' in guard) return guard.response;

  const url = new URL(req.url);
  const categoryId = url.searchParams.get('categoryId') ?? undefined;
  const includeInactive = url.searchParams.get('includeInactive') === 'true';
  // An instructor sees only their own courses, including ones still waiting to be published.
  const scope = await scopedCourseIds(guard.session);

  const courses = await prisma.course.findMany({
    where: {
      ...(categoryId ? { categoryId } : {}),
      ...(!includeInactive && !scope ? { isActive: true } : {}),
      ...(scope ? { id: { in: scope } } : {}),
    },
    orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }],
    include: { instructors: { select: { siteUserId: true } }, _count: { select: { modules: true } } },
  });

  return NextResponse.json(courses);
}

export async function POST(req: NextRequest) {
  // Course managers create courses outright. An instructor (content.manage) may draft one:
  // it starts hidden and unfeatured, and a Digitika admin sets the price and publishes it.
  const guard = await requirePermission(req, digitikaPerm('content', 'manage'));
  if ('response' in guard) return guard.response;
  const { session } = guard;
  const isManager = hasPermission(session, digitikaPerm('courses', 'manage'));

  try {
    const { metadata, installmentPlans, ...fields } = courseCreateSchema.parse(await req.json());
    const durationIssue = durationProblem(fields.duration, metadata);
    if (durationIssue) return NextResponse.json({ error: durationIssue }, { status: 400 });
    if (!(await categoryExists(fields.categoryId))) {
      return NextResponse.json({ error: 'Unknown category. Create it in the Categories tab first.' }, { status: 400 });
    }
    let meta = (metadata ?? {}) as Record<string, unknown>;
    if (!isManager) {
      const { series: _series, ...rest } = meta;
      meta = rest;
    }
    const course = await prisma.$transaction(async (tx) => {
      const created = await tx.course.create({
        data: {
          ...fields,
          ...(isManager ? {} : { isActive: false, featured: false, installmentsEnabled: false }),
          duration: fields.duration ?? '',
          installmentPlans: (isManager ? installmentPlans ?? [] : []) as Prisma.InputJsonValue,
          metadata: meta as Prisma.InputJsonValue,
          createdBy: session.userId,
        },
      });
      if (!isManager) {
        await tx.courseInstructor.create({
          data: { courseId: created.id, siteUserId: session.userId, assignedBy: session.userId },
        });
      }
      return created;
    });
    invalidateCache('courses:');
    return NextResponse.json(course, { status: 201 });
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    console.error('[admin/courses POST]', err);
    return NextResponse.json({ error: 'Failed to create course' }, { status: 500 });
  }
}
