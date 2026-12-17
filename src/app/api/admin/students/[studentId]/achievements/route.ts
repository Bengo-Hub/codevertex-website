import { NextRequest, NextResponse } from 'next/server';
import { z, ZodError } from 'zod';
import { prisma } from '@/lib/db';
import { hasPermission, requirePermission } from '@/lib/auth/rbac';
import { canAccessCourse, courseIdFilter } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { awardBadge, checkCourseCompletion, revokeBadge } from '@/lib/badges';
import { issueCertificate, lessonCompletion } from '@/lib/certificates';
import { EXTRA_MODULE_PREFIX } from '@/lib/learner-rules';
import { lessonMetadata } from '@/lib/lesson-metadata';
import { afterCourseCertified } from '@/lib/path-progress';
import { BADGE_KINDS, courseBadges, findBadgeDef } from '@/lib/badge-rules';
import { externalCertificateUrlSchema, externalProviderOf } from '@/lib/external-provider';

// GET  /api/admin/students/[studentId]/achievements  badges, assessments and certificates
// POST /api/admin/students/[studentId]/achievements  one action (see actionSchema)
//
// The instructor's side of the record: offline tests and project marks, badges (from the
// course's definitions or a one-off recognition), completing a learner's lessons for work done
// in class, and issuing the certificate. Badge and assessment actions need classroom.manage;
// issuing a certificate needs certificates.manage.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

const actionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('record-assessment'),
    courseId: z.string().min(1),
    title: z.string().trim().min(2).max(200),
    kind: z.enum(['test', 'practical', 'project']).default('test'),
    score: z.number().int().min(0),
    maxScore: z.number().int().min(1),
    assessedOn: day,
    remarks: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('award-badge'),
    courseId: z.string().min(1),
    badgeKey: z.string().trim().min(2).max(60),
    // A recognition not defined on the course: name it here.
    custom: z
      .object({
        name: z.string().trim().min(2).max(80),
        kind: z.enum(BADGE_KINDS).default('recognition'),
        emoji: z.string().trim().max(16).optional(),
        description: z.string().trim().max(400).default(''),
        criteria: z.string().trim().max(400).default(''),
      })
      .optional(),
    narrative: z.string().trim().max(1000).optional(),
    evidenceUrl: z.string().trim().url().max(500).optional(),
    issuedOn: day.optional(),
    notify: z.boolean().optional(),
  }),
  z.object({ action: z.literal('revoke-badge'), awardId: z.string().min(1), reason: z.string().trim().min(3).max(300) }),
  z.object({
    action: z.literal('complete-lessons'),
    courseId: z.string().min(1),
    // Completion on these lessons only; all of the course when absent.
    lessonIds: z.array(z.string()).max(500).optional(),
    completedOn: day.optional(),
    // Messages for the level badge and certificate this may trigger.
    notify: z.boolean().default(true),
  }),
  z.object({ action: z.literal('issue-certificate'), courseId: z.string().min(1), allowIncomplete: z.boolean().default(false) }),
  z.object({ action: z.literal('unlock-level'), courseId: z.string().min(1) }),
  // A course certified on a provider's LMS (ICDL, Cisco): the certificate the learner earned there.
  z.object({
    action: z.literal('record-external-certificate'),
    courseId: z.string().min(1),
    url: externalCertificateUrlSchema,
    credentialId: z.string().trim().max(120).optional(),
    issuedOn: day.optional(),
    notify: z.boolean().default(true),
  }),
]);

async function paidEnrollment(studentId: string, courseId: string) {
  const e = await prisma.enrollment.findFirst({
    where: { studentUserId: studentId, courseId, paymentStatus: { in: ['succeeded', 'paid'] } },
    select: { id: true },
  });
  return Boolean(e);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  const guard = await requirePermission(req, digitikaPerm('classroom', 'view'));
  if ('response' in guard) return guard.response;
  const { studentId } = await params;
  const sid = studentId.trim().toUpperCase();

  const scoped = await courseIdFilter(guard.session);
  const [badges, assessments, certificates] = await Promise.all([
    prisma.badgeAward.findMany({ where: { studentUserId: sid, ...scoped }, orderBy: { issuedAt: 'desc' } }),
    prisma.learnerAssessment.findMany({ where: { studentUserId: sid, ...scoped }, orderBy: { assessedOn: 'desc' } }),
    prisma.certificate.findMany({ where: { studentUserId: sid, ...scoped }, orderBy: { issuedAt: 'desc' } }),
  ]);
  return NextResponse.json({ badges, assessments, certificates });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  const guard = await requirePermission(req, digitikaPerm('classroom', 'manage'));
  if ('response' in guard) return guard.response;
  const { session } = guard;
  const { studentId } = await params;
  const sid = studentId.trim().toUpperCase();

  let body;
  try {
    body = actionSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof ZodError) return NextResponse.json({ error: 'Invalid request', issues: err.issues.slice(0, 10) }, { status: 400 });
    return NextResponse.json({ error: 'Body is not valid JSON' }, { status: 400 });
  }

  const student = await prisma.studentUser.findUnique({ where: { id: sid } });
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  const by = session.email || session.userId;

  if (body.action === 'revoke-badge') {
    const award = await prisma.badgeAward.findFirst({ where: { id: body.awardId, studentUserId: sid } });
    if (!award || !(await canAccessCourse(session, award.courseId))) {
      return NextResponse.json({ error: 'Badge not found' }, { status: 404 });
    }
    return NextResponse.json(await revokeBadge(award.id, body.reason));
  }

  const course = await prisma.course.findUnique({ where: { id: body.courseId }, select: { id: true, name: true, metadata: true } });
  if (!course) return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  if (!(await canAccessCourse(session, course.id))) {
    return NextResponse.json({ error: 'Forbidden', reason: 'You are not assigned to this course' }, { status: 403 });
  }
  if (!(await paidEnrollment(sid, course.id))) {
    return NextResponse.json({ error: 'Student has no paid enrollment in this course' }, { status: 400 });
  }

  switch (body.action) {
    case 'record-assessment': {
      if (body.score > body.maxScore) return NextResponse.json({ error: 'Score is above the maximum' }, { status: 400 });
      const row = await prisma.learnerAssessment.create({
        data: {
          studentUserId: sid,
          courseId: course.id,
          title: body.title,
          kind: body.kind,
          score: body.score,
          maxScore: body.maxScore,
          assessedOn: new Date(`${body.assessedOn}T00:00:00Z`),
          remarks: body.remarks ?? null,
          recordedBy: by,
        },
      });
      return NextResponse.json(row, { status: 201 });
    }

    case 'award-badge': {
      const def = body.custom
        ? { key: body.badgeKey, ...body.custom }
        : findBadgeDef(courseBadges(course.metadata), body.badgeKey);
      if (!def) return NextResponse.json({ error: `The course defines no badge "${body.badgeKey}"` }, { status: 400 });
      const result = await awardBadge(student, course, def, {
        awardedBy: by,
        notify: body.notify,
        issuedAt: body.issuedOn ? new Date(`${body.issuedOn}T12:00:00Z`) : undefined,
        evidence: { ...(body.narrative ? { narrative: body.narrative } : {}), ...(body.evidenceUrl ? { url: body.evidenceUrl } : {}) },
      });
      return NextResponse.json(result.award, { status: result.created ? 201 : 200 });
    }

    case 'complete-lessons': {
      const found = await prisma.lesson.findMany({
        where: body.lessonIds
          ? { module: { courseId: course.id }, id: { in: body.lessonIds } }
          : { module: { courseId: course.id, NOT: { title: { startsWith: EXTRA_MODULE_PREFIX } } } },
        select: { id: true, metadata: true },
      });
      // Completing a whole course never passes a project that needs a mark: the certificate says an
      // instructor marked it. Naming the lesson still completes it (work marked on paper).
      const lessons = body.lessonIds ? found : found.filter((l) => !lessonMetadata(l.metadata).lab?.reviewed);
      const at = body.completedOn ? new Date(`${body.completedOn}T12:00:00Z`) : new Date();
      // Lessons already done keep their original date.
      const done = await prisma.lessonProgress.findMany({
        where: { studentUserId: sid, lessonId: { in: lessons.map((l) => l.id) }, completedAt: { not: null } },
        select: { lessonId: true },
      });
      const doneIds = new Set(done.map((d) => d.lessonId));
      const todo = lessons.filter((l) => !doneIds.has(l.id));
      await prisma.$transaction(
        todo.map((l) =>
          prisma.lessonProgress.upsert({
            where: { lessonId_studentUserId: { lessonId: l.id, studentUserId: sid } },
            create: { lessonId: l.id, studentUserId: sid, completedAt: at },
            update: { completedAt: at },
          })
        )
      );
      // Session badges for the quizzes this covered, silently, then the level check.
      const cfg = courseBadges(course.metadata);
      const todoIds = new Set(todo.map((l) => l.id));
      for (const def of cfg.definitions) {
        if (def.lessonId && (todoIds.has(def.lessonId) || doneIds.has(def.lessonId))) {
          await awardBadge(student, course, def, { awardedBy: by, notify: false, issuedAt: at, evidence: { narrative: `Completed ${def.name} in class.` } });
        }
      }
      const completion = await checkCourseCompletion(student, course, { notify: body.notify });
      return NextResponse.json({ marked: todo.length, alreadyDone: doneIds.size, projectsToMark: found.length - lessons.length, ...completion });
    }

    case 'issue-certificate': {
      if (!hasPermission(session, digitikaPerm('certificates', 'manage'))) {
        return NextResponse.json({ error: 'Forbidden', permission: digitikaPerm('certificates', 'manage') }, { status: 403 });
      }
      const provider = externalProviderOf(course.metadata);
      if (provider) {
        return NextResponse.json(
          { error: `${course.name} is certified by ${provider.name}. Record the certificate link from ${provider.name} instead.` },
          { status: 400 }
        );
      }
      const { complete, done, total } = await lessonCompletion(sid, course.id);
      if (!complete && !body.allowIncomplete) {
        return NextResponse.json({ error: 'Course not yet complete', completedLessons: done, totalLessons: total }, { status: 400 });
      }
      const { certificate, created } = await issueCertificate(student, course);
      await afterCourseCertified(student, course.id);
      return NextResponse.json(certificate, { status: created ? 201 : 200 });
    }

    case 'record-external-certificate': {
      if (!hasPermission(session, digitikaPerm('certificates', 'manage'))) {
        return NextResponse.json({ error: 'Forbidden', permission: digitikaPerm('certificates', 'manage') }, { status: 403 });
      }
      const provider = externalProviderOf(course.metadata);
      if (!provider) {
        return NextResponse.json(
          { error: `${course.name} is certified by Digitika. Set its external provider on the course first.` },
          { status: 400 }
        );
      }
      // Recording it again with a new link updates the certificate and resends the notice. A
      // first record also opens the next level of a series, like any certificate.
      const { certificate, created } = await issueCertificate(student, course, {
        notify: body.notify,
        external: { url: body.url, provider: provider.name, credentialId: body.credentialId },
        issuedAt: body.issuedOn ? new Date(`${body.issuedOn}T12:00:00Z`) : undefined,
      });
      await afterCourseCertified(student, course.id, { notify: body.notify });
      return NextResponse.json(certificate, { status: created ? 201 : 200 });
    }

    case 'unlock-level': {
      // Opens a series level ahead of the previous level's certificate. An admin decision
      // (enrollments.manage), not an instructor one.
      if (!hasPermission(session, digitikaPerm('enrollments', 'manage'))) {
        return NextResponse.json({ error: 'Forbidden', permission: digitikaPerm('enrollments', 'manage') }, { status: 403 });
      }
      const row = await prisma.levelUnlock.upsert({
        where: { studentUserId_courseId: { studentUserId: sid, courseId: course.id } },
        create: { studentUserId: sid, courseId: course.id, unlockedBy: by },
        update: {},
      });
      return NextResponse.json(row, { status: 201 });
    }
  }
}
