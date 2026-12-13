import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolvePaidAccess } from '@/lib/digitika-access';
import { issueCertificate, lessonCompletion } from '@/lib/certificates';
import { externalProviderOf } from '@/lib/external-provider';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const sid = studentId.trim().toUpperCase();

  const cert = await prisma.certificate.findFirst({
    where: { studentUserId: sid, courseId, revoked: false },
  });
  return NextResponse.json(cert ?? null);
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ studentId: string; courseId: string }> }
) {
  const { studentId, courseId } = await params;
  const { student, hasAccess } = await resolvePaidAccess(studentId, courseId);

  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  if (!hasAccess) return NextResponse.json({ error: 'No paid enrollment for this course' }, { status: 403 });

  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, name: true, metadata: true } });
  if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 });

  const live = await prisma.certificate.findFirst({ where: { studentUserId: student.id, courseId, revoked: false } });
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
  return NextResponse.json(certificate, { status: 201 });
}
