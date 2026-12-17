import test from 'node:test';
import assert from 'node:assert/strict';
import { bigintsToText } from '../src/lib/bigint-json';

test('an enrollment with a discount rule and a bundle can be sent as JSON', () => {
  const at = new Date('2026-12-17T00:00:00Z');
  const row = { id: BigInt(7), discountRuleId: BigInt(3), bundleId: BigInt(6), cohortId: null, createdAt: at, cohort: { id: BigInt(3) }, installments: [{ id: BigInt(1), enrollmentId: BigInt(7), amount: 5000 }] };
  const safe = bigintsToText(row);
  assert.deepEqual(safe, { id: '7', discountRuleId: '3', bundleId: '6', cohortId: null, createdAt: at, cohort: { id: '3' }, installments: [{ id: '1', enrollmentId: '7', amount: 5000 }] });
  assert.doesNotThrow(() => JSON.stringify(safe));
});
