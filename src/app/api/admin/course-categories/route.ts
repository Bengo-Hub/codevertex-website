import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { invalidateCache } from '@/lib/server-cache';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { categoryCreateSchema } from '@/lib/course-categories';
import { courseWriteError } from '@/lib/course-schema';

// Categories are part of the course catalog, so they share the courses permissions.

export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'view'));
  if ('response' in guard) return guard.response;

  // One grouped count for every category, not a count per row.
  const [rows, counts] = await Promise.all([
    prisma.courseCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.course.groupBy({ by: ['categoryId'], _count: { _all: true } }),
  ]);
  const byId = new Map(counts.map((c) => [c.categoryId, c._count._all]));
  return NextResponse.json(rows.map((r) => ({ ...r, courseCount: byId.get(r.id) ?? 0 })));
}

export async function POST(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  try {
    const data = categoryCreateSchema.parse(await req.json());
    const category = await prisma.courseCategory.create({ data });
    invalidateCache('courses:');
    return NextResponse.json(category, { status: 201 });
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) {
      const body = mapped.status === 409 ? { error: 'A category with this id already exists' } : mapped.body;
      return NextResponse.json(body, { status: mapped.status });
    }
    console.error('[admin/course-categories POST]', err);
    return NextResponse.json({ error: 'Failed to create category' }, { status: 500 });
  }
}
