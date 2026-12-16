import { prisma } from '@/lib/db';

/**
 * Credit for lessons shared between courses. Two lessons with the same sourceKey are the same
 * lesson, so one finished in another course counts here too and nobody repeats it. Runs when a
 * learner opens a course: one indexed insert from select, and nothing to do most of the time.
 * A project an instructor must mark is never carried over on its own.
 */
export async function creditSharedLessons(studentUserId: string, courseId: string): Promise<number> {
  return prisma.$executeRaw`
    INSERT INTO lesson_progress (id, lesson_id, student_user_id, completed_at, metadata, created_at, updated_at)
    SELECT 'shared_' || md5(target.id || ${studentUserId}), target.id, ${studentUserId}, MIN(lp.completed_at), '{}'::jsonb, NOW(), NOW()
    FROM lessons target
    JOIN course_modules m ON m.id = target.module_id AND m.course_id = ${courseId}
    JOIN lessons other ON other.source_key = target.source_key AND other.id <> target.id
    JOIN lesson_progress lp ON lp.lesson_id = other.id AND lp.student_user_id = ${studentUserId} AND lp.completed_at IS NOT NULL
    LEFT JOIN lesson_progress mine ON mine.lesson_id = target.id AND mine.student_user_id = ${studentUserId}
    WHERE target.source_key IS NOT NULL
      AND COALESCE((target.metadata -> 'lab' ->> 'reviewed')::boolean, FALSE) = FALSE
      AND mine.completed_at IS NULL
    GROUP BY target.id
    ON CONFLICT (lesson_id, student_user_id)
    DO UPDATE SET completed_at = EXCLUDED.completed_at, updated_at = NOW()
    WHERE lesson_progress.completed_at IS NULL`;
}
