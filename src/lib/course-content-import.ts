// Bulk import of a course's LMS content (modules, lessons, quizzes) and its badges from one JSON
// document, the format of docs/scratchjr/content/level-*.json. Used by
// POST /api/admin/courses/[id]/content-import.
//
// Each module may carry a session badge; it is tied to the module's quiz lesson, so passing that
// quiz earns it. levelBadge is awarded when every lesson is done, showcaseBadge is a project
// badge an instructor awards.
//
// Three ways to load a course that already has content:
//   (none)        refused, so nothing is overwritten by accident
//   replace=true  deletes and reloads, and only while no learner has started
//   update=true   changes lessons in place. A lesson keeps its row, and so every learner's
//                 progress, when its key matches (or, the first time, its title). Lessons missing
//                 from the document stay and are reported, never deleted.
// dryRun=true reports what an import would do and writes nothing.

import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { lessonMetadataSchema } from '@/lib/lesson-metadata';
import { badgeDefSchema, courseBadges, type BadgeDef, type CourseBadges } from '@/lib/badge-rules';

const badgeIn = badgeDefSchema.omit({ kind: true, lessonId: true }).partial({ description: true, criteria: true });

const questionSchema = z
  .object({
    prompt: z.string().trim().min(1).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(8),
    correctIndex: z.number().int().min(0),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: 'correctIndex is outside the options' });

const sourceKey = z.string().trim().min(1).max(120).regex(/^[\w:.-]+$/, 'Use letters, numbers and : . _ -');

const lessonSchema = z.object({
  key: sourceKey.optional(),
  metadata: lessonMetadataSchema.optional(),
  durationSec: z.number().int().min(0).max(86_400).optional(),
  title: z.string().trim().min(1).max(200),
  type: z.enum(['TEXT', 'QUIZ', 'VIDEO', 'RESOURCE', 'LAB', 'PRACTICE']).default('TEXT'),
  content: z.string().max(200_000).optional(),
  videoUrl: z.string().trim().max(500).optional(),
  resourceUrl: z.string().trim().max(500).optional(),
  resourceName: z.string().trim().max(200).optional(),
  isPreview: z.boolean().optional(),
  quiz: z
    .object({
      title: z.string().trim().min(1).max(200),
      passingScore: z.number().int().min(1).max(100).default(60),
      questions: z.array(questionSchema).min(1).max(100),
    })
    .optional(),
});

export const contentImportSchema = z
  .object({
    modules: z
      .array(
        z.object({
          key: sourceKey.optional(),
          title: z.string().trim().min(1).max(200),
          description: z.string().trim().max(2000).optional(),
          badge: badgeIn.nullable().optional(),
          lessons: z.array(lessonSchema).min(1).max(100),
        })
      )
      .min(1)
      .max(40),
    levelBadge: badgeIn.nullable().optional(),
    showcaseBadge: badgeIn.nullable().optional(),
  })
  .passthrough()
  .superRefine((doc, ctx) => {
    const seen = new Set<string>();
    doc.modules.forEach((m, mi) =>
      m.lessons.forEach((l, li) => {
        if (l.key && seen.has(l.key)) {
          ctx.addIssue({ code: 'custom', path: ['modules', mi, 'lessons', li, 'key'], message: `The key ${l.key} is used twice` });
        }
        if (l.key) seen.add(l.key);
        const why = l.metadata?.explanations;
        if (why && why.length !== (l.quiz?.questions.length ?? 0)) {
          ctx.addIssue({ code: 'custom', path: ['modules', mi, 'lessons', li, 'metadata', 'explanations'], message: 'Give one explanation per question' });
        }
        if ((l.type === 'QUIZ') !== Boolean(l.quiz)) {
          ctx.addIssue({ code: 'custom', path: ['modules', mi, 'lessons', li], message: 'A QUIZ lesson needs a quiz, and only a QUIZ lesson has one' });
        }
      })
    );
  });

export type ContentImport = z.infer<typeof contentImportSchema>;

export class ImportConflict extends Error {}

/** Badge config after an import: imported badges replace same-key ones; settings are kept. Pure. */
export function mergeImportedBadges(stored: CourseBadges, imported: BadgeDef[], level: BadgeDef | null): CourseBadges {
  const keys = new Set(imported.map((d) => d.key));
  return {
    ...stored,
    definitions: [...stored.definitions.filter((d) => !keys.has(d.key)), ...imported],
    levelBadge: level ?? stored.levelBadge ?? null,
  };
}

export interface StoredModule {
  id: string;
  title: string;
  sourceKey: string | null;
  lessons: { id: string; title: string; type: string; sourceKey: string | null }[];
}

export interface ImportPlan {
  /** The row each document module and lesson updates, or null where one is created. */
  modules: { id: string | null; lessons: (string | null)[] }[];
  /** Stored lessons the document does not mention. They stay. */
  unmatched: { id: string; title: string }[];
  created: number;
  updated: number;
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Matches a document to what is stored. Keys win wherever the lesson sits now, so a lesson may
 * move between modules. Rows loaded before keys existed are matched by module and lesson title.
 * A title match needs both to be a quiz or neither, so quiz attempts keep their meaning. Pure.
 */
export function planImport(stored: StoredModule[], doc: ContentImport): ImportPlan {
  const lessonByKey = new Map(stored.flatMap((m) => m.lessons).flatMap((l) => (l.sourceKey ? [[l.sourceKey, l.id] as const] : [])));
  const takenModules = new Set<string>();
  const taken = new Set<string>();
  // Keyed rows are reserved first, so a title match can never claim another lesson's row.
  for (const l of doc.modules.flatMap((m) => m.lessons)) if (l.key && lessonByKey.has(l.key)) taken.add(lessonByKey.get(l.key)!);

  const modules = doc.modules.map((m) => {
    const match =
      stored.find((s) => m.key && s.sourceKey === m.key && !takenModules.has(s.id)) ??
      stored.find((s) => !s.sourceKey && norm(s.title) === norm(m.title) && !takenModules.has(s.id));
    if (match) takenModules.add(match.id);
    return {
      id: match?.id ?? null,
      lessons: m.lessons.map((l) => {
        const byKey = l.key ? lessonByKey.get(l.key) : undefined;
        if (byKey) return byKey;
        const byTitle = match?.lessons.find(
          (s) => !s.sourceKey && !taken.has(s.id) && norm(s.title) === norm(l.title) && (s.type === 'QUIZ') === (l.type === 'QUIZ')
        );
        if (byTitle) taken.add(byTitle.id);
        return byTitle?.id ?? null;
      }),
    };
  });
  const ids = modules.flatMap((m) => m.lessons);
  return {
    modules,
    unmatched: stored.flatMap((m) => m.lessons).filter((l) => !taken.has(l.id)).map((l) => ({ id: l.id, title: l.title })),
    created: ids.filter((id) => !id).length,
    updated: ids.filter(Boolean).length,
  };
}

export interface ImportOptions {
  replace?: boolean;
  update?: boolean;
  dryRun?: boolean;
}

type LessonIn = ContentImport['modules'][number]['lessons'][number];
type Tx = Prisma.TransactionClient;

// Rows a document no longer mentions sort after everything it does.
const LEFTOVER_ORDER = 100_000;

async function saveQuiz(tx: Tx, lessonId: string, quiz: NonNullable<LessonIn['quiz']>) {
  const head = { title: quiz.title, passingScore: quiz.passingScore };
  const row = await tx.quiz.upsert({ where: { lessonId }, create: { lessonId, ...head }, update: head, select: { id: true } });
  // Attempts belong to the quiz, not its questions, so past scores stay.
  await tx.quizQuestion.deleteMany({ where: { quizId: row.id } });
  await tx.quizQuestion.createMany({
    data: quiz.questions.map((q, qi) => ({ quizId: row.id, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, sortOrder: qi })),
  });
}

async function saveLesson(tx: Tx, moduleId: string, id: string | null, l: LessonIn, index: number): Promise<string> {
  const data = {
    moduleId,
    title: l.title,
    type: l.type,
    content: l.content ?? null,
    videoUrl: l.videoUrl ?? null,
    resourceUrl: l.resourceUrl ?? null,
    resourceName: l.resourceName ?? null,
    isPreview: l.isPreview ?? false,
    sourceKey: l.key ?? null,
    metadata: (l.metadata ?? {}) as Prisma.InputJsonValue,
    ...(l.durationSec !== undefined ? { durationSec: l.durationSec } : {}),
    sortOrder: (index + 1) * 10,
  };
  const row = id
    ? await tx.lesson.update({ where: { id }, data, select: { id: true } })
    : await tx.lesson.create({ data, select: { id: true } });
  if (l.quiz) await saveQuiz(tx, row.id, l.quiz);
  return row.id;
}

export async function importCourseContent(courseId: string, doc: ContentImport, opts: ImportOptions = {}) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, metadata: true } });
  if (!course) throw new ImportConflict('Course not found');

  return prisma.$transaction(
    async (tx) => {
      let stored: StoredModule[] = await tx.courseModule.findMany({
        where: { courseId },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true, title: true, sourceKey: true,
          lessons: { orderBy: { sortOrder: 'asc' }, select: { id: true, title: true, type: true, sourceKey: true } },
        },
      });
      if (stored.length > 0 && !opts.update) {
        if (!opts.replace) throw new ImportConflict(`The course already has ${stored.length} modules. Send update=true to change them in place.`);
        const started = await tx.lessonProgress.count({ where: { lesson: { module: { courseId } } } });
        if (started > 0) throw new ImportConflict('Learners have progress on the current content, so it cannot be replaced. Send update=true instead.');
        if (!opts.dryRun) await tx.courseModule.deleteMany({ where: { courseId } });
        stored = [];
      }

      const plan = planImport(stored, doc);
      const counts = {
        modules: doc.modules.length,
        lessons: plan.modules.reduce((n, m) => n + m.lessons.length, 0),
        questions: doc.modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + (l.quiz?.questions.length ?? 0), 0), 0),
        created: plan.created,
        updated: plan.updated,
        unmatched: plan.unmatched,
      };
      if (opts.dryRun) return { ...counts, badges: 0, dryRun: true };

      // Modules first, so a lesson can move into one that did not exist before.
      const moduleIds: string[] = [];
      for (const [mi, m] of doc.modules.entries()) {
        const data = { title: m.title, description: m.description ?? null, sourceKey: m.key ?? null, sortOrder: (mi + 1) * 10 };
        const id = plan.modules[mi].id;
        const row = id
          ? await tx.courseModule.update({ where: { id }, data, select: { id: true } })
          : await tx.courseModule.create({ data: { courseId, ...data }, select: { id: true } });
        moduleIds.push(row.id);
      }

      const sessionBadges: BadgeDef[] = [];
      for (const [mi, m] of doc.modules.entries()) {
        let quizLesson: string | undefined;
        for (const [li, l] of m.lessons.entries()) {
          const id = await saveLesson(tx, moduleIds[mi], plan.modules[mi].lessons[li], l, li);
          // The module's last quiz earns its badge.
          if (l.type === 'QUIZ') quizLesson = id;
        }
        if (m.badge) {
          sessionBadges.push({
            ...m.badge,
            description: m.badge.description ?? '',
            criteria: m.badge.criteria || (quizLesson ? `Pass the ${m.title} quiz.` : `Complete ${m.title}.`),
            kind: 'session',
            ...(quizLesson ? { lessonId: quizLesson } : {}),
          });
        }
      }

      if (plan.unmatched.length > 0) {
        await tx.lesson.updateMany({ where: { id: { in: plan.unmatched.map((l) => l.id) } }, data: { sortOrder: LEFTOVER_ORDER } });
      }
      // A module the document dropped goes last, or away when all its lessons moved out of it.
      const dropped = stored.filter((m) => !moduleIds.includes(m.id)).map((m) => m.id);
      if (dropped.length > 0) {
        await tx.courseModule.deleteMany({ where: { id: { in: dropped }, lessons: { none: {} } } });
        await tx.courseModule.updateMany({ where: { id: { in: dropped } }, data: { sortOrder: LEFTOVER_ORDER } });
      }

      const extra: BadgeDef[] = [];
      if (doc.showcaseBadge) {
        extra.push({
          ...doc.showcaseBadge,
          description: doc.showcaseBadge.description ?? '',
          criteria: doc.showcaseBadge.criteria || 'Plan, build and present an own project at the showcase.',
          kind: 'project',
        });
      }
      const level: BadgeDef | null = doc.levelBadge
        ? {
            ...doc.levelBadge,
            description: doc.levelBadge.description ?? '',
            criteria: doc.levelBadge.criteria || 'Complete every lesson of the level.',
            kind: 'level',
          }
        : null;

      const base = course.metadata && typeof course.metadata === 'object' && !Array.isArray(course.metadata) ? (course.metadata as Record<string, unknown>) : {};
      const badges = mergeImportedBadges(courseBadges(base), [...sessionBadges, ...extra], level);
      await tx.course.update({
        where: { id: courseId },
        data: { metadata: { ...base, badges } as unknown as Prisma.InputJsonValue },
      });

      return { ...counts, badges: badges.definitions.length + (badges.levelBadge ? 1 : 0) };
    },
    { timeout: 180_000, maxWait: 10_000 }
  );
}
