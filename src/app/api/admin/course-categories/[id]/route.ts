import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { invalidateCache } from '@/lib/server-cache';
import { requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { categoryPatchSchema } from '@/lib/course-categories';
import { courseWriteError } from '@/lib/course-schema';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  try {
    const data = categoryPatchSchema.parse(await req.json());
    const updated = await prisma.courseCategory.update({ where: { id }, data });
    invalidateCache('courses:');
    return NextResponse.json(updated);
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    console.error('[admin/course-categories PATCH]', err);
    return NextResponse.json({ error: 'Failed to update category' }, { status: 500 });
  }
}

// Hard delete, allowed only while no course (active or not) uses the category: enrollments
// and certificates keep pointing at their course, and the course at its category. To take
// a category off the site without moving its courses, set isActive to false instead.
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const guard = await requirePermission(req, digitikaPerm('courses', 'manage'));
  if ('response' in guard) return guard.response;

  const { id } = await params;
  const inUse = await prisma.course.count({ where: { categoryId: id } });
  if (inUse > 0) {
    return NextResponse.json(
      { error: `${inUse} course${inUse === 1 ? '' : 's'} still use this category. Move them to another category first, or hide the category instead.` },
      { status: 409 }
    );
  }
  try {
    await prisma.courseCategory.delete({ where: { id } });
    invalidateCache('courses:');
    return NextResponse.json({ ok: true });
  } catch (err) {
    const mapped = courseWriteError(err);
    if (mapped) return NextResponse.json(mapped.body, { status: mapped.status });
    console.error('[admin/course-categories DELETE]', err);
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
  }
}
