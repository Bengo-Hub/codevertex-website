// What the player receives for a course and for one lesson. The outline carries no lesson text,
// so a course of hundreds of long lessons opens fast and each lesson is fetched when opened.
// Answer keys never leave the server; explanations wait for an attempt (quiz-attempt route).

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { isExtraModule } from '@/lib/learner-rules';
import { lessonKit } from '@/lib/lms-assets';
import { lessonMetadata, lessonWork, reviewState } from '@/lib/lesson-metadata';

const outlineSelect = {
  id: true,
  title: true,
  type: true,
  isPreview: true,
  durationSec: true,
  metadata: true,
  quiz: { select: { id: true, title: true } },
} satisfies Prisma.LessonSelect;

const bodySelect = {
  ...outlineSelect,
  content: true,
  videoUrl: true,
  videoUrlSd: true,
  resourceUrl: true,
  resourceName: true,
  // Same order the quiz-attempt route grades in, or answers would be marked against the wrong
  // questions. correctIndex is not selected, so it cannot be sent by mistake.
  quiz: {
    select: {
      id: true,
      title: true,
      passingScore: true,
      questions: { orderBy: { sortOrder: 'asc' }, select: { id: true, prompt: true, options: true } },
    },
  },
} satisfies Prisma.LessonSelect;

export interface LessonProgressRow {
  completedAt: Date | null;
  lastPositionSec: number | null;
  metadata: unknown;
}

/** The course outline. With no learner (the public preview) nothing is complete. */
export async function courseOutline(courseId: string, opts: { hasAccess: boolean; studentUserId?: string }) {
  const mineInCourse = opts.studentUserId ? { studentUserId: opts.studentUserId, lesson: { module: { courseId } } } : null;
  const [modules, progress, projects] = await Promise.all([
    prisma.courseModule.findMany({
      where: { courseId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, title: true, description: true, lessons: { orderBy: { sortOrder: 'asc' }, select: outlineSelect } },
    }),
    mineInCourse
      ? prisma.lessonProgress.findMany({ where: mineInCourse, select: { lessonId: true, completedAt: true, lastPositionSec: true } })
      : [],
    // Saved work holds every code draft, so it is read only for marked projects, which need it
    // to show their state.
    mineInCourse
      ? prisma.lessonProgress.findMany({
          where: { ...mineInCourse, lesson: { module: { courseId }, metadata: { path: ['lab', 'reviewed'], equals: true } } },
          select: { lessonId: true, metadata: true },
        })
      : [],
  ]);
  const byLesson = new Map(progress.map((p) => [p.lessonId, p]));
  const projectWork = new Map(projects.map((p) => [p.lessonId, p.metadata]));
  let total = 0;
  let completed = 0;

  const shaped = modules.map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description,
    lessons: m.lessons.map((l) => {
      const mine = byLesson.get(l.id);
      const meta = lessonMetadata(l.metadata);
      if (!isExtraModule(m.title)) {
        total++;
        if (mine?.completedAt) completed++;
      }
      return {
        id: l.id,
        title: l.title,
        type: l.type,
        isPreview: l.isPreview,
        durationSec: l.durationSec ?? (meta.minutes ? meta.minutes * 60 : null),
        label: meta.label ?? null,
        locked: !l.isPreview && !opts.hasAccess,
        completedAt: mine?.completedAt ?? null,
        lastPositionSec: mine?.lastPositionSec ?? null,
        review: reviewState(meta, lessonWork(projectWork.get(l.id))),
        quiz: l.quiz,
      };
    }),
  }));

  return {
    modules: shaped,
    totalLessons: total,
    completedLessons: completed,
    progressPct: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
}

export function findLessonForView(lessonId: string) {
  return prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { ...bodySelect, module: { select: { courseId: true } } },
  });
}

type ViewLesson = NonNullable<Awaited<ReturnType<typeof findLessonForView>>>;

/** One lesson in full. The caller has already checked access. */
export async function lessonBody(lesson: ViewLesson, mine?: LessonProgressRow | null) {
  const meta = lessonMetadata(lesson.metadata);
  const work = lessonWork(mine?.metadata);
  return {
    id: lesson.id,
    title: lesson.title,
    type: lesson.type,
    content: lesson.content,
    format: meta.format ?? 'markdown',
    kit: meta.kit ? { page: meta.kit.page, script: meta.script ?? null, ...(await lessonKit(meta.kit.name)) } : null,
    sources: meta.sources ?? [],
    lab: meta.lab ?? null,
    videoUrl: lesson.videoUrl,
    videoUrlSd: lesson.videoUrlSd,
    resourceUrl: lesson.resourceUrl,
    resourceName: lesson.resourceName,
    quiz: lesson.quiz && {
      ...lesson.quiz,
      questions: lesson.quiz.questions.map((q) => ({ ...q, options: Array.isArray(q.options) ? q.options.map(String) : [] })),
    },
    completedAt: mine?.completedAt ?? null,
    lastPositionSec: mine?.lastPositionSec ?? null,
    work: {
      store: work.store ?? {},
      stepsDone: work.stepsDone ?? 0,
      submissionUrl: work.submissionUrl ?? null,
      submittedAt: work.submittedAt ?? null,
      review: work.review ?? null,
      reviewState: reviewState(meta, work),
    },
  };
}

export type LessonBody = Awaited<ReturnType<typeof lessonBody>>;
export type CourseOutline = Awaited<ReturnType<typeof courseOutline>>;
