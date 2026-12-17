// Merging one course into another and deleting the old row (see COURSE_MERGES in courses.ts).
//
// Enrollments and cohorts name their course by id with no foreign key, so they are moved first:
// what a learner agreed to pay, has paid and still owes stays as it is. Discount rules and career
// paths follow too. Lessons, badges and certificates would be deleted with the old course, so a
// course that holds any learner work is kept and reported instead. Running it again does nothing.

import type { Prisma, PrismaClient } from '@prisma/client';

interface Stage {
  tracks: string[][];
}

/** Career path stages with the old ids replaced, and a track listed only once per stage. */
export function mergeStages<T extends Stage>(stages: T[], merges: Record<string, string>): T[] {
  return stages.map((stage) => {
    const seen = new Set<string>();
    const tracks = stage.tracks
      .map((track) => [...new Set(track.map((id) => merges[id] ?? id))])
      .filter((track) => {
        const key = track.join('|');
        return seen.has(key) ? false : (seen.add(key), true);
      });
    return { ...stage, tracks };
  });
}

export async function mergeCourses(prisma: PrismaClient, merges: Record<string, string>) {
  for (const [from, to] of Object.entries(merges)) {
    const [old, target] = await Promise.all([
      prisma.course.findUnique({ where: { id: from }, select: { name: true } }),
      prisma.course.findUnique({ where: { id: to }, select: { name: true, categoryId: true } }),
    ]);
    if (!old) continue;
    if (!target) {
      console.warn(`  ! ${from}: kept, because ${to} does not exist`);
      continue;
    }
    const work = await Promise.all([
      prisma.lessonProgress.count({ where: { lesson: { module: { courseId: from } } } }),
      prisma.certificate.count({ where: { courseId: from } }),
      prisma.badgeAward.count({ where: { courseId: from } }),
      prisma.learnerAssessment.count({ where: { courseId: from } }),
      prisma.courseThread.count({ where: { courseId: from } }),
    ]);
    if (work.some((n) => n > 0)) {
      console.warn(`  ! ${from}: kept, because it holds learner work (progress, certificates, badges, marks, questions: ${work.join(', ')})`);
      continue;
    }
    const [enrollments, , cohorts] = await prisma.$transaction([
      prisma.enrollment.updateMany({ where: { courseId: from }, data: { courseId: to, courseName: target.name, category: target.categoryId } }),
      prisma.cohort.updateMany({ where: { courseId: from, name: old.name }, data: { name: target.name } }),
      prisma.cohort.updateMany({ where: { courseId: from }, data: { courseId: to } }),
      prisma.discountRule.updateMany({ where: { courseId: from }, data: { courseId: to } }),
      prisma.levelUnlock.deleteMany({ where: { courseId: from } }),
      prisma.course.delete({ where: { id: from } }),
    ]);
    console.log(`  ✓ ${from} merged into ${to}: ${enrollments.count} enrollment(s), ${cohorts.count} cohort(s) moved`);
  }

  for (const path of await prisma.careerPath.findMany({ select: { id: true, stages: true } })) {
    const before = path.stages as unknown as Stage[];
    if (!before.some((s) => s.tracks.flat().some((id) => id in merges))) continue;
    await prisma.careerPath.update({ where: { id: path.id }, data: { stages: mergeStages(before, merges) as unknown as Prisma.InputJsonValue } });
    console.log(`  ✓ Career path ${path.id}: merged courses replaced`);
  }
}
