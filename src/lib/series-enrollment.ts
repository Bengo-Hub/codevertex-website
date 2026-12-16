import { prisma } from '@/lib/db';
import { previousLevel, seriesOf } from '@/lib/course-series';

/**
 * Server side of course series (see src/lib/course-series.ts): level gating and the
 * payment link between the enrollments of a whole-series bundle.
 */

export interface LevelLock {
  locked: boolean;
  /** The level that has to be finished first. */
  previous?: { id: string; name: string };
}

const OPEN: LevelLock = { locked: false };

/**
 * Whether a series level is still closed for a learner. Level 1 and standalone courses
 * are always open. Level N opens once the learner holds a live certificate for level
 * N-1, or an admin unlocked it for them.
 */
export async function levelLockFor(studentUserId: string, courseId: string): Promise<LevelLock> {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, metadata: true } });
  if (!course) return OPEN;
  const link = seriesOf(course);
  if (!link || link.level <= 1) return OPEN;

  const candidates = await prisma.course.findMany({ select: { id: true, name: true, price: true, metadata: true } });
  const prev = previousLevel(courseId, candidates);
  if (!prev) return OPEN;

  const [cert, unlock] = await Promise.all([
    prisma.certificate.findFirst({ where: { studentUserId, courseId: prev.id, pathId: null, revoked: false }, select: { id: true } }),
    prisma.levelUnlock.findUnique({ where: { studentUserId_courseId: { studentUserId, courseId } } }),
  ]);
  if (cert || unlock) return OPEN;
  return { locked: true, previous: { id: prev.id, name: prev.name } };
}

/**
 * Copies the payment status of a bundle's paying enrollment onto the other levels, so a
 * single payment (or installment plan) opens every level the learner bought. Safe to call
 * on any enrollment: one outside a bundle is left alone.
 */
export async function syncBundleStatus(enrollmentId: bigint): Promise<number> {
  const e = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { id: true, bundleId: true, paymentStatus: true },
  });
  if (!e || !e.bundleId || e.bundleId !== e.id) return 0;
  const res = await prisma.enrollment.updateMany({
    where: { bundleId: e.id, id: { not: e.id } },
    data: { paymentStatus: e.paymentStatus },
  });
  return res.count;
}
