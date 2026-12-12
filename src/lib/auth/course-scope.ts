import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { DigitikaSession, hasPermission, requirePermission } from '@/lib/auth/rbac';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

/**
 * Course-level scoping for the admin panel.
 *
 * Anyone holding digitika.courses.manage (Digitika Admin, Digitika Staff) or the platform
 * bypass works across every course. Anyone else, an instructor in practice, works only on
 * the courses they are assigned to (CourseInstructor) or created (Course.createdBy). The
 * module permissions still decide WHAT they may do; this decides on WHICH courses.
 */
export function isCourseScoped(session: DigitikaSession): boolean {
  return !hasPermission(session, digitikaPerm('courses', 'manage'));
}

/** Course ids the session may work on, or null for every course. */
export async function scopedCourseIds(session: DigitikaSession): Promise<string[] | null> {
  if (!isCourseScoped(session)) return null;
  const [assigned, created] = await Promise.all([
    prisma.courseInstructor.findMany({ where: { siteUserId: session.userId }, select: { courseId: true } }),
    prisma.course.findMany({ where: { createdBy: session.userId }, select: { id: true } }),
  ]);
  return [...new Set([...assigned.map((a) => a.courseId), ...created.map((c) => c.id)])];
}

/** Prisma `where` fragment limiting a model with a courseId column to the session's courses. */
export async function courseIdFilter(session: DigitikaSession): Promise<{ courseId?: { in: string[] } }> {
  const ids = await scopedCourseIds(session);
  return ids ? { courseId: { in: ids } } : {};
}

/**
 * Combines an optional ?courseId= filter with the session scope. A requested course
 * outside the scope matches nothing rather than widening the result.
 */
export function narrowCourseFilter(
  scope: string[] | null,
  requested?: string
): { courseId?: string | { in: string[] } } {
  if (!scope) return requested ? { courseId: requested } : {};
  if (requested) return { courseId: scope.includes(requested) ? requested : { in: [] } };
  return { courseId: { in: scope } };
}

export async function canAccessCourse(session: DigitikaSession, courseId: string): Promise<boolean> {
  if (!isCourseScoped(session)) return true;
  const ids = await scopedCourseIds(session);
  return ids!.includes(courseId);
}

export type CourseRef =
  | { courseId: string }
  | { moduleId: string }
  | { lessonId: string }
  | { threadId: string }
  | { announcementId: string };

/** Resolves the course a module, lesson, thread or announcement belongs to. */
export async function resolveCourseId(ref: CourseRef): Promise<string | null> {
  if ('courseId' in ref) return ref.courseId;
  if ('moduleId' in ref) {
    const m = await prisma.courseModule.findUnique({ where: { id: ref.moduleId }, select: { courseId: true } });
    return m?.courseId ?? null;
  }
  if ('lessonId' in ref) {
    const l = await prisma.lesson.findUnique({ where: { id: ref.lessonId }, select: { module: { select: { courseId: true } } } });
    return l?.module.courseId ?? null;
  }
  if ('threadId' in ref) {
    const t = await prisma.courseThread.findUnique({ where: { id: ref.threadId }, select: { courseId: true } });
    return t?.courseId ?? null;
  }
  const a = await prisma.courseAnnouncement.findUnique({ where: { id: ref.announcementId }, select: { courseId: true } });
  return a?.courseId ?? null;
}

/**
 * requirePermission plus a course check. An unknown record passes through (the route
 * answers its own 404); a known course outside the session's scope is a 403.
 */
export async function requireCourseAccess(
  req: NextRequest,
  code: string,
  ref: CourseRef
): Promise<{ session: DigitikaSession } | { response: NextResponse }> {
  const guard = await requirePermission(req, code);
  if ('response' in guard) return guard;
  if (!isCourseScoped(guard.session)) return guard;
  const courseId = await resolveCourseId(ref);
  if (courseId && !(await canAccessCourse(guard.session, courseId))) {
    console.warn(`[rbac] 403 ${req.method} ${req.nextUrl.pathname} user=${guard.session.email} course=${courseId} not assigned`);
    return {
      response: NextResponse.json(
        { error: 'Forbidden', reason: 'You are not assigned to this course' },
        { status: 403 }
      ),
    };
  }
  return guard;
}
