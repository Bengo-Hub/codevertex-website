// Certificate issuing, shared by the learner's own claim, an admin issue and level completion.
//
// Numbers run CV-DGT-<year>-000001 upwards. The next number comes from the highest one already
// issued that year (not a row count, which repeats a number once a row is deleted), and a
// unique clash from two issues in the same instant retries with a fresh number, at most 5 times.

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { publishCertificateIssued } from '@/lib/events';
import { noticePeople, type StudentContacts } from '@/lib/notice-contacts';

const MAX_ATTEMPTS = 5;

export function siteUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? 'https://codevertexafrica.com';
}

/** The number after `last` for the year, or the first one when the year has none. Pure. */
export function nextNumberAfter(last: string | null, year: number): string {
  const prefix = `CV-DGT-${year}-`;
  const seq = last?.startsWith(prefix) ? Number.parseInt(last.slice(prefix.length), 10) : 0;
  return `${prefix}${String((Number.isFinite(seq) ? seq : 0) + 1).padStart(6, '0')}`;
}

async function nextCertificateNumber(): Promise<string> {
  const year = new Date().getFullYear();
  // Zero-padded, so the text order matches the numeric order.
  const last = await prisma.certificate.findFirst({
    where: { certificateNumber: { startsWith: `CV-DGT-${year}-` } },
    orderBy: { certificateNumber: 'desc' },
    select: { certificateNumber: true },
  });
  return nextNumberAfter(last?.certificateNumber ?? null, year);
}

export interface IssueResult {
  certificate: Awaited<ReturnType<typeof prisma.certificate.create>>;
  created: boolean;
}

/**
 * Issues the learner's certificate for a course, or returns the live one they already hold.
 * Completion rules are the caller's; this only allocates, stores and notifies.
 */
export async function issueCertificate(
  student: StudentContacts,
  course: { id: string; name: string },
  opts: { notify?: boolean } = {}
): Promise<IssueResult> {
  const existing = await prisma.certificate.findFirst({
    where: { studentUserId: student.id, courseId: course.id, revoked: false },
  });
  if (existing) return { certificate: existing, created: false };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const certificateNumber = await nextCertificateNumber();
    try {
      const certificate = await prisma.certificate.create({
        data: {
          studentUserId: student.id,
          courseId: course.id,
          studentName: student.fullName,
          courseName: course.name,
          certificateNumber,
        },
      });
      if (opts.notify !== false) {
        publishCertificateIssued({
          ...noticePeople(student),
          courseName: course.name,
          certificateNumber,
          certificateLink: `${siteUrl()}/certificates/${certificate.verifyToken}`,
        }).catch(() => {});
      }
      return { certificate, created: true };
    } catch (err) {
      const clash = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!clash || attempt === MAX_ATTEMPTS) throw err;
    }
  }
  throw new Error('Failed to allocate a certificate number');
}

/** Lessons done against lessons in the course, in one round trip each. */
export async function lessonCompletion(studentId: string, courseId: string) {
  const [total, done] = await Promise.all([
    prisma.lesson.count({ where: { module: { courseId } } }),
    prisma.lessonProgress.count({
      where: { studentUserId: studentId, completedAt: { not: null }, lesson: { module: { courseId } } },
    }),
  ]);
  return { total, done, complete: total > 0 && done >= total };
}
