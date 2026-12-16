import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { invalidateCache } from '@/lib/server-cache';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { pathCourseIds, pathPatchSchema, pathStages } from '@/lib/career-paths';
import { unknownCourses } from '@/lib/path-progress';
import { courseWriteError } from '@/lib/course-schema';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  try {
    const data = pathPatchSchema.parse(await req.json());
    if (data.stages) {
      // A path may already name a course that is still being prepared; only new unknown ids are refused.
      const current = await prisma.careerPath.findUnique({ where: { id }, select: { stages: true } });
      const known = new Set(pathCourseIds(pathStages(current?.stages)));
      const missing = (await unknownCourses(data.stages)).filter((c) => !known.has(c));
      if (missing.length > 0) return NextResponse.json({ error: `No course with this id: ${missing.join(', ')}` }, { status: 400 });
    }
    const updated = await prisma.careerPath.update({ where: { id }, data });
    invalidateCache('courses:');
    return NextResponse.json(updated);
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    console.error('[admin/career-paths PATCH]', err);
    return NextResponse.json({ error: 'Failed to update career path' }, { status: 500 });
  }
}

// Certificates keep the path id and their own copy of the name, so a path that has issued any is
// hidden instead of deleted.
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  if ((await prisma.certificate.count({ where: { pathId: id } })) > 0) {
    return NextResponse.json({ error: 'Learners hold certificates for this path. Hide it instead.' }, { status: 409 });
  }
  try {
    await prisma.careerPath.delete({ where: { id } });
    invalidateCache('courses:');
    return NextResponse.json({ ok: true });
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    console.error('[admin/career-paths DELETE]', err);
    return NextResponse.json({ error: 'Failed to delete career path' }, { status: 500 });
  }
}
