import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { invalidateCache } from '@/lib/server-cache';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { contentImportSchema, importCourseContent, ImportConflict } from '@/lib/course-content-import';

// POST /api/admin/courses/[id]/content-import[?replace=true]
// Loads a whole course outline (modules, lessons, quizzes, badges) in one transaction.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('content', 'manage'), { courseId: id });
  if ('response' in guard) return guard.response;

  const replace = req.nextUrl.searchParams.get('replace') === 'true';
  try {
    const doc = contentImportSchema.parse(await req.json());
    const result = await importCourseContent(id, doc, { replace });
    invalidateCache('courses:');
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof ZodError) return NextResponse.json({ error: 'Invalid content', issues: err.issues.slice(0, 20) }, { status: 400 });
    if (err instanceof ImportConflict) return NextResponse.json({ error: err.message }, { status: 409 });
    if (err instanceof SyntaxError) return NextResponse.json({ error: 'Body is not valid JSON' }, { status: 400 });
    throw err;
  }
}
