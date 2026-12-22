// Applications only while an intake is open in ERP (owner, 22 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED, careersIntake, enquiryGroupsFor, intakeFrom, refusedApplication } from '../src/lib/intake';
import { CAREER_TOPICS, ENQUIRY_GROUPS } from '../src/config/services';

test('only an internship or attachment posting opens the attachment intake', () => {
  assert.deepEqual(intakeFrom([]), { attachment: false, jobs: false });
  assert.deepEqual(intakeFrom([{ title: 'Go developer', employment_type: 'full_time' }]), { attachment: false, jobs: true });
  assert.deepEqual(intakeFrom([{ title: 'ICT students, January 2027', employment_type: 'internship' }]), { attachment: true, jobs: false });
  assert.deepEqual(intakeFrom([{ title: 'Industrial attachment (networking)' }]), { attachment: true, jobs: false });
});

test('the intake is read from the public postings route, and closed when ERP fails', async () => {
  let asked = '';
  const ok = (async (url: string) => {
    asked = url;
    return new Response(JSON.stringify({ data: [{ slug: 'ict', title: 'ICT attachment', employment_type: 'internship' }], count: 1 }), { status: 200 });
  }) as unknown as typeof fetch;
  assert.deepEqual(await careersIntake(ok), { attachment: true, jobs: false });
  assert.match(asked, /\/api\/v1\/careers\/codevertex\/postings$/);

  const notFound = (async () => new Response('{"error":"not_found"}', { status: 404 })) as unknown as typeof fetch;
  assert.deepEqual(await careersIntake(notFound), CLOSED);
  const down = (async () => {
    throw new Error('ECONNREFUSED');
  }) as unknown as typeof fetch;
  assert.deepEqual(await careersIntake(down), CLOSED);
  const garbage = (async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch;
  assert.deepEqual(await careersIntake(garbage), CLOSED);
});

test('a closed intake refuses the application, a customer who mentions work is never refused', () => {
  assert.equal(refusedApplication('attachment', false, CLOSED), 'attachment');
  assert.equal(refusedApplication('attachment', false, { attachment: true, jobs: false }), null);
  assert.equal(refusedApplication('job', true, CLOSED), 'job');
  // "employment records in the ERP" reads as a job enquiry, but no job topic was picked.
  assert.equal(refusedApplication('job', false, CLOSED), null);
  assert.equal(refusedApplication('service_offer', false, CLOSED), null);
  assert.equal(refusedApplication('lead', false, CLOSED), null);
});

test('the contact form offers the careers topics only while open', () => {
  const values = (intake: { attachment: boolean; jobs: boolean }) => enquiryGroupsFor(intake).flatMap((g) => g.topics.map((t) => t.value));
  for (const t of CAREER_TOPICS) assert.ok(!values(CLOSED).includes(t.value), t.value);
  assert.equal(enquiryGroupsFor(CLOSED).length, ENQUIRY_GROUPS.length - 1);
  assert.ok(values({ attachment: true, jobs: false }).includes('attachment'));
  assert.ok(!values({ attachment: true, jobs: false }).includes('job'));
  assert.equal(enquiryGroupsFor({ attachment: true, jobs: true }).length, ENQUIRY_GROUPS.length);
});
