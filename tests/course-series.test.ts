import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundleQuote, groupSeries, previousLevel, seriesOf, summarizeSeries } from '../src/lib/course-series';
import { stripManagerOnlyFields } from '../src/lib/course-schema';
import { missingPermissions } from '../src/lib/auth/escalation';
import { narrowCourseFilter } from '../src/lib/auth/course-scope';
import type { DigitikaSession } from '../src/lib/auth/rbac';

const scratch = [
  { id: 'kids-scratch', name: 'Scratch Explorer', price: 6000, metadata: {} },
  { id: 'kids-scratch-l2', name: 'Scratch Creator', price: 8000, metadata: {} },
  { id: 'kids-scratch-l3', name: 'Scratch Game Designer', price: 8000, metadata: {} },
];

test('the existing Scratch and ICDL levels group without any metadata', () => {
  assert.deepEqual(seriesOf(scratch[1]), { key: 'scratch', name: 'Scratch Programming', level: 2 });
  assert.equal(seriesOf({ id: 'icdl-l4', metadata: {} })?.level, 4);
  assert.equal(seriesOf({ id: 'web-dev', metadata: {} }), null);
});

test('metadata overrides the default, and null takes a course out of its series', () => {
  assert.equal(seriesOf({ id: 'kids-scratch', metadata: { series: null } }), null);
  const custom = { id: 'x', metadata: { series: { key: 'ai', name: 'AI Lab', level: 2 } } };
  assert.deepEqual(seriesOf(custom), { key: 'ai', name: 'AI Lab', level: 2 });
});

test('levels come back in order whatever order the courses arrive in', () => {
  const [series] = groupSeries([scratch[2], scratch[0], scratch[1]]);
  assert.deepEqual(series.levels.map((l) => l.id), ['kids-scratch', 'kids-scratch-l2', 'kids-scratch-l3']);
  assert.equal(previousLevel('kids-scratch-l3', scratch)?.id, 'kids-scratch-l2');
  assert.equal(previousLevel('kids-scratch', scratch), null);
});

test('a series needs at least two live levels to show', () => {
  assert.deepEqual(groupSeries([scratch[0]]), []);
});

test('the bundle is the sum of the levels less the series discount, and shares add up', () => {
  const q = bundleQuote(scratch, 10);
  assert.equal(q.subtotal, 22000);
  assert.equal(q.discount, 2200);
  assert.equal(q.total, 19800);
  assert.equal(q.shares.reduce((s, x) => s + x.amount, 0), q.total);
  assert.equal(bundleQuote(scratch, 0).total, 22000);
});

test('the bundle discount is read from level 1', () => {
  const withDiscount = scratch.map((c, i) =>
    i === 0 ? { ...c, metadata: { series: { key: 'scratch', name: 'Scratch Programming', level: 1, bundleDiscountPct: 15 } } } : c
  );
  const summary = summarizeSeries('kids-scratch', withDiscount)!;
  assert.equal(summary.bundleDiscountPct, 15);
  assert.equal(summary.bundleTotal, 18700);
  assert.equal(summary.index, 0);
});

test('an instructor save drops price, publishing and the series link', () => {
  const out = stripManagerOnlyFields({
    name: 'Scratch Creator',
    price: 1,
    isActive: true,
    featured: true,
    installmentPlans: [],
    categoryId: 'kids',
    metadata: { schedule: 'Saturdays', series: { key: 'scratch', name: 'S', level: 1, bundleDiscountPct: 90 } },
  });
  assert.deepEqual(out, { name: 'Scratch Creator', metadata: { schedule: 'Saturdays' } });
});

const session = (permissions: string[], isBypass = false): DigitikaSession => ({
  userId: 'u', email: 'a@b.c', fullName: null, accessToken: '', isBypass, digitikaRoleCode: null, permissions,
});

test('an admin can only grant permissions they hold', () => {
  const admin = session(['digitika.courses.manage', 'digitika.users.manage']);
  assert.deepEqual(missingPermissions(admin, ['digitika.courses.manage']), []);
  assert.deepEqual(missingPermissions(admin, ['digitika.roles.manage', 'digitika.courses.manage']), ['digitika.roles.manage']);
  assert.deepEqual(missingPermissions(session([], true), ['digitika.roles.manage']), []);
});

test('a course filter never widens an instructor scope', () => {
  assert.deepEqual(narrowCourseFilter(null, undefined), {});
  assert.deepEqual(narrowCourseFilter(null, 'web'), { courseId: 'web' });
  assert.deepEqual(narrowCourseFilter(['a', 'b'], undefined), { courseId: { in: ['a', 'b'] } });
  assert.deepEqual(narrowCourseFilter(['a'], 'a'), { courseId: 'a' });
  assert.deepEqual(narrowCourseFilter(['a'], 'other'), { courseId: { in: [] } });
});
