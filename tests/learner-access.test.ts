import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayWrite, viewerOf, type LearnerRecord } from '../src/lib/learner-identity';

const student: LearnerRecord = {
  id: 'DGT-AAAA1111', email: 'amina@example.com', ssoUserId: null, guardianEmail: 'mama@example.com', guardianSsoUserId: null,
};

test('a Student ID on its own opens nothing', () => {
  assert.equal(viewerOf(student, {}), null);
  // An email with no signed-in account is not proof of anything.
  assert.equal(viewerOf(student, { email: 'amina@example.com' }), null);
});

test('the learner is matched by email until an account is linked, then only by the account', () => {
  assert.equal(viewerOf(student, { userId: 'u1', email: ' Amina@Example.com ' }), 'learner');
  const linked = { ...student, ssoUserId: 'u1' };
  assert.equal(viewerOf(linked, { userId: 'u1', email: 'new@example.com' }), 'learner');
  assert.equal(viewerOf(linked, { userId: 'u2', email: 'amina@example.com' }), null);
});

test('a guardian gets in by account, email or an open session for this child only', () => {
  assert.equal(viewerOf(student, { userId: 'g1', email: 'mama@example.com' }), 'guardian');
  assert.equal(viewerOf({ ...student, guardianSsoUserId: 'g1' }, { userId: 'g2', email: 'mama@example.com' }), null);
  assert.equal(viewerOf(student, { cookieStudentId: 'DGT-AAAA1111' }), 'guardian');
  assert.equal(viewerOf(student, { cookieStudentId: 'DGT-BBBB2222' }), null);
});

test('another learner is refused, and staff only read', () => {
  assert.equal(viewerOf(student, { userId: 'u9', email: 'brian@example.com' }), null);
  const staff = viewerOf(student, { userId: 's1', email: 'staff@example.com', staff: true });
  assert.equal(staff, 'staff');
  assert.equal(mayWrite('staff'), false);
  assert.equal(mayWrite('learner') && mayWrite('guardian'), true);
});

test('a missing guardian email never matches an account without one', () => {
  assert.equal(viewerOf({ ...student, guardianEmail: null }, { userId: 'x', email: null }), null);
  assert.equal(viewerOf({ ...student, email: '' }, { userId: 'x', email: '' }), null);
});
