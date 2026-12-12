import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireCourseAccess } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const guard = await requireCourseAccess(req, digitikaPerm('classroom', 'manage'), { announcementId: id });
  if ('response' in guard) return guard.response;

  await prisma.courseAnnouncement.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
