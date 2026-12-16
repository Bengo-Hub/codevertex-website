// Career path rules: what a path is, what counts as finishing it and what comes next. Pure, so the
// seed, the pages, the awards and the tests share one definition. Queries live in path-progress.ts.

import { z } from 'zod';

const courseId = z.string().trim().min(2).max(80);

export const stageSchema = z.object({
  title: z.string().trim().min(2).max(100),
  note: z.string().trim().max(300).optional(),
  /** all: every track is required. one: any single track. optional: recommended only. */
  need: z.enum(['all', 'one', 'optional']),
  /** Each track is one course, or several taken in order as one choice. */
  tracks: z.array(z.array(courseId).min(1).max(6)).min(1).max(12),
});

const image = z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Use a /path or https:// URL');
const slug = z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens');

export const pathFieldsSchema = z.object({
  slug,
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(140),
  description: z.string().trim().max(1500),
  audience: z.string().trim().max(500),
  roles: z.array(z.string().trim().min(2).max(60)).max(12),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #9100B0'),
  coverImage: image.nullish(),
  stages: z.array(stageSchema).min(1).max(10),
  sortOrder: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
});

export const pathCreateSchema = pathFieldsSchema.partial().required({ name: true, stages: true }).extend({ id: slug });
export const pathPatchSchema = pathFieldsSchema.partial();

export type PathStage = z.infer<typeof stageSchema>;

export interface CareerPathData {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  audience: string;
  roles: string[];
  color: string;
  coverImage?: string | null;
  stages: PathStage[];
}

/** The stages of a stored row; malformed JSON gives none, so a page never breaks on one. */
export function pathStages(raw: unknown): PathStage[] {
  const parsed = z.array(stageSchema).safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export const pathCourseIds = (stages: PathStage[]): string[] => [...new Set(stages.flatMap((s) => s.tracks.flat()))];

const trackDone = (track: string[], done: ReadonlySet<string>) => track.every((id) => done.has(id));

export function stageDone(stage: PathStage, done: ReadonlySet<string>): boolean {
  if (stage.need === 'one') return stage.tracks.some((t) => trackDone(t, done));
  return stage.tracks.every((t) => trackDone(t, done));
}

/** Every required stage is done. A path with no required stage cannot be completed. */
export function pathComplete(stages: PathStage[], done: ReadonlySet<string>): boolean {
  const required = stages.filter((s) => s.need !== 'optional');
  return required.length > 0 && required.every((s) => stageDone(s, done));
}

/** Whether a learner could finish the path with the courses on sale today. */
export const pathReady = (stages: PathStage[], onSale: ReadonlySet<string>): boolean => pathComplete(stages, onSale);

/** The completed course that stands for the path's award: the first one in path order. */
export function anchorCourse(stages: PathStage[], done: ReadonlySet<string>): string | null {
  return pathCourseIds(stages.filter((s) => s.need !== 'optional')).find((id) => done.has(id)) ?? null;
}

/**
 * What to take next: the rest of a track already started, then the first course on sale in each
 * open required stage, then in the optional stages after the furthest one reached. Only courses
 * in `onSale` and not yet owned are suggested.
 */
export function nextCourses(
  stages: PathStage[],
  state: { done: ReadonlySet<string>; owned: ReadonlySet<string>; onSale: ReadonlySet<string> },
  limit = 3,
): string[] {
  const open = (id: string) => !state.done.has(id) && !state.owned.has(id) && state.onSale.has(id);
  const touched = (id: string) => state.done.has(id) || state.owned.has(id);
  const out: string[] = [];
  const add = (id: string | undefined) => { if (id && !out.includes(id)) out.push(id); };
  const firstOpen = (track: string[]) => {
    // A track is taken in order, so a gap that is not on sale yet closes the rest of it.
    const next = track.find((id) => !touched(id));
    return next && open(next) ? next : undefined;
  };

  for (const s of stages) for (const t of s.tracks) if (t.some(touched) && !t.every(touched)) add(firstOpen(t));

  const reached = stages.reduce((m, s, i) => (s.tracks.flat().some(touched) ? i : m), -1);
  const ordered = [
    ...stages.filter((s) => s.need !== 'optional'),
    ...stages.filter((s, i) => s.need === 'optional' && i >= reached),
  ];
  for (const s of ordered) {
    // One of the choices is already under way, so the others are no longer the next step.
    if (s.need === 'one' && s.tracks.some((t) => t.every(touched))) continue;
    for (const t of s.tracks) add(firstOpen(t));
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

export interface PathProgress {
  complete: boolean;
  /** Required stages done and in total. */
  done: number;
  total: number;
}

export function pathProgress(stages: PathStage[], done: ReadonlySet<string>): PathProgress {
  const required = stages.filter((s) => s.need !== 'optional');
  return { complete: pathComplete(stages, done), done: required.filter((s) => stageDone(s, done)).length, total: required.length };
}

export const STAGE_NEED_LABEL: Record<PathStage['need'], string> = {
  all: 'Required',
  one: 'Choose one',
  optional: 'Recommended',
};
