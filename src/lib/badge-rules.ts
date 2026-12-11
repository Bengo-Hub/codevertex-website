// Badge definitions and the rules for when one is earned. Pure (no database), so tests cover
// them directly; src/lib/badges.ts does the storing and notifying.
//
// A course carries its badges in Course.metadata.badges, written by the content import or the
// course editor:
//   definitions: one badge per session or project, optionally tied to the quiz lesson that earns it
//   levelBadge:  awarded once every lesson of the course is complete
//   notifyKinds: which kinds message the learner and guardian (default level, project, recognition)
//   autoCertificate: issue the course certificate on completion (default true)

import { z } from 'zod';

export const BADGE_KINDS = ['session', 'level', 'project', 'recognition'] as const;
export type BadgeKind = (typeof BADGE_KINDS)[number];

/** Milestones message the family; a badge per session would be noise. */
export const DEFAULT_NOTIFY_KINDS: BadgeKind[] = ['level', 'project', 'recognition'];

const key = z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Use lowercase letters, numbers, - or _');

export const badgeDefSchema = z
  .object({
    key,
    name: z.string().trim().min(2).max(80),
    kind: z.enum(BADGE_KINDS).default('session'),
    emoji: z.string().trim().max(16).optional(),
    imageUrl: z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/).optional(),
    description: z.string().trim().max(400).default(''),
    criteria: z.string().trim().max(400).default(''),
    /** Passing this quiz lesson earns the badge. */
    lessonId: z.string().trim().max(60).optional(),
  })
  .strict();

export const courseBadgesSchema = z
  .object({
    definitions: z.array(badgeDefSchema).max(60).default([]),
    levelBadge: badgeDefSchema.nullable().optional(),
    notifyKinds: z.array(z.enum(BADGE_KINDS)).max(4).optional(),
    autoCertificate: z.boolean().optional(),
  })
  .strict();

export type BadgeDef = z.infer<typeof badgeDefSchema>;
export type CourseBadges = z.infer<typeof courseBadgesSchema>;

/** The course's badge config, or an empty one when the metadata has none or is malformed. */
export function courseBadges(metadata: unknown): CourseBadges {
  const raw = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>).badges : undefined;
  const parsed = courseBadgesSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { definitions: [] };
}

/** Every badge the course defines, the level badge included, by key. */
export function allBadgeDefs(cfg: CourseBadges): BadgeDef[] {
  const defs = [...cfg.definitions];
  if (cfg.levelBadge) defs.push({ ...cfg.levelBadge, kind: 'level' });
  return defs;
}

export function findBadgeDef(cfg: CourseBadges, badgeKey: string): BadgeDef | undefined {
  return allBadgeDefs(cfg).find((d) => d.key === badgeKey);
}

/** The badge a passed quiz lesson earns, if any. */
export function badgeForQuizLesson(cfg: CourseBadges, lessonId: string): BadgeDef | undefined {
  return cfg.definitions.find((d) => d.lessonId === lessonId);
}

export function shouldNotify(cfg: CourseBadges, kind: string): boolean {
  return (cfg.notifyKinds ?? DEFAULT_NOTIFY_KINDS).includes(kind as BadgeKind);
}
