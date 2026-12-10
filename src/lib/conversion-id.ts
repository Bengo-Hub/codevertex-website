import { createHash } from 'node:crypto';

/** RFC 4122 OID namespace (6ba7b812-9dad-11d1-80b4-00c04fd430c8), as Go's uuid.NameSpaceOID. */
const NAMESPACE_OID = Buffer.from('6ba7b8129dad11d180b400c04fd430c8', 'hex');

/** A name-based (SHA-1, version 5) UUID, the same as Go's uuid.NewSHA1. */
export function uuidV5(namespace: Buffer, name: string): string {
  const h = createHash('sha1').update(namespace).update(name, 'utf8').digest();
  const b = Buffer.from(h.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const x = b.toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/**
 * The event id MarketFlow's Conversions API sends for a new lead (adconversions.OutboxID with the
 * reference "lead:<lead id>"). The browser pixel sends the same id, so Meta counts the lead once.
 */
export function leadEventId(tenantId: string, leadId: string): string {
  return uuidV5(NAMESPACE_OID, `marketflow:conversion:${tenantId}:lead:${leadId}`);
}
