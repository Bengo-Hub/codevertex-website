import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leadEventId } from '../src/lib/conversion-id';

// The id must equal MarketFlow's adconversions.OutboxID(tenant, "lead:<id>") (Go uuid.NewSHA1 on
// NameSpaceOID), or Meta counts the browser's Lead and the Conversions API's twice.
test('lead event id matches MarketFlow', () => {
  assert.equal(
    leadEventId('11111111-2222-3333-4444-555555555555', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'),
    '6a55e850-f1a2-5974-9c7f-686e165b7ee2',
  );
});
