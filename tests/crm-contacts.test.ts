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

test('the enrolment sync asks MarketFlow to fill empty fields on contacts it already has', async (t) => {
  const { syncEnrollmentContacts } = await import('../src/lib/crm-contacts');
  const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
  const realFetch = globalThis.fetch;
  const realKey = process.env.INTERNAL_SERVICE_KEY;
  process.env.INTERNAL_SERVICE_KEY = 'test-key';
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ created: 0, existing: 0, updated: 1, failed: 0 }), { status: 200 });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
    if (realKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
    else process.env.INTERNAL_SERVICE_KEY = realKey;
  });

  await syncEnrollmentContacts({
    studentId: 'DGT-BBBB2222', fullName: 'Juma Learner', email: 'juma@example.com', phone: '0712345678',
    courseName: 'ICDL Level 1', channel: 'public_checkout',
  });
  assert.equal(sent.length, 1);
  assert.match(sent[0].url, /\/internal\/contacts\/bulk-import$/);
  assert.equal(sent[0].body.update_existing, true);
  assert.equal((sent[0].body.contacts as unknown[]).length, 1);
});
