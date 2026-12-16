import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireLearner } from '@/lib/digitika-access';

// GET /api/students/[studentId]/courses/[courseId]/announcements
// For the learner, their guardian and the course's staff.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const who = await requireLearner(req, studentId, { courseId });
  if ('response' in who) return who.response;

  const announcements = await prisma.courseAnnouncement.findMany({
    where: { courseId },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  return NextResponse.json({ announcements });
}
