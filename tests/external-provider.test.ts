import { test } from 'node:test';
import assert from 'node:assert/strict';
import { externalCertificateUrlSchema, externalProviderOf } from '../src/lib/external-provider';
import { courseMetadataSchema, stripManagerOnlyFields } from '../src/lib/course-schema';

test('a course names its external provider, or is certified by Digitika', () => {
  assert.deepEqual(externalProviderOf({ externalProvider: { name: 'ICDL' } }), { name: 'ICDL' });
  assert.deepEqual(
    externalProviderOf({ externalProvider: { name: 'Cisco Networking Academy', lmsUrl: 'https://www.netacad.com' } }),
    { name: 'Cisco Networking Academy', lmsUrl: 'https://www.netacad.com' },
  );
  assert.equal(externalProviderOf({}), null);
  assert.equal(externalProviderOf({ externalProvider: null }), null);
  assert.equal(externalProviderOf({ externalProvider: { name: '' } }), null);
  assert.equal(externalProviderOf(null), null);
});

test('only https certificate links are accepted', () => {
  assert.ok(externalCertificateUrlSchema.safeParse('https://certs.icdl.org/verify/ABC123').success);
  assert.ok(!externalCertificateUrlSchema.safeParse('http://example.com/cert').success);
  assert.ok(!externalCertificateUrlSchema.safeParse('javascript:alert(1)').success);
});

test('the course editor accepts a provider and an instructor save drops it', () => {
  assert.ok(courseMetadataSchema.safeParse({ externalProvider: { name: 'ICDL', lmsUrl: '' } }).success);
  assert.ok(courseMetadataSchema.safeParse({ externalProvider: null }).success);
  const stripped = stripManagerOnlyFields({ name: 'x', metadata: { externalProvider: { name: 'ICDL' }, ageRange: '8-12' } });
  assert.deepEqual(stripped.metadata, { ageRange: '8-12' });
});
