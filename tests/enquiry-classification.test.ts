// Job, attachment and service-offer enquiries are not leads (owner, 2026-11-24).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applicationKind, classifyEnquiry, ENQUIRY_KEYWORDS } from '../src/config/enquiry-classification';
import { CAREER_TOPICS } from '../src/config/services';

test('the attachment form is always an attachment application', () => {
  assert.equal(classifyEnquiry({ form: 'attachment', message: 'Anything at all' }), 'attachment');
});

test('real messages from the audit are classified as the owner ruled', () => {
  assert.equal(classifyEnquiry({ form: 'contact', service: 'other', message: 'Am a student at The Eldoret National Polytechnic ,am inquiring for an opportunity for industrial attachment in your organization.' }), 'attachment');
  assert.equal(classifyEnquiry({ form: 'website', service: 'Attachment Application', message: 'ATTACHMENT APPLICATION\nInstitution: Zetech University' }), 'attachment');
  assert.equal(classifyEnquiry({ form: 'website', service: 'Enterprise Software Development', message: 'I am interested in joining Codevertex Africa as a Software Engineer/Full-Stack Developer.' }), 'job');
  assert.equal(classifyEnquiry({ form: 'contact', service: 'projects', message: 'Hi Agency Owner, We’re a web development company from India with 12+ years of experience' }), 'service_offer');
});

test('applicants are recognised however they word it', () => {
  // A student who picked an unrelated topic on the contact form (15 Dec 2026).
  assert.equal(classifyEnquiry({ form: 'contact', service: 'sso_integration', message: 'Want to apply for my attachments as an ICT student in your company' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Do you have attachment slots for January?' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'I am looking for a three months attachment.' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Requesting for a school attachment, I study IT' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Can I join you as an intern?' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'I would like to apply for the developer job' }), 'job');
  // How Vera's chat visitors asked (22 Dec 2026), Swahili included.
  assert.equal(classifyEnquiry({ message: 'Can I get an attachment for 3 months starting on January' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Hii do you offer computer science attachment?' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Do you take ICT attachment students?' }), 'attachment');
  assert.equal(classifyEnquiry({ message: 'Habari, nataka attachment kwenu mwezi wa kwanza' }), 'attachment');
});

test('a file attachment is never an applicant', () => {
  for (const message of ['Do you have the attachment I sent yesterday?', 'Can I get the attachment of the quotation?', 'Can I send an attachment with my order?']) {
    assert.equal(classifyEnquiry({ message }), 'lead', message);
  }
});

test('the applicant topics on the form decide it', () => {
  assert.equal(classifyEnquiry({ form: 'contact', service: 'attachment', message: 'Hello, I am Jane' }), 'attachment');
  assert.equal(classifyEnquiry({ form: 'contact', service: 'job', message: 'Hello, I am Jane' }), 'job');
  for (const t of CAREER_TOPICS) assert.notEqual(classifyEnquiry({ service: t.value, message: 'Hello there' }), 'lead');
});

test('a customer who mentions a file or a hiring system stays a lead', () => {
  for (const message of [
    'Thanks for the attachment, please quote for 3 branches',
    'See my attachments for the stock list. We are a college.',
    'Looking for a system that sends email attachments to clients',
    'We need job cards for our garage',
    'We want an HR system where people apply for jobs',
  ]) assert.equal(classifyEnquiry({ message }), 'lead', message);
});

test("MarketFlow's refusal becomes an application", () => {
  assert.equal(applicationKind('attachment'), 'attachment');
  assert.equal(applicationKind('service_offer'), 'service_offer');
  assert.equal(applicationKind('something_new'), 'job');
});

test('customers stay leads', () => {
  assert.equal(classifyEnquiry({ form: 'contact', service: 'pos', message: 'I need to manage my mitumba business using this app' }), 'lead');
  assert.equal(classifyEnquiry({ form: 'website', service: 'Other', message: 'Web development' }), 'lead');
  assert.equal(classifyEnquiry({ form: 'contact', service: 'erp', message: 'I sent the attachment with our requirements, please quote.' }), 'lead');
});

test('the keyword lists are configuration', () => {
  const custom = { attachment: ['placement'], job: ['careers'], serviceOffer: ['partnership offer'] };
  assert.equal(classifyEnquiry({ message: 'Asking about a placement' }, custom), 'attachment');
  assert.equal(classifyEnquiry({ message: 'You have a vacancy' }, custom), 'lead');
  assert.ok(ENQUIRY_KEYWORDS.job.length > 0);
});
