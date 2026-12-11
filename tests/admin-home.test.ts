import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_NAV_ITEMS, adminHomeFor, requiredPermissionForPath } from '../src/lib/auth/admin-nav';

// The live Digitika Instructor permission set (Dec 2026): no dashboard.view.
const INSTRUCTOR = [
  'digitika.courses.view', 'digitika.content.view', 'digitika.content.manage',
  'digitika.classroom.view', 'digitika.classroom.manage', 'digitika.certificates.view',
  'digitika.cohorts.view', 'digitika.enrollments.view', 'digitika.students.view',
];

test('the role-based dashboard at /admin is open to every staff member', () => {
  // It used to need dashboard.view, so instructors were sent to Access Denied after sign-in.
  assert.equal(requiredPermissionForPath('/admin'), null);
  assert.equal(adminHomeFor({ id: 'olek', tenant_slug: 'codevertex', permissions: INSTRUCTOR }), '/admin');
});

test('other admin pages keep their own permission', () => {
  assert.equal(requiredPermissionForPath('/admin/installments'), 'digitika.installments.view');
  assert.equal(requiredPermissionForPath('/admin/classroom'), 'digitika.classroom.view');
  assert.equal(ADMIN_NAV_ITEMS.find((i) => i.href === '/admin')?.open, true);
});

test('platform admins start on the dashboard', () => {
  assert.equal(adminHomeFor({ id: 'p', is_platform_owner: true }), '/admin');
});

test('someone with no admin permission has no admin home', () => {
  assert.equal(adminHomeFor({ id: 's', permissions: [] }), null);
  assert.equal(adminHomeFor(null), null);
});
