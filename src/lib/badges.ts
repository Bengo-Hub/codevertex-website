// Awarding digital badges (Open Badges 3.0 style: achievement, criteria, evidence, issuer and a
// public verify link at /badges/<token>). Rules for which badge a quiz or a level earns live in
// src/lib/badge-rules.ts; this file stores the award and tells the family about milestones.
//
// Every award is idempotent: one row per learner, course and badge key. Awarding again returns
// the live row; awarding a revoked one restores it with the new evidence.

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { publishBadgeAwarded } from '@/lib/events';
import { noticePeople, type StudentContacts } from '@/lib/notice-contacts';
import { issueCertificate, lessonCompletion, siteUrl } from '@/lib/certificates';
import { externalProviderOf } from '@/lib/external-provider';
import { afterCourseCertified } from '@/lib/path-progress';
import {
  badgeForQuizLesson,
  courseBadges,
  shouldNotify,
  type BadgeDef,
} from '@/lib/badge-rules';

export interface BadgeEvidence {
  narrative?: string;
  scorePct?: number;
  url?: string;
  assessmentId?: string;
  [k: string]: unknown;
}

interface CourseRef {
  id: string;
  name: string;
  metadata: unknown;
}

export interface AwardOptions {
  awardedBy?: string;
  evidence?: BadgeEvidence;
  /** Overrides the course's notifyKinds for this one award. */
  notify?: boolean;
  issuedAt?: Date;
}

export function badgeLink(verifyToken: string): string {
  return `${siteUrl()}/badges/${verifyToken}`;
}

export async function awardBadge(student: StudentContacts, course: CourseRef, def: BadgeDef, opts: AwardOptions = {}) {
  const where = { studentUserId_courseId_badgeKey: { studentUserId: student.id, courseId: course.id, badgeKey: def.key } };
  const existing = await prisma.badgeAward.findUnique({ where });
  if (existing && !existing.revoked) return { award: existing, created: false };

  const fields = {
    kind: def.kind,
    name: def.name,
    description: def.description ?? '',
    criteria: def.criteria ?? '',
    emoji: def.emoji ?? null,
    imageUrl: def.imageUrl ?? null,
    evidence: (opts.evidence ?? {}) as Prisma.InputJsonValue,
    studentName: student.fullName,
    courseName: course.name,
    awardedBy: opts.awardedBy ?? 'auto',
    issuedAt: opts.issuedAt ?? new Date(),
    revoked: false,
    revokedReason: null,
  };

  let award;
  try {
    award = existing
      ? await prisma.badgeAward.update({ where: { id: existing.id }, data: fields })
      : await prisma.badgeAward.create({
          data: { ...fields, studentUserId: student.id, courseId: course.id, badgeKey: def.key },
        });
  } catch (err) {
    // Two awards of the same badge at once (double submit): the other one won.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const won = await prisma.badgeAward.findUnique({ where });
      if (won) return { award: won, created: false };
    }
    throw err;
  }

  const notify = opts.notify ?? shouldNotify(courseBadges(course.metadata), def.kind);
  if (notify) {
    publishBadgeAwarded({
      ...noticePeople(student),
      courseName: course.name,
      badgeKey: def.key,
      badgeName: def.name,
      badgeKind: def.kind,
      badgeEmoji: def.emoji ?? '',
      badgeDescription: def.description ?? '',
      badgeLink: badgeLink(award.verifyToken),
      badgeIssuedOn: award.issuedAt.toISOString().slice(0, 10),
      badgePath: `badges/${award.verifyToken}`,
    })
      .then(() => prisma.badgeAward.update({ where: { id: award.id }, data: { notifiedAt: new Date() } }))
      .catch(() => {});
  }
  return { award, created: true };
}

export async function revokeBadge(awardId: string, reason: string) {
  return prisma.badgeAward.update({ where: { id: awardId }, data: { revoked: true, revokedReason: reason.slice(0, 300) } });
}

/**
 * When every lesson of the course is done: the level badge (if the course defines one) and the
 * course certificate (unless autoCertificate is false). Safe to call after any progress change;
 * both steps are idempotent.
 */
export async function checkCourseCompletion(student: StudentContacts, course: CourseRef, opts: { notify?: boolean } = {}) {
  const { complete } = await lessonCompletion(student.id, course.id);
  if (!complete) return { complete: false as const };

  const cfg = courseBadges(course.metadata);
  const level = cfg.levelBadge
    ? await awardBadge(student, course, { ...cfg.levelBadge, kind: 'level' }, {
        notify: opts.notify,
        evidence: { narrative: `Completed every lesson of ${course.name}.` },
      })
    : null;
  // A course certified on a provider's LMS (ICDL, Cisco) gets its certificate there; staff record
  // that link (record-external-certificate), so no Digitika certificate is issued here.
  const certificate = cfg.autoCertificate === false || externalProviderOf(course.metadata)
    ? null
    : await issueCertificate(student, course, { notify: opts.notify });
  await afterCourseCertified(student, course.id, opts);
  return { complete: true as const, level, certificate };
}

const courseSelect = { id: true, name: true, metadata: true } as const;

/**
 * After a lesson is marked done (by the learner or an instructor): the course completion
 * check. Never fails the request that recorded the progress; a miss is retried by the next
 * progress write or by an admin issue.
 */
export async function afterLessonCompleted(student: StudentContacts, courseId: string) {
  try {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: courseSelect });
    if (course) await checkCourseCompletion(student, course);
  } catch (err) {
    console.error('[badges] completion check failed', courseId, err);
  }
}

/** After a passed quiz: the session badge it earns, then the course completion check. */
export async function onQuizPassed(student: StudentContacts, courseId: string, lessonId: string, scorePct: number) {
  try {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: courseSelect });
    if (!course) return;
    const def = badgeForQuizLesson(courseBadges(course.metadata), lessonId);
    if (def) await awardBadge(student, course, def, { evidence: { scorePct, narrative: `Passed the ${def.name} quiz.` } });
    await checkCourseCompletion(student, course);
  } catch (err) {
    console.error('[badges] quiz award failed', lessonId, err);
  }
}
