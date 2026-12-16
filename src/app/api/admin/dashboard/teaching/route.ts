import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requirePermission } from '@/lib/auth/rbac';
import { scopedCourseIds } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';

// GET /api/admin/dashboard/teaching: the teaching section of the role-based dashboard
// (classroom.view, so instructors get it). Per active course: learners, lessons, average progress
// and unanswered Q&A, plus the newest badges. Every figure is aggregated in Postgres, so the cost
// stays flat as courses and learners grow. No payment figures: those belong to dashboard.view.

const PAID = ['succeeded', 'paid'];

export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('classroom', 'view'));
  if ('response' in guard) return guard.response;

  // An instructor's dashboard covers their own courses, drafts waiting to be published included.
  const scope = await scopedCourseIds(guard.session);

  const [allCourseRows, unansweredRows, projectRows, badges] = await Promise.all([
    prisma.$queryRaw<
      { id: string; name: string; category_id: string; is_active: boolean; learners: bigint; lessons: bigint; completed: bigint }[]
    >(Prisma.sql`
      WITH learners AS (
        SELECT course_id, student_user_id FROM enrollments
        WHERE payment_status IN (${Prisma.join(PAID)}) AND student_user_id IS NOT NULL
        GROUP BY course_id, student_user_id
      ),
      lesson_counts AS (
        SELECT m.course_id, COUNT(l.id) AS lessons
        FROM course_modules m JOIN lessons l ON l.module_id = m.id GROUP BY m.course_id
      ),
      done AS (
        SELECT m.course_id, COUNT(*) AS completed
        FROM lesson_progress p
        JOIN lessons l ON l.id = p.lesson_id
        JOIN course_modules m ON m.id = l.module_id
        JOIN learners le ON le.course_id = m.course_id AND le.student_user_id = p.student_user_id
        WHERE p.completed_at IS NOT NULL
        GROUP BY m.course_id
      )
      SELECT c.id, c.name, c.category_id, c.is_active,
             (SELECT COUNT(*) FROM learners le WHERE le.course_id = c.id) AS learners,
             COALESCE(lc.lessons, 0) AS lessons,
             COALESCE(d.completed, 0) AS completed
      FROM courses c
      LEFT JOIN lesson_counts lc ON lc.course_id = c.id
      LEFT JOIN done d ON d.course_id = c.id
      ORDER BY c.category_id, c.sort_order
    `),
    // A question is unanswered until staff reply to it.
    prisma.$queryRaw<{ course_id: string; n: bigint }[]>(Prisma.sql`
      SELECT t.course_id, COUNT(*) AS n FROM course_threads t
      WHERE NOT EXISTS (SELECT 1 FROM course_replies r WHERE r.thread_id = t.id AND r.is_admin_reply = true)
      GROUP BY t.course_id
    `),
    // Projects sent in since their last mark (the same rule as reviewState in lesson-metadata.ts).
    prisma.$queryRaw<{ course_id: string; n: bigint }[]>(Prisma.sql`
      SELECT m.course_id, COUNT(*) AS n
      FROM lesson_progress p
      JOIN lessons l ON l.id = p.lesson_id
      JOIN course_modules m ON m.id = l.module_id
      WHERE l.metadata->'lab'->>'reviewed' = 'true'
        AND p.metadata->>'submittedAt' IS NOT NULL
        AND COALESCE(p.metadata->'review'->>'passed', 'false') <> 'true'
        AND COALESCE(p.metadata->'review'->>'at', '') < p.metadata->>'submittedAt'
      GROUP BY m.course_id
    `),
    prisma.badgeAward.findMany({
      where: { revoked: false, ...(scope ? { courseId: { in: scope } } : {}) },
      orderBy: { issuedAt: 'desc' },
      take: 8,
      select: { id: true, name: true, emoji: true, kind: true, studentName: true, courseName: true, issuedAt: true, verifyToken: true },
    }),
  ]);

  const courseRows = allCourseRows.filter((r) => (scope ? scope.includes(r.id) : r.is_active));
  const unanswered = new Map(unansweredRows.map((r) => [r.course_id, Number(r.n)]));
  const toMark = new Map(projectRows.map((r) => [r.course_id, Number(r.n)]));
  const courses = courseRows.map((r) => {
    const learners = Number(r.learners);
    const lessons = Number(r.lessons);
    const possible = learners * lessons;
    return {
      id: r.id,
      name: r.name,
      categoryId: r.category_id,
      isActive: r.is_active,
      learners,
      lessons,
      avgProgressPct: possible > 0 ? Math.round((Number(r.completed) / possible) * 100) : null,
      unansweredQuestions: unanswered.get(r.id) ?? 0,
      projectsToMark: toMark.get(r.id) ?? 0,
    };
  });

  return NextResponse.json({
    totals: {
      courses: courses.length,
      teaching: courses.filter((c) => c.learners > 0).length,
      learners: courses.reduce((s, c) => s + c.learners, 0),
      unansweredQuestions: courses.reduce((s, c) => s + c.unansweredQuestions, 0),
      projectsToMark: courses.reduce((s, c) => s + c.projectsToMark, 0),
      withoutContent: courses.filter((c) => c.lessons === 0).length,
    },
    courses,
    recentBadges: badges,
  });
}
