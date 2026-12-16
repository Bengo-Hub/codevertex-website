import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { invalidateCache } from '@/lib/server-cache';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { pathCreateSchema, pathStages } from '@/lib/career-paths';
import { unknownCourses } from '@/lib/path-progress';
import { courseWriteError } from '@/lib/course-schema';

// Career paths are part of the course catalog, so they share the courses permissions.

export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'view'));
  if ('response' in guard) return guard.response;

  const [rows, awards] = await Promise.all([
    prisma.careerPath.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.certificate.groupBy({ by: ['pathId'], where: { pathId: { not: null }, revoked: false }, _count: { _all: true } }),
  ]);
  const byPath = new Map(awards.map((a) => [a.pathId, a._count._all]));
  return NextResponse.json(rows.map((r) => ({ ...r, stages: pathStages(r.stages), certificateCount: byPath.get(r.id) ?? 0 })));
}

export async function POST(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  try {
    const data = pathCreateSchema.parse(await req.json());
    const missing = await unknownCourses(data.stages);
    if (missing.length > 0) return NextResponse.json({ error: `No course with this id: ${missing.join(', ')}` }, { status: 400 });
    const path = await prisma.careerPath.create({ data: { ...data, slug: data.slug ?? data.id } });
    invalidateCache('courses:');
    return NextResponse.json(path, { status: 201 });
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) {
      const body = mapped.status === 409 ? { error: 'A career path with this id or link already exists' } : mapped.body;
      return NextResponse.json(body, { status: mapped.status });
    }
    console.error('[admin/career-paths POST]', err);
    return NextResponse.json({ error: 'Failed to create career path' }, { status: 500 });
  }
}
