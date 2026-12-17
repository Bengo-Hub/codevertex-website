// Age and guardian rules shared by public checkout and the admin enrollment form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOn, ageProblem, getAgeRange, guardianProblem, isExtraModule, isUnder18 } from '../src/lib/learner-rules';
import { isValidLocalPhone, toInternationalPhone, COUNTRY_CODES } from '../src/lib/phone-countries';

const ref = new Date(2026, 9, 18); // 18 Oct 2026

test('only modules the import marks as extra are optional', () => {
  assert.equal(isExtraModule('Extra: Passwords'), true);
  assert.equal(isExtraModule('Week 1: Extra practice'), false);
});

test('age counts whole years and respects the birthday', () => {
  assert.equal(ageOn('2016-10-18', ref), 10);
  assert.equal(ageOn('2016-10-19', ref), 9);
  assert.equal(ageOn('', ref), null);
  assert.equal(ageOn('not-a-date', ref), null);
});

test('under 18 is false without a date of birth and true on the 18th birthday eve', () => {
  assert.equal(isUnder18(undefined, ref), false);
  assert.equal(isUnder18('2008-10-19', ref), true);
  assert.equal(isUnder18('2008-10-18', ref), false);
});

test('audience text gives the accepted ages', () => {
  assert.deepEqual(getAgeRange('Digital Creativity (Age 6-10)'), { min: 6, max: 10 });
  assert.deepEqual(getAgeRange('Ages 11–14'), { min: 11, max: 14 });
  assert.deepEqual(getAgeRange('Adults and professionals'), { min: 16, max: 99 });
  assert.equal(getAgeRange('Anyone curious'), null);
  assert.equal(getAgeRange(null), null);
});

test('an age-limited course needs a date of birth inside the range', () => {
  assert.match(ageProblem(undefined, 'Age 6-10', ref), /date of birth is needed/);
  assert.match(ageProblem('2010-01-01', 'Age 6-10', ref), /Calculated age: 16/);
  assert.equal(ageProblem('2018-01-01', 'Age 6-10', ref), '');
  assert.equal(ageProblem(undefined, 'Anyone curious', ref), '');
});

test('a minor needs a guardian name and a valid email of their own', () => {
  assert.match(guardianProblem('kid@x.com', true, undefined), /parent or guardian's name/);
  assert.match(guardianProblem('kid@x.com', true, { name: 'Mary', email: 'nope' }), /valid email/);
  assert.match(guardianProblem('kid@x.com', true, { name: 'Mary', email: 'KID@x.com' }), /own email/);
  assert.equal(guardianProblem('kid@x.com', true, { name: 'Mary', email: 'mary@x.com' }), '');
});

test('an adult needs no guardian but one given still cannot reuse their email', () => {
  assert.equal(guardianProblem('a@x.com', false, undefined), '');
  assert.match(guardianProblem('a@x.com', false, { name: 'B', email: 'a@x.com' }), /own email/);
});

test('phones are validated per country and stored in international form', () => {
  const ke = COUNTRY_CODES[0];
  assert.equal(isValidLocalPhone(ke, '0712 345 678'), true);
  assert.equal(isValidLocalPhone(ke, '12345'), false);
  assert.equal(toInternationalPhone(ke, '0712 345 678'), '+254712345678');
});

import { contactProblem, contactEmailOf, displayEmail, isPlaceholderEmail, placeholderEmail, studentIdOfPlaceholder } from '../src/lib/learner-rules';

test('a child needs no email or phone, an adult needs both', () => {
  assert.equal(contactProblem(true, '', ''), '');
  assert.match(contactProblem(false, '', '0712345678'), /email is needed/);
  assert.match(contactProblem(false, 'a@x.com', ''), /phone number is needed/);
  assert.equal(contactProblem(false, 'a@x.com', '0712345678'), '');
});

test('a placeholder email stands for the student and mail goes to the guardian', () => {
  const e = placeholderEmail('DGT-ABCD2345');
  assert.equal(isPlaceholderEmail(e), true);
  assert.equal(studentIdOfPlaceholder(e), 'DGT-ABCD2345');
  assert.equal(isPlaceholderEmail('kid@x.com'), false);
  assert.equal(studentIdOfPlaceholder('kid@x.com'), null);
  assert.equal(contactEmailOf(e, 'mum@x.com'), 'mum@x.com');
  assert.equal(contactEmailOf(e, null), e);
  assert.equal(contactEmailOf('kid@x.com', 'mum@x.com'), 'kid@x.com');
  assert.match(displayEmail(e), /parent is the contact/);
});

import { canSendAccess } from '../src/lib/learner-rules';

test('access goes to an account holder, or to a paid learner who has no account yet', () => {
  assert.equal(canSendAccess({ accountId: 'u1', email: 'a@x.com' }), true);
  assert.equal(canSendAccess({ email: 'a@x.com', paymentStatuses: ['pending', 'succeeded'] }), true);
  assert.equal(canSendAccess({ email: 'a@x.com', paymentStatuses: ['pending', 'refunded'] }), false);
  assert.equal(canSendAccess({ email: 'a@x.com' }), false);
  assert.equal(canSendAccess({ accountId: 'u1', email: placeholderEmail('DGT-ABCD2345') }), false);
  assert.equal(canSendAccess({ email: null, paymentStatuses: ['succeeded'] }), false);
});
