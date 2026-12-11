import { cache } from 'react';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';

// Category rows change only through the admin, which drops these keys on every write.
const CATEGORY_TTL = { ttlMs: 5 * 60_000 };
import {
  DEFAULT_COURSE_CATEGORIES,
  placeholderCategory,
  type CourseCategory,
} from '@/config/course-categories';

export type { CourseCategory } from '@/config/course-categories';

/**
 * Active categories in display order, read once per request. If the database cannot be
 * read (build time, an outage) the seeded defaults are returned, so the catalog, hero and
 * home teaser still render instead of failing the page.
 */
export const getCourseCategories = cache(async (): Promise<CourseCategory[]> => {
  try {
    const rows = await cached(
      'courses:categories:active',
      () =>
        prisma.courseCategory.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: { id: true, name: true, tagline: true, description: true, color: true, coverImage: true },
        }),
      CATEGORY_TTL,
    );
    return rows.length > 0 ? rows : DEFAULT_COURSE_CATEGORIES;
  } catch (err) {
    console.warn('[course-categories] DB read failed, using defaults:', err instanceof Error ? err.message : err);
    return DEFAULT_COURSE_CATEGORIES;
  }
});

/**
 * Ids of categories an admin hid. The catalog leaves their courses out; the course pages
 * themselves stay reachable for existing links and enrolled learners.
 */
export const hiddenCategoryIds = cache(async (): Promise<Set<string>> => {
  try {
    const rows = await cached(
      'courses:categories:hidden',
      () => prisma.courseCategory.findMany({ where: { isActive: false }, select: { id: true } }),
      CATEGORY_TTL,
    );
    return new Set(rows.map((r) => r.id));
  } catch {
    return new Set();
  }
});

/**
 * Display data for one category id. Hidden categories still resolve (a course page must
 * keep rendering), and an id with no row gets a neutral placeholder rather than a 404.
 */
export async function getCourseCategory(id: string): Promise<CourseCategory> {
  const active = (await getCourseCategories()).find((c) => c.id === id);
  if (active) return active;
  try {
    const row = await prisma.courseCategory.findUnique({
      where: { id },
      select: { id: true, name: true, tagline: true, description: true, color: true, coverImage: true },
    });
    if (row) return row;
  } catch {
    /* fall through to the defaults */
  }
  return DEFAULT_COURSE_CATEGORIES.find((c) => c.id === id) ?? placeholderCategory(id);
}

/** Resolves a category id against an already-loaded list (no extra query). */
export function categoryFrom(list: CourseCategory[], id: string): CourseCategory {
  return list.find((c) => c.id === id) ?? placeholderCategory(id);
}

// ── Admin validation ────────────────────────────────────────────────────────

const slug = z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens');
const image = z.string().trim().max(500).regex(/^(\/[^\s]*|https:\/\/[^\s]+)$/, 'Use a /path or https:// URL');

export const categoryFieldsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(120),
  description: z.string().trim().max(1000),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #9100B0'),
  coverImage: image.nullish(),
  sortOrder: z.number().int().min(0).max(100000),
  isActive: z.boolean(),
});

export const categoryCreateSchema = categoryFieldsSchema
  .partial()
  .required({ name: true })
  .extend({ id: slug });

export const categoryPatchSchema = categoryFieldsSchema.partial();
