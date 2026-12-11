import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ssoDigitikaRoleCode,
  mapGlobalRolesToDigitika,
  hasBypassRole,
} from '../src/lib/digitika-rbac-catalog';

test('an SSO digitika_instructor role maps to the instructor role', () => {
  // Regression: instructors used to get no local role, so the panel refused them.
  assert.equal(ssoDigitikaRoleCode(['digitika_instructor']), 'digitika_instructor');
  assert.equal(mapGlobalRolesToDigitika(['digitika_instructor']), 'digitika_instructor');
});

test('the strongest seeded digitika role wins', () => {
  assert.equal(ssoDigitikaRoleCode(['digitika_instructor', 'digitika_admin']), 'digitika_admin');
  assert.equal(ssoDigitikaRoleCode(['digitika_instructor', 'digitika_staff']), 'digitika_staff');
});

test('a custom digitika_* role passes through; other roles do not', () => {
  assert.equal(ssoDigitikaRoleCode(['member', 'digitika_tutor']), 'digitika_tutor');
  assert.equal(ssoDigitikaRoleCode(['member', 'student', 'parent']), null);
});

test('a direct digitika role beats the generic staff mapping', () => {
  assert.equal(mapGlobalRolesToDigitika(['staff', 'digitika_instructor']), 'digitika_instructor');
  assert.equal(mapGlobalRolesToDigitika(['staff']), 'digitika_staff');
  assert.equal(mapGlobalRolesToDigitika(['member']), null);
});

test('bypass roles only count inside the codevertex tenant', () => {
  assert.equal(hasBypassRole(['admin'], false, 'some-customer'), false);
  assert.equal(hasBypassRole(['admin'], false, 'codevertex'), true);
});
