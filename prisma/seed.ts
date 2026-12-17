/**
 * Codevertex Website — Prisma Seed
 *
 * Data is split across:
 *   prisma/seed/courses.ts  — course catalog (with SVG cover images)
 *   prisma/seed/cohorts.ts  — scheduled cohorts
 *   prisma/seed/blog.ts     — starter blog posts
 *   prisma/seed/projects.ts — delivered projects, photos in prisma/seed/project-photos/
 *
 * Run:  pnpm prisma db seed
 * Env:  DATABASE_URL must be set
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { COURSE_MERGES, COURSES, DEPRECATED_COURSE_IDS } from './seed/courses';
import { mergeCourses } from './seed/course-merges';
import { COHORTS } from './seed/cohorts';
import { BLOG_POSTS } from './seed/blog';
import { PROJECTS } from './seed/projects';
import fs from 'node:fs';
import path from 'node:path';
import { seedDigitikaRbac, pushDigitikaRolesToAuthRegistry } from './seed/digitika-rbac';
import { DEFAULT_COURSE_CATEGORIES } from '../src/config/course-categories';
import { DEFAULT_CAREER_PATHS } from '../src/config/career-paths';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Seeding Codevertex website database...');

  // ── Digitika admin-panel RBAC (permissions + digitika_admin/digitika_staff roles) ──
  await seedDigitikaRbac(prisma);
  await pushDigitikaRolesToAuthRegistry();

  // ── Course categories ────────────────────────────────────────────────────
  // Create-only: once a category row exists, admins own it (/admin/courses, Categories tab).
  const createdCategories = await prisma.courseCategory.createMany({
    data: DEFAULT_COURSE_CATEGORIES.map((c, i) => ({ ...c, sortOrder: (i + 1) * 10 })),
    skipDuplicates: true,
  });
  console.log(`\n🗂️  Course categories: ${createdCategories.count} created`);

  // ── Courses ──────────────────────────────────────────────────────────────
  // The DB is the source of truth (edited from /admin/courses). A seed entry is written
  // in full only when the row is missing, or when the entry's seedVersion is higher than
  // the row's metadata._seedVersion (a deliberate one-time content revision). Otherwise
  // only missing metadata keys are backfilled. Admin edits are never reset by a deploy.
  console.log('\n🗑️  Removing deprecated course IDs...');
  const deleted = await prisma.course.deleteMany({
    where: { id: { in: DEPRECATED_COURSE_IDS } },
  });
  console.log(`  ✓ Removed ${deleted.count} deprecated course(s)`);

  console.log(`\n📚 Seeding ${COURSES.length} courses...`);
  const existingCourses = await prisma.course.findMany({
    where: { id: { in: COURSES.map((c) => c.id) } },
    select: { id: true, metadata: true },
  });
  const existingById = new Map(existingCourses.map((c) => [c.id, c.metadata as Record<string, unknown> | null]));

  for (const course of COURSES) {
    const { seedVersion = 0, metadata = {}, ...fields } = course;
    const data = {
      ...fields,
      featured: fields.featured ?? false,
      installmentsEnabled: fields.installmentsEnabled ?? fields.installmentPlans.length > 0,
      installmentPlans: fields.installmentPlans as unknown as Prisma.InputJsonValue,
      metadata: { ...metadata, _seedVersion: seedVersion } as Prisma.InputJsonValue,
    };

    if (!existingById.has(course.id)) {
      await prisma.course.create({ data });
      console.log(`  ✓ Created: ${course.name}`);
      continue;
    }

    const current = existingById.get(course.id) ?? {};
    const appliedVersion = typeof current._seedVersion === 'number' ? current._seedVersion : 0;
    if (appliedVersion < seedVersion) {
      // Deliberate one-time content revision for this course.
      await prisma.course.update({ where: { id: course.id }, data });
      console.log(`  ↺ Applied seed v${seedVersion}: ${course.name}`);
      continue;
    }

    // Admin-managed row: only backfill page-content keys it does not have yet (e.g. the
    // curriculum that used to live in static config). Never overwrites existing values.
    const missing = Object.fromEntries(Object.entries(metadata).filter(([k]) => !(k in current)));
    if (Object.keys(missing).length > 0) {
      await prisma.course.update({
        where: { id: course.id },
        data: { metadata: { ...current, ...missing } as Prisma.InputJsonValue },
      });
      console.log(`  + Backfilled ${Object.keys(missing).join(', ')}: ${course.name}`);
    } else {
      console.log(`  = Kept (admin-managed): ${course.name}`);
    }
  }

  // ── Merged courses ────────────────────────────────────────────────────────
  console.log('\n🔀 Merging overlapping courses...');
  await mergeCourses(prisma, COURSE_MERGES);

  // ── Career paths ─────────────────────────────────────────────────────────
  // Create-only: admins own a path once it exists (/admin/courses, Career paths tab). A new path
  // starts hidden while one of its required courses is not on sale yet.
  const onSale = new Set((await prisma.course.findMany({ where: { isActive: true }, select: { id: true } })).map((c) => c.id));
  const ready = (stages: (typeof DEFAULT_CAREER_PATHS)[number]['stages']) =>
    stages
      .filter((s) => s.need !== 'optional')
      .every((s) => {
        const open = s.tracks.map((t) => t.every((id) => onSale.has(id)));
        return s.need === 'one' ? open.some(Boolean) : open.every(Boolean);
      });
  const createdPaths = await prisma.careerPath.createMany({
    data: DEFAULT_CAREER_PATHS.map((p, i) => ({
      ...p,
      stages: p.stages as unknown as Prisma.InputJsonValue,
      isActive: ready(p.stages),
      sortOrder: (i + 1) * 10,
    })),
    skipDuplicates: true,
  });
  console.log(`\n🧭 Career paths: ${createdPaths.count} created`);

  // ── One-time: alumni strip on by default (Dec 2026) ───────────────────────
  // The admin form used to default "Show alumni companies strip" to off, so every course
  // saved from it stored showAlumni: false without anyone choosing that. Turn it on once
  // per course; the _alumniDefaultOn marker means a later admin "off" is never undone.
  const allCourses = await prisma.course.findMany({ select: { id: true, metadata: true } });
  let alumniFixed = 0;
  for (const c of allCourses) {
    const meta = (c.metadata ?? {}) as Record<string, unknown>;
    if ('_alumniDefaultOn' in meta) continue;
    const next = { ...meta, _alumniDefaultOn: 1, ...(meta.showAlumni === false ? { showAlumni: true } : {}) };
    await prisma.course.update({ where: { id: c.id }, data: { metadata: next as Prisma.InputJsonValue } });
    if (meta.showAlumni === false) alumniFixed++;
  }
  console.log(`\n🎓 Alumni strip default: turned on for ${alumniFixed} course(s)`);

  // ── Cohorts ───────────────────────────────────────────────────────────────
  // Create-only: once a cohort exists, admins own its dates, slots and status.
  console.log(`\n📅 Seeding ${COHORTS.length} cohorts...`);
  const existingCohorts = await prisma.cohort.findMany({
    where: { courseId: { in: [...new Set(COHORTS.map((c) => c.courseId))] } },
    select: { courseId: true, startDate: true },
  });
  const cohortKey = (courseId: string, startDate: Date) => `${courseId}|${startDate.toISOString().slice(0, 10)}`;
  const existingCohortKeys = new Set(existingCohorts.map((c) => cohortKey(c.courseId, c.startDate)));
  const newCohorts = COHORTS.filter((c) => !existingCohortKeys.has(cohortKey(c.courseId, c.startDate)));
  if (newCohorts.length > 0) {
    await prisma.cohort.createMany({ data: newCohorts });
  }
  console.log(`  ✓ Created ${newCohorts.length}, kept ${COHORTS.length - newCohorts.length} existing`);

  // ── Blog posts ────────────────────────────────────────────────────────────
  // Create-only: posts are edited from /admin/blog after the first seed.
  console.log(`\n📝 Seeding ${BLOG_POSTS.length} blog posts...`);
  const blog = await prisma.blogPost.createMany({ data: BLOG_POSTS, skipDuplicates: true });
  console.log(`  ✓ Created ${blog.count}, kept ${BLOG_POSTS.length - blog.count} existing`);

  // ── Projects ──────────────────────────────────────────────────────────────
  // Create-only, like blog posts. Photos are attached only while a project has none, so
  // photos removed or reordered in /admin/projects are never put back by a deploy.
  console.log(`\n🏗️  Seeding ${PROJECTS.length} projects...`);
  const photoDir = path.join(__dirname, 'seed', 'project-photos');
  for (const { photos, ...project } of PROJECTS) {
    const event = await prisma.projectEvent.upsert({
      where: { slug: project.slug },
      create: project,
      update: {},
      select: { id: true, _count: { select: { photos: true } } },
    });
    if (event._count.photos > 0) continue;
    let added = 0;
    for (const [i, photo] of photos.entries()) {
      const file = path.join(photoDir, project.slug, photo.file);
      if (!fs.existsSync(file)) {
        console.warn(`  ! Missing photo ${project.slug}/${photo.file}`);
        continue;
      }
      await prisma.projectPhoto.create({
        data: { eventId: event.id, caption: photo.caption, mimeType: 'image/webp', data: fs.readFileSync(file), sortOrder: i },
      });
      added++;
    }
    console.log(`  ✓ ${project.title}: ${added} photo(s)`);
  }

  console.log('\n✅ Seed complete.');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
