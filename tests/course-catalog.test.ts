// Course catalog: seed data integrity and the shared admin validation schema.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../prisma/seed/courses';
import { COHORTS } from '../prisma/seed/cohorts';
import { courseCreateSchema, coursePatchSchema, courseMetadataSchema, mergeCourseMetadata } from '../src/lib/course-schema';
import { planKey, findInstallmentPlan, courseCover } from '../src/config/courses';
import { DEFAULT_COURSE_CATEGORIES, placeholderCategory } from '../src/config/course-categories';
import { durationLabel, durationProblem, enrollmentMode, showsAlumni } from '../src/lib/course-mode';

test('course ids and slugs are unique', () => {
  const ids = COURSES.map((c) => c.id);
  const slugs = COURSES.map((c) => c.slug);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(slugs).size, slugs.length);
});

test('every installment plan adds up to the course price', () => {
  for (const c of COURSES) {
    assert.ok(c.installmentPlans.length > 0, `${c.id} has no plans`);
    for (const p of c.installmentPlans) {
      const sum = p.payments.reduce((s, x) => s + x.amount, 0);
      assert.equal(sum, c.price, `${c.id} / ${p.label}`);
      assert.equal(p.totalAmount, c.price, `${c.id} / ${p.label} totalAmount`);
    }
  }
});

test('seeded courses pass the same validation the admin editor uses', () => {
  for (const c of COURSES) {
    const { seedVersion: _v, metadata, ...fields } = c;
    const parsed = courseCreateSchema.safeParse({ ...fields, metadata: metadata ?? {} });
    assert.ok(parsed.success, `${c.id}: ${JSON.stringify(parsed.error?.issues?.[0])}`);
  }
});

test('every seeded category has display config', () => {
  const known = new Set(DEFAULT_COURSE_CATEGORIES.map((c) => c.id));
  for (const c of COURSES) assert.ok(known.has(c.categoryId), `${c.id} -> ${c.categoryId}`);
});

test('default categories have unique ids, valid colours and a fallback cover', () => {
  const ids = DEFAULT_COURSE_CATEGORIES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of DEFAULT_COURSE_CATEGORIES) {
    assert.match(c.color, /^#[0-9a-fA-F]{6}$/, c.id);
    assert.ok(c.coverImage?.startsWith('/images/courses/'), `${c.id} has no fallback cover`);
  }
});

test('continuous courses need no duration, cohort courses do', () => {
  assert.equal(enrollmentMode({}), 'cohort');
  assert.equal(enrollmentMode({ enrollmentMode: 'continuous' }), 'continuous');
  assert.ok(durationProblem('', {}));
  assert.ok(durationProblem('   ', { enrollmentMode: 'cohort' }));
  assert.equal(durationProblem('', { enrollmentMode: 'continuous' }), null);
  assert.equal(durationProblem('8 weeks', {}), null);
  assert.equal(durationLabel({ duration: '', metadata: { enrollmentMode: 'continuous' } }), 'Start anytime');
  assert.equal(durationLabel({ duration: '6 weeks', metadata: { enrollmentMode: 'continuous' } }), '6 weeks');
  // The admin schema accepts a continuous course without a duration...
  assert.ok(courseCreateSchema.safeParse({
    id: 'open-lab', categoryId: 'icdl', name: 'Open Lab', slug: 'open-lab', mode: 'In-person', price: 0,
    description: 'Drop-in lab', metadata: { enrollmentMode: 'continuous' },
  }).success);
  // ...and rejects an unknown mode.
  assert.equal(courseMetadataSchema.safeParse({ enrollmentMode: 'weekly' }).success, false);
});

test('the alumni strip is on unless turned off', () => {
  assert.equal(showsAlumni({}), true);
  assert.equal(showsAlumni(null), true);
  assert.equal(showsAlumni({ showAlumni: true }), true);
  assert.equal(showsAlumni({ showAlumni: false }), false);
});

test('course cover falls back to the built-in cover, then the category cover', () => {
  assert.equal(courseCover({ id: 'x', coverImage: '/a.jpg' }, { coverImage: '/c.jpg' }), '/a.jpg');
  assert.equal(courseCover({ id: 'icdl-l1', coverImage: null }, { coverImage: '/c.jpg' }), '/images/courses/icdl-l1.webp');
  assert.equal(courseCover({ id: 'new-course', coverImage: '' }, { coverImage: '/c.jpg' }), '/c.jpg');
  assert.equal(courseCover({ id: 'new-course', coverImage: null }, null), null);
});

test('kids & teens lineup matches the agreed ages and prices', () => {
  const byId = new Map(COURSES.map((c) => [c.id, c]));
  const expected: Record<string, { price: number; age: string }> = {
    'kids-scratch': { price: 8000, age: '6-10' },
    'kids-games': { price: 15000, age: '10-16' },
    'kids-robotics-ai': { price: 15000, age: '10-16' },
  };
  for (const [id, exp] of Object.entries(expected)) {
    const c = byId.get(id);
    assert.ok(c, `${id} missing`);
    assert.equal(c.categoryId, 'kids');
    assert.equal(c.price, exp.price);
    assert.equal((c.metadata as { ageRange?: string }).ageRange, exp.age);
    assert.equal((c.metadata as { curriculum?: unknown[] }).curriculum?.length, 8);
    assert.ok((c.seedVersion ?? 0) >= 1, `${id} needs a seedVersion to replace existing content`);
  }
});

test('every seeded cohort points at a seeded course', () => {
  const ids = new Set(COURSES.map((c) => c.id));
  for (const c of COHORTS) assert.ok(ids.has(c.courseId), c.courseId);
});

test('admin metadata cannot set system keys, and merges keep them', () => {
  assert.equal(courseMetadataSchema.safeParse({ _seedVersion: 0 }).success, false);
  assert.equal(coursePatchSchema.safeParse({ slug: 'Bad Slug' }).success, false);
  assert.equal(coursePatchSchema.safeParse({ coverImage: 'javascript:alert(1)' }).success, false);
  const merged = mergeCourseMetadata({ _seedVersion: 1, schedule: 'old', ageRange: '6-10' }, { schedule: 'new' });
  assert.deepEqual(merged, { _seedVersion: 1, schedule: 'new', ageRange: '6-10' });
});

test('plan keys and category fallback', () => {
  assert.equal(planKey('2 Installments'), '2-installments');
  const plans = COURSES.find((c) => c.id === 'kids-games')!.installmentPlans;
  assert.equal(findInstallmentPlan(plans, '2-installments')?.payments.length, 2);
  assert.equal(findInstallmentPlan('not-an-array', 'upfront'), undefined);
  assert.equal(placeholderCategory('unknown-cat').name, 'Unknown cat');
});

test('no course promises robotics or hardware kits (none on offer yet)', () => {
  for (const c of COURSES) {
    const { seedVersion: _v, ...content } = c;
    assert.doesNotMatch(JSON.stringify(content), /\bkits?\b/i, `${c.id} mentions kits`);
  }
});
