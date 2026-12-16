import { NextRequest, NextResponse } from 'next/server';
import type { StudentUser } from '@prisma/client';
import { prisma } from '@/lib/db';
import { hasPermission, resolveDigitikaSession } from '@/lib/auth/rbac';
import { canAccessCourse } from '@/lib/auth/course-scope';
import { signScopedToken, verifyScopedToken } from '@/lib/auth/session-crypto';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { mayWrite, viewerOf, type LearnerViewer } from '@/lib/learner-identity';
import { ACTIVE_ENROLLMENT_STATUSES } from '@/lib/learner-rules';
import { getParentSession } from '@/lib/parent-access';
import { levelLockFor, type LevelLock } from '@/lib/series-enrollment';

export type { LevelLock };

// A parent session lasts 30 minutes because it also opens payments. Lessons run longer, so
// opening one with it also sets this session, which is good for this child's lessons only.
const LESSON_COOKIE = 'cv_lessons';
const LESSON_PURPOSE = 'lesson-session';
const LESSON_HOURS = 8;

export interface LearnerAccess {
  student: StudentUser;
  viewer: LearnerViewer;
}

/** The child whose lessons an open guardian lesson session covers, if any. */
export async function lessonSessionStudent(req: NextRequest): Promise<string | null> {
  const payload = await verifyScopedToken<{ sid: string; exp: number }>(LESSON_PURPOSE, req.cookies.get(LESSON_COOKIE)?.value);
  return payload?.sid ?? null;
}

/** Keeps a guardian who came in with a one-time code signed in to this child's lessons. */
export async function extendLessonSession(req: NextRequest, res: NextResponse, access: LearnerAccess) {
  if (access.viewer !== 'guardian' || (await getParentSession(req)) !== access.student.id) return;
  const maxAge = LESSON_HOURS * 60 * 60;
  const token = await signScopedToken(LESSON_PURPOSE, { sid: access.student.id, exp: Math.floor(Date.now() / 1000) + maxAge });
  res.cookies.set(LESSON_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/students',
    maxAge,
  });
}

/**
 * The guard on every /api/students/[studentId] lesson route: the learner, their guardian, or
 * staff who may view the course (read only). A Student ID alone opens nothing, and an unknown ID
 * gets the same answer as someone else's, so IDs cannot be probed.
 */
export async function requireLearner(
  req: NextRequest,
  studentId: string,
  opts: { courseId?: string; write?: boolean } = {}
): Promise<LearnerAccess | { response: NextResponse }> {
  const [session, parentId, lessonId] = await Promise.all([
    resolveDigitikaSession(req),
    getParentSession(req),
    lessonSessionStudent(req),
  ]);
  if (!session && !parentId && !lessonId) {
    return { response: NextResponse.json({ error: 'Sign in to open your course.', code: 'sign_in' }, { status: 401 }) };
  }

  const id = studentId.trim();
  const student =
    (await prisma.studentUser.findUnique({ where: { id: id.toUpperCase() } })) ??
    (await prisma.studentUser.findUnique({ where: { id } }));
  const refuse = () => ({
    response: NextResponse.json({ error: 'This account cannot open that course.', code: 'not_yours' }, { status: 403 }),
  });
  if (!student) return refuse();

  const staff =
    !!session &&
    !!opts.courseId &&
    hasPermission(session, digitikaPerm('classroom', 'view')) &&
    (await canAccessCourse(session, opts.courseId));
  const viewer = viewerOf(student, {
    userId: session?.userId,
    email: session?.email,
    cookieStudentId: [parentId, lessonId].find((c) => c === student.id),
    staff,
  });
  if (!viewer) return refuse();
  if (opts.write && !mayWrite(viewer)) {
    return { response: NextResponse.json({ error: 'Staff can view a learner\'s course but not work in it.', code: 'read_only' }, { status: 403 }) };
  }
  return { student, viewer };
}

/** Whether a learner has paid for a course, and whether its series level is open to them yet. */
export async function courseAccess(studentUserId: string, courseId: string) {
  const enrollment = await prisma.enrollment.findFirst({
    // Any paid enrollment counts: a later abandoned checkout must not lock a paid learner out.
    where: { studentUserId, courseId, paymentStatus: { in: ACTIVE_ENROLLMENT_STATUSES } },
    orderBy: { createdAt: 'desc' },
  });
  const paid = Boolean(enrollment);
  // A paid series level still waits for the previous level's certificate.
  const levelLock: LevelLock = paid ? await levelLockFor(studentUserId, courseId) : { locked: false };
  return { enrollment, paid, levelLock, hasAccess: paid && !levelLock.locked };
}

/** The refusal for a lesson the learner may not work on, or null when they may. */
export async function lessonRefusal(studentUserId: string, courseId: string, isPreview: boolean) {
  const access = await courseAccess(studentUserId, courseId);
  if (isPreview || access.hasAccess) return { access, response: null };
  const response = access.paid
    ? NextResponse.json({ error: `Finish ${access.levelLock.previous?.name ?? 'the previous level'} first`, levelLock: access.levelLock }, { status: 403 })
    : NextResponse.json({ error: 'No paid enrollment for this course' }, { status: 403 });
  return { access, response };
}
