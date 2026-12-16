// What a lesson carries beyond its columns (Lesson.metadata) and what a learner's work on it
// carries (LessonProgress.metadata). Pure: shared by the import, the API routes, the player and
// the tests. Both parsers fall back to an empty value, so a malformed row never breaks a course.

import { z } from 'zod';

export const lessonMetadataSchema = z
  .object({
    /** markdown: rendered by the page. html: shown in the sandboxed lab runtime. */
    format: z.enum(['markdown', 'html']).optional(),
    /** Time a learner should plan for. */
    minutes: z.number().int().min(1).max(1200).optional(),
    /** Class day, or any short label shown above the title. */
    label: z.string().trim().max(60).optional(),
    /** LAB lessons. */
    lab: z
      .object({
        steps: z.number().int().min(0).max(60),
        /** Whether a link to the work is asked for. */
        submission: z.enum(['none', 'optional', 'required']).optional(),
        /** An instructor marks it: the lesson is done when the mark passes, not when ticked. */
        reviewed: z.boolean().optional(),
        passPct: z.number().int().min(1).max(100).optional(),
        /** How the work is marked, shown to the learner and the instructor. */
        rubric: z.array(z.object({ criterion: z.string().trim().min(1).max(300), points: z.number().int().min(1).max(100) })).max(12).optional(),
      })
      .optional(),
    /** The practice tools this lesson uses, and the key its work was saved under (LmsAsset.kit). */
    kit: z.object({ name: z.string().regex(/^[a-z0-9-]{1,40}$/), page: z.string().max(60) }).optional(),
    /** Extra missions for the kit's tools, run inside the sandboxed frame before they start. */
    script: z.string().max(200_000).optional(),
    /** Why each quiz answer is right, in question order. Sent only after an attempt. */
    explanations: z.array(z.string().max(1000)).max(60).optional(),
    /** Where the facts came from and when they were checked. */
    sources: z.array(z.object({ title: z.string().max(200), url: z.string().url().max(500), checkedOn: z.string().max(10) })).max(20).optional(),
  })
  .passthrough();

export type LessonMetadata = z.infer<typeof lessonMetadataSchema>;

export function lessonMetadata(raw: unknown): LessonMetadata {
  const parsed = lessonMetadataSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : {};
}

/**
 * The explanations after a quiz is edited, in the new question order. A question without one keeps
 * what its wording had before, so moving or removing a question never shows the wrong reason.
 */
export function editedExplanations(
  questions: { prompt: string; explanation?: string }[],
  before: { prompts: string[]; explanations: string[] }
): string[] {
  const old = new Map(before.prompts.map((p, i) => [p.trim(), before.explanations[i] ?? '']));
  return questions.map((q) => (q.explanation ?? old.get(q.prompt.trim()) ?? '').trim());
}

/** Saved tool state is small text (ticks, code drafts); the cap keeps a row from growing freely. */
export const MAX_STORE_BYTES = 120_000;

export const submissionUrlSchema = z
  .string()
  .trim()
  .max(500)
  .url('Enter the full link, starting with https://')
  .regex(/^https:\/\//i, 'Use a link that starts with https://');

export const lessonWorkSchema = z.object({
  /** The runtime's saved keys (ticks, answers, code), as text. */
  store: z
    .record(z.string().max(200), z.string().max(60_000))
    .refine((s) => JSON.stringify(s).length <= MAX_STORE_BYTES, { message: 'Saved work is too large' })
    .optional(),
  stepsDone: z.number().int().min(0).max(60).optional(),
  submissionUrl: submissionUrlSchema.optional(),
});

export interface LessonWork {
  store?: Record<string, string>;
  stepsDone?: number;
  submissionUrl?: string;
  submittedAt?: string;
  /** Set when an instructor marks a reviewed lab. */
  review?: { score: number; maxScore: number; passed: boolean; remarks?: string; by: string; at: string };
}

export function lessonWork(raw: unknown): LessonWork {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as LessonWork) : {};
}

/**
 * Why a lesson cannot be marked done by the learner yet, or '' when it can. A quiz is done by
 * passing it and a reviewed project by the instructor's mark, so neither can be ticked off.
 */
export function completionProblem(type: string, hasQuiz: boolean, metadata: LessonMetadata, work: LessonWork): string {
  if (type === 'QUIZ' && hasQuiz) return 'Pass the quiz to finish this lesson.';
  if (type !== 'LAB' || !metadata.lab) return '';
  const { steps, submission, reviewed } = metadata.lab;
  if (reviewed) return 'Your instructor marks this project. It is done once they pass it.';
  if (steps > 0 && (work.stepsDone ?? 0) < steps) return `Finish every step first (${work.stepsDone ?? 0} of ${steps} done).`;
  if (submission === 'required' && !work.submissionUrl) return 'Add the link to your work first.';
  return '';
}

export type ReviewState = 'none' | 'to-submit' | 'waiting' | 'passed' | 'changes';

/** Where a reviewed project stands. Submitting again after a failed mark puts it back in the queue. */
export function reviewState(metadata: LessonMetadata, work: LessonWork): ReviewState {
  if (!metadata.lab?.reviewed) return 'none';
  if (work.review?.passed) return 'passed';
  if (!work.submittedAt) return 'to-submit';
  return work.review && work.review.at >= work.submittedAt ? 'changes' : 'waiting';
}

/** The share of the marks a project needs when the lesson does not set its own. */
export const DEFAULT_PASS_PCT = 60;

/** An instructor's points as a mark, checked against the project's rubric. */
export function projectMark(lab: NonNullable<LessonMetadata['lab']>, points: number[]) {
  const max = lab.rubric?.length ? lab.rubric.map((r) => r.points) : [100];
  if (points.length !== max.length) return { error: 'Give points for every line of the marking guide' };
  if (points.some((p, i) => p > max[i])) return { error: 'Points are above the maximum for a line' };
  const score = points.reduce((s, p) => s + p, 0);
  const maxScore = max.reduce((s, p) => s + p, 0);
  const scorePct = Math.round((score / maxScore) * 100);
  return { score, maxScore, scorePct, passed: score * 100 >= maxScore * (lab.passPct ?? DEFAULT_PASS_PCT) };
}
