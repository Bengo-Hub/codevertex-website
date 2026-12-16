import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { courseAccess, requireLearner } from '@/lib/digitika-access';
import { issueCertificate, lessonCompletion } from '@/lib/certificates';
import { afterCourseCertified } from '@/lib/path-progress';
import { externalProviderOf } from '@/lib/external-provider';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const who = await requireLearner(req, studentId, { courseId });
  if ('response' in who) return who.response;

  const cert = await prisma.certificate.findFirst({
    where: { studentUserId: who.student.id, courseId, pathId: null, revoked: false },
  });
  return NextResponse.json(cert ?? null);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const who = await requireLearner(req, studentId, { courseId, write: true });
  if ('response' in who) return who.response;
  const { student } = who;
  const { hasAccess } = await courseAccess(student.id, courseId);
  if (!hasAccess) return NextResponse.json({ error: 'No paid enrollment for this course' }, { status: 403 });

  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, name: true, metadata: true } });
  if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 });

  const live = await prisma.certificate.findFirst({ where: { studentUserId: student.id, courseId, pathId: null, revoked: false } });
  if (live) return NextResponse.json(live);

  const provider = externalProviderOf(course.metadata);
  if (provider) {
    return NextResponse.json(
      { error: `Your certificate for this course comes from ${provider.name}. Your instructor adds it here once you earn it.`, provider: provider.name },
      { status: 400 }
    );
  }

  const { total, done, complete } = await lessonCompletion(student.id, courseId);
  if (!complete) {
    return NextResponse.json(
      { error: 'Course not yet complete', completedLessons: done, totalLessons: total },
      { status: 400 }
    );
  }

  const { certificate } = await issueCertificate(student, course);
  await afterCourseCertified(student, course.id);
  return NextResponse.json(certificate, { status: 201 });
}
