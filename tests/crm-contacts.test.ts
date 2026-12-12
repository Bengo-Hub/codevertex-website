import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enrollmentContactRows } from '../src/lib/crm-contacts';

test('a child with a placeholder email syncs only the guardian, with the learner noted', () => {
  const rows = enrollmentContactRows({
    studentId: 'DGT-AAAA1111',
    fullName: 'Amani Learner',
    email: 'dgt-aaaa1111@no-email.invalid',
    phone: '',
    courseName: 'Scratch Level 2',
    guardian: { name: 'Grace Parent', email: 'parent@example.com', phone: '254700000000' },
    channel: 'staff_enrollment',
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'parent@example.com');
  assert.equal(rows[0].first_name, 'Grace');
  assert.equal(rows[0].last_name, 'Parent');
  assert.deepEqual((rows[0].metadata as Record<string, unknown>).role, 'guardian');
});

test('an adult learner syncs one row; a guardian on the same email is not repeated', () => {
  const rows = enrollmentContactRows({
    studentId: 'DGT-BBBB2222',
    fullName: 'Adult Learner',
    email: 'learner@example.com',
    phone: '254711111111',
    courseName: 'ICDL Level 1',
    guardian: { name: 'Same Person', email: 'LEARNER@example.com' },
    channel: 'public_checkout',
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].external_ref, 'codevertex-website:digitika:DGT-BBBB2222');
  assert.equal(rows[0].phone, '254711111111');
});
