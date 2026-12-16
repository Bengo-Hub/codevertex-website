import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { resolveDigitikaSession } from '@/lib/auth/rbac';
import { lessonSessionStudent } from '@/lib/digitika-access';
import { viewerOf } from '@/lib/learner-identity';
import { ACTIVE_ENROLLMENT_STATUSES } from '@/lib/learner-rules';
import { getParentSession } from '@/lib/parent-access';

// GET /api/students/learners?courseId=...: the learners this account may open the course as.
// That is the signed-in learner, or each child of a signed-in guardian. The player opens the only
// one, or asks which child. Learners enrolled in the course come first.
export async function GET(req: NextRequest) {
  const courseId = req.nextUrl.searchParams.get('courseId') ?? '';
  const [session, parentId, lessonId] = await Promise.all([
    resolveDigitikaSession(req),
    getParentSession(req),
    lessonSessionStudent(req),
  ]);
  const cookieIds = [parentId, lessonId].filter((v): v is string => Boolean(v));
  if (!session && cookieIds.length === 0) {
    return NextResponse.json({ error: 'Sign in to open your course.', code: 'sign_in' }, { status: 401 });
  }

  const email = session?.email?.trim().toLowerCase();
  const or: Prisma.StudentUserWhereInput[] = cookieIds.map((id) => ({ id }));
  if (session) or.push({ ssoUserId: session.userId }, { guardianSsoUserId: session.userId });
  if (email) {
    or.push({ email: { equals: email, mode: 'insensitive' } }, { guardianEmail: { equals: email, mode: 'insensitive' } });
  }
  const rows = await prisma.studentUser.findMany({
    where: { OR: or },
    orderBy: { fullName: 'asc' },
    take: 20,
    select: {
      id: true, fullName: true, email: true, ssoUserId: true, guardianEmail: true, guardianSsoUserId: true,
      enrollments: { where: { courseId, paymentStatus: { in: ACTIVE_ENROLLMENT_STATUSES } }, take: 1, select: { id: true } },
    },
  });

  const learners = rows
    .map((s) => ({
      id: s.id,
      name: s.fullName,
      enrolled: s.enrollments.length > 0,
      viewer: viewerOf(s, { userId: session?.userId, email: session?.email, cookieStudentId: cookieIds.find((c) => c === s.id) }),
    }))
    .filter((s) => s.viewer)
    .sort((a, b) => Number(b.enrolled) - Number(a.enrolled));
  return NextResponse.json({ learners }, { headers: { 'Cache-Control': 'private, no-store' } });
}
