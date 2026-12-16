// Career paths against the database: reading them, a learner's progress, and the path badge and
// certificate. The rules are in career-paths.ts.

import { cache } from 'react';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';
import { courseCover } from '@/config/courses';
import type { StudentContacts } from '@/lib/notice-contacts';
import { anchorCourse, nextCourses, pathComplete, pathCourseIds, pathProgress, pathStages, type CareerPathData } from '@/lib/career-paths';

// Dropped on every admin write to paths or courses (invalidateCache('courses:')).
const TTL = { ttlMs: 2 * 60_000 };

const pathSelect = {
  id: true, slug: true, name: true, tagline: true, description: true, audience: true, roles: true, color: true, coverImage: true, stages: true,
} as const;

/** Active paths in display order. Empty when the database cannot be read. */
export const getCareerPaths = cache(async (): Promise<CareerPathData[]> => {
  try {
    const rows = await cached(
      'courses:paths:active',
      () => prisma.careerPath.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: pathSelect }),
      TTL,
    );
    return rows.map((r) => ({ ...r, stages: pathStages(r.stages) })).filter((p) => p.stages.length > 0);
  } catch (err) {
    console.warn('[career-paths] DB read failed:', err instanceof Error ? err.message : err);
    return [];
  }
});

export interface PathCourse {
  id: string;
  name: string;
  shortName: string | null;
  description: string;
  duration: string;
  price: number;
  currency: string;
  audience: string | null;
  cover: string | null;
}

/** The picture for a path: its own, or the cover of its first course that has one. */
export const pathCover = (path: CareerPathData, courses: Map<string, PathCourse>): string | null =>
  path.coverImage || (pathCourseIds(path.stages).map((id) => courses.get(id)?.cover).find(Boolean) ?? null);

/** Every course on sale, by id, in the few fields a path shows. */
export const getPathCourses = cache(async (): Promise<Map<string, PathCourse>> => {
  try {
    const rows = await cached(
      'courses:paths:courses',
      async () => {
        const [list, categories] = await Promise.all([
          prisma.course.findMany({
            where: { isActive: true },
            select: { id: true, name: true, shortName: true, description: true, duration: true, price: true, currency: true, audience: true, coverImage: true, categoryId: true },
          }),
          prisma.courseCategory.findMany({ select: { id: true, coverImage: true } }),
        ]);
        const byId = new Map(categories.map((c) => [c.id, c]));
        return list.map(({ coverImage, categoryId, ...c }) => ({ ...c, cover: courseCover({ id: c.id, coverImage }, byId.get(categoryId)) }));
      },
      TTL,
    );
    return new Map(rows.map((r) => [r.id, r]));
  } catch {
    return new Map();
  }
});

/** Courses the learner has finished: a live certificate, or the level badge where a course issues none. */
export async function finishedCourses(studentUserId: string, courseIds?: string[]): Promise<Set<string>> {
  const scope = courseIds ? { courseId: { in: courseIds } } : {};
  const [certs, badges] = await Promise.all([
    prisma.certificate.findMany({ where: { studentUserId, pathId: null, ...scope }, select: { courseId: true, revoked: true } }),
    prisma.badgeAward.findMany({
      where: { studentUserId, kind: 'level', revoked: false, NOT: { badgeKey: { startsWith: PATH_BADGE } }, ...scope },
      select: { courseId: true },
    }),
  ]);
  const live = new Set(certs.filter((c) => !c.revoked).map((c) => c.courseId));
  // A revoked certificate takes the course back, whatever badge is still there.
  const taken = new Set(certs.filter((c) => c.revoked && !live.has(c.courseId)).map((c) => c.courseId));
  for (const b of badges) if (!taken.has(b.courseId)) live.add(b.courseId);
  return live;
}

export const PATH_BADGE = 'path-';

/** Paths the learner is on (any of its courses bought or finished), with what to take next. */
export async function learnerPaths(studentUserId: string) {
  const [paths, courses, finished, enrollments, certs] = await Promise.all([
    getCareerPaths(),
    getPathCourses(),
    finishedCourses(studentUserId),
    prisma.enrollment.findMany({ where: { studentUserId, paymentStatus: { in: ['succeeded', 'paid'] } }, select: { courseId: true } }),
    prisma.certificate.findMany({ where: { studentUserId, pathId: { not: null }, revoked: false }, select: { pathId: true, verifyToken: true } }),
  ]);
  const owned = new Set(enrollments.map((e) => e.courseId));
  const onSale = new Set(courses.keys());
  const courseState = (id: string): 'done' | 'learning' | 'open' | 'soon' =>
    finished.has(id) ? 'done' : owned.has(id) ? 'learning' : courses.has(id) ? 'open' : 'soon';
  const certByPath = new Map(certs.map((c) => [c.pathId, c.verifyToken]));

  return paths
    .filter((p) => pathCourseIds(p.stages).some((id) => owned.has(id) || finished.has(id)))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      color: p.color,
      ...pathProgress(p.stages, finished),
      certificateUrl: certByPath.has(p.id) ? `/certificates/${certByPath.get(p.id)}` : null,
      next: nextCourses(p.stages, { done: finished, owned, onSale }).map((id) => courses.get(id)!),
      stages: p.stages.map((s) => ({
        title: s.title,
        need: s.need,
        courses: s.tracks.flat().map((id) => ({
          id,
          name: courses.get(id)?.shortName ?? courses.get(id)?.name ?? null,
          state: courseState(id),
        })),
      })),
    }));
}

export type LearnerPath = Awaited<ReturnType<typeof learnerPaths>>[number];

/** "Next in your path" for one finished course. */
export async function nextAfterCourse(studentUserId: string, courseId: string) {
  const mine = (await learnerPaths(studentUserId)).filter((p) => p.stages.some((s) => s.courses.some((c) => c.id === courseId)));
  return mine.map(({ slug, name, complete, certificateUrl, next }) => ({ slug, name, complete, certificateUrl, next }));
}

/**
 * After a course certificate: the badge and certificate of every path it completes. Safe to run
 * again. A path award that staff revoked is not given back automatically.
 */
export async function checkPathCompletion(student: StudentContacts, courseId: string, opts: { notify?: boolean } = {}) {
  // Loaded here because badges.ts and certificates.ts call this file.
  const [{ awardBadge }, { issueCertificate }] = await Promise.all([import('@/lib/badges'), import('@/lib/certificates')]);
  const rows = await prisma.careerPath.findMany({ where: { isActive: true }, select: pathSelect });
  const paths = rows.map((r) => ({ ...r, stages: pathStages(r.stages) })).filter((p) => pathCourseIds(p.stages).includes(courseId));
  if (paths.length === 0) return [];

  const done = await finishedCourses(student.id);
  const awarded: string[] = [];
  for (const path of paths) {
    if (!pathComplete(path.stages, done)) continue;
    const badgeKey = `${PATH_BADGE}${path.id}`;
    const [badge, cert] = await Promise.all([
      prisma.badgeAward.findFirst({ where: { studentUserId: student.id, badgeKey } }),
      prisma.certificate.findFirst({ where: { studentUserId: student.id, pathId: path.id } }),
    ]);
    if (badge?.revoked || cert) continue;

    const anchor = badge?.courseId ?? anchorCourse(path.stages, done);
    const course = anchor && (await prisma.course.findUnique({ where: { id: anchor }, select: { id: true, name: true, metadata: true } }));
    if (!course) continue;
    const names = await prisma.course.findMany({ where: { id: { in: pathCourseIds(path.stages).filter((id) => done.has(id)) } }, select: { name: true } });
    const { award, created } = await awardBadge(
      student,
      { ...course, name: path.name },
      {
        key: badgeKey,
        name: path.name,
        kind: 'level',
        emoji: '🏅',
        description: `Completed the ${path.name} career path at Digitika Academy.`,
        criteria: 'Finish every required stage of the path and hold the certificate for each course in it.',
      },
      // The certificate message below is enough for the family.
      { notify: false, evidence: { narrative: `Courses completed: ${names.map((n) => n.name).join(', ')}.`.slice(0, 1000) } },
    );
    // The badge row is unique per learner and path, so only one of two requests at the same moment
    // creates it and goes on to the certificate. A badge left without one is repaired later.
    if (!created && Date.now() - award.issuedAt.getTime() < 60_000) continue;
    await issueCertificate(student, { id: course.id, name: path.name }, { notify: opts.notify, pathId: path.id });
    awarded.push(path.id);
  }
  return awarded;
}

/** The same check, never failing the request that issued the course certificate. */
export async function afterCourseCertified(student: StudentContacts, courseId: string, opts: { notify?: boolean } = {}) {
  try {
    return await checkPathCompletion(student, courseId, opts);
  } catch (err) {
    console.error('[career-paths] completion check failed', courseId, err);
    return [];
  }
}

/** Course ids in the stages that have no row, for the admin editor to refuse. */
export async function unknownCourses(stages: CareerPathData['stages']): Promise<string[]> {
  const ids = pathCourseIds(stages);
  const rows = await prisma.course.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const known = new Set(rows.map((r) => r.id));
  return ids.filter((id) => !known.has(id));
}
