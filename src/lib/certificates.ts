// Certificate issuing, shared by the learner's own claim, an admin issue and level completion.
//
// Numbers run CV-DGT-<year>-000001 upwards. The next number comes from the highest one already
// issued that year (not a row count, which repeats a number once a row is deleted), and a
// unique clash from two issues in the same instant retries with a fresh number, at most 5 times.

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { publishCertificateIssued } from '@/lib/events';
import { EXTRA_MODULE_PREFIX } from '@/lib/learner-rules';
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

/** A certificate the learner earned on a provider's own LMS (ICDL, Cisco). */
export interface ExternalCertificate {
  url: string;
  provider: string;
  credentialId?: string | null;
}

/** The link a certificate notice carries: the provider's certificate when it has one, else the
 *  Digitika verify page (which offers the PDF). */
export function certificateLinkOf(cert: { verifyToken: string; externalUrl?: string | null }): string {
  return cert.externalUrl || verifyLinkOf(cert);
}

/** The Digitika verify page, for every certificate. For a provider's certificate it links on to the
 *  provider, and it is the only link a WhatsApp button can carry (its domain is fixed at Meta). */
export function verifyLinkOf(cert: { verifyToken: string }): string {
  return `${siteUrl()}/certificates/${cert.verifyToken}`;
}

function notifyCertificate(
  student: StudentContacts,
  courseName: string,
  cert: { certificateNumber: string; verifyToken: string; externalUrl?: string | null; externalProvider?: string | null },
) {
  publishCertificateIssued({
    ...noticePeople(student),
    courseName,
    certificateNumber: cert.certificateNumber,
    certificateLink: certificateLinkOf(cert),
    certificateVerifyLink: verifyLinkOf(cert),
    ...(cert.externalUrl && cert.externalProvider ? { certificateProvider: cert.externalProvider } : {}),
  }).catch(() => {});
}

export interface IssueResult {
  certificate: Awaited<ReturnType<typeof prisma.certificate.create>>;
  created: boolean;
}

/**
 * Issues the learner's certificate for a course, or returns the live one they already hold.
 * Completion rules are the caller's; this only allocates, stores and notifies. With `pathId` it is
 * the certificate of a career path, kept apart from the certificate of the course it is filed under.
 */
export async function issueCertificate(
  student: StudentContacts,
  course: { id: string; name: string },
  opts: { notify?: boolean; external?: ExternalCertificate; issuedAt?: Date; pathId?: string } = {}
): Promise<IssueResult> {
  const existing = await prisma.certificate.findFirst({
    where: { studentUserId: student.id, revoked: false, ...(opts.pathId ? { pathId: opts.pathId } : { courseId: course.id, pathId: null }) },
  });
  if (existing) {
    const ext = opts.external;
    if (!ext || (ext.url === existing.externalUrl && (ext.credentialId ?? null) === existing.externalCredentialId)) {
      return { certificate: existing, created: false };
    }
    // A corrected or newly earned provider link: saved on the live certificate and sent again.
    const certificate = await prisma.certificate.update({
      where: { id: existing.id },
      data: { externalUrl: ext.url, externalProvider: ext.provider, externalCredentialId: ext.credentialId ?? null },
    });
    if (opts.notify !== false) notifyCertificate(student, course.name, certificate);
    return { certificate, created: false };
  }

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
          ...(opts.pathId ? { pathId: opts.pathId } : {}),
          ...(opts.issuedAt ? { issuedAt: opts.issuedAt } : {}),
          ...(opts.external
            ? {
                externalUrl: opts.external.url,
                externalProvider: opts.external.provider,
                externalCredentialId: opts.external.credentialId ?? null,
              }
            : {}),
        },
      });
      if (opts.notify !== false) notifyCertificate(student, course.name, certificate);
      return { certificate, created: true };
    } catch (err) {
      const clash = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!clash || attempt === MAX_ATTEMPTS) throw err;
    }
  }
  throw new Error('Failed to allocate a certificate number');
}

/** Lessons done against lessons in the course, in one round trip each. Extra modules are optional. */
export async function lessonCompletion(studentId: string, courseId: string) {
  const coreModule = { courseId, NOT: { title: { startsWith: EXTRA_MODULE_PREFIX } } };
  const [total, done] = await Promise.all([
    prisma.lesson.count({ where: { module: coreModule } }),
    prisma.lessonProgress.count({
      where: { studentUserId: studentId, completedAt: { not: null }, lesson: { module: coreModule } },
    }),
  ]);
  return { total, done, complete: total > 0 && done >= total };
}
