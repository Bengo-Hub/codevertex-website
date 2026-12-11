import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkIntentForEnrollment, type TreasuryIntent } from '../src/lib/treasury-reconcile';
import { treasuryIntentKey } from '../src/lib/enrollment-payments';

// Brendah Chebet's payment as treasury holds it (11 Dec 2026), the case that was lost.
const intent: TreasuryIntent = {
  id: '0a50e251-81ca-4efa-aed0-9b1b01e8a7fe',
  status: 'succeeded',
  amount: '12000',
  currency: 'KES',
  reference_id: 'DGT-5-DGT-DGT-4UEQ9BW8',
  reference_type: 'digitika_enrollment',
  metadata: { mpesa_receipt: 'ULB025LSFG', provider_reference: 'BLD15352440.iI' },
};

test('a succeeded payment for this enrollment applies its amount and M-Pesa receipt', () => {
  assert.deepEqual(checkIntentForEnrollment(intent, BigInt(5), 'KES'), { amount: 12000, paymentRef: 'ULB025LSFG' });
});

test('refuses a payment for another enrollment', () => {
  assert.throws(() => checkIntentForEnrollment(intent, BigInt(6), 'KES'), /another enrollment/);
});

test('refuses a payment that has not succeeded', () => {
  assert.throws(() => checkIntentForEnrollment({ ...intent, status: 'pending' }, BigInt(5), 'KES'), /pending/);
});

test('refuses a payment of another kind or currency', () => {
  assert.throws(() => checkIntentForEnrollment({ ...intent, reference_type: 'pos_sale' }, BigInt(5), 'KES'), /not for a Digitika/);
  assert.throws(() => checkIntentForEnrollment(intent, BigInt(5), 'USD'), /Currency/);
});

test('falls back to the intent id when no receipt is recorded', () => {
  assert.equal(checkIntentForEnrollment({ ...intent, metadata: null }, BigInt(5), 'KES').paymentRef, intent.id);
});

test('the subscriber and reconcile share one idempotency key per treasury payment', () => {
  assert.equal(treasuryIntentKey(intent.id), 'treasury-intent:0a50e251-81ca-4efa-aed0-9b1b01e8a7fe');
});
