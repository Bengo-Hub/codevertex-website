// Bulk import of a course's LMS content (modules, lessons, quizzes) and its badges from one JSON
// document, the format of docs/scratchjr/content/level-*.json. Used by
// POST /api/admin/courses/[id]/content-import.
//
// Each module may carry a session badge; it is tied to the module's quiz lesson, so passing that
// quiz earns it. levelBadge is awarded when every lesson is done, showcaseBadge is a project
// badge an instructor awards. Import never deletes progress: replacing content that learners
// have already started is refused.

import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { badgeDefSchema, courseBadges, type BadgeDef, type CourseBadges } from '@/lib/badge-rules';

const badgeIn = badgeDefSchema.omit({ kind: true, lessonId: true }).partial({ description: true, criteria: true });

const questionSchema = z
  .object({
    prompt: z.string().trim().min(1).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(8),
    correctIndex: z.number().int().min(0),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: 'correctIndex is outside the options' });

const lessonSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(['TEXT', 'QUIZ', 'VIDEO', 'RESOURCE']).default('TEXT'),
  content: z.string().max(60000).optional(),
  videoUrl: z.string().trim().max(500).optional(),
  resourceUrl: z.string().trim().max(500).optional(),
  resourceName: z.string().trim().max(200).optional(),
  isPreview: z.boolean().optional(),
  quiz: z
    .object({
      title: z.string().trim().min(1).max(200),
      passingScore: z.number().int().min(1).max(100).default(60),
      questions: z.array(questionSchema).min(1).max(50),
    })
    .optional(),
});

export const contentImportSchema = z
  .object({
    modules: z
      .array(
        z.object({
          key: z.string().trim().max(60).optional(),
          title: z.string().trim().min(1).max(200),
          description: z.string().trim().max(2000).optional(),
          badge: badgeIn.nullable().optional(),
          lessons: z.array(lessonSchema).min(1).max(60),
        })
      )
      .min(1)
      .max(40),
    levelBadge: badgeIn.nullable().optional(),
    showcaseBadge: badgeIn.nullable().optional(),
  })
  .passthrough()
  .superRefine((doc, ctx) => {
    doc.modules.forEach((m, mi) =>
      m.lessons.forEach((l, li) => {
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

export async function importCourseContent(courseId: string, doc: ContentImport, opts: { replace?: boolean } = {}) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, metadata: true } });
  if (!course) throw new ImportConflict('Course not found');

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.courseModule.count({ where: { courseId } });
      if (existing > 0) {
        if (!opts.replace) throw new ImportConflict(`The course already has ${existing} modules. Send replace=true to swap them.`);
        const started = await tx.lessonProgress.count({ where: { lesson: { module: { courseId } } } });
        if (started > 0) throw new ImportConflict('Learners have progress on the current content, so it cannot be replaced.');
        await tx.courseModule.deleteMany({ where: { courseId } });
      }

      const sessionBadges: BadgeDef[] = [];
      let lessonCount = 0;
      let questionCount = 0;
      for (const [mi, m] of doc.modules.entries()) {
        const created = await tx.courseModule.create({
          data: {
            courseId,
            title: m.title,
            description: m.description ?? null,
            sortOrder: (mi + 1) * 10,
            lessons: {
              create: m.lessons.map((l, li) => ({
                title: l.title,
                type: l.type,
                content: l.content ?? null,
                videoUrl: l.videoUrl ?? null,
                resourceUrl: l.resourceUrl ?? null,
                resourceName: l.resourceName ?? null,
                isPreview: l.isPreview ?? false,
                sortOrder: (li + 1) * 10,
                ...(l.quiz
                  ? {
                      quiz: {
                        create: {
                          title: l.quiz.title,
                          passingScore: l.quiz.passingScore,
                          questions: {
                            create: l.quiz.questions.map((q, qi) => ({
                              prompt: q.prompt,
                              options: q.options,
                              correctIndex: q.correctIndex,
                              sortOrder: qi,
                            })),
                          },
                        },
                      },
                    }
                  : {}),
              })),
            },
          },
          include: { lessons: { select: { id: true, type: true, sortOrder: true }, orderBy: { sortOrder: 'asc' } } },
        });
        lessonCount += m.lessons.length;
        questionCount += m.lessons.reduce((n, l) => n + (l.quiz?.questions.length ?? 0), 0);

        if (m.badge) {
          // The module's last quiz earns its badge.
          const quizLesson = [...created.lessons].reverse().find((l) => l.type === 'QUIZ');
          sessionBadges.push({
            ...m.badge,
            description: m.badge.description ?? '',
            criteria: m.badge.criteria || (quizLesson ? `Pass the ${m.title} quiz.` : `Complete ${m.title}.`),
            kind: 'session',
            ...(quizLesson ? { lessonId: quizLesson.id } : {}),
          });
        }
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

      return { modules: doc.modules.length, lessons: lessonCount, questions: questionCount, badges: badges.definitions.length + (badges.levelBadge ? 1 : 0) };
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}
