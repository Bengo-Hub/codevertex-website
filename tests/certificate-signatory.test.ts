import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SIGNATORY, getSignatory, signatoryPatchSchema } from '../src/lib/certificate-signatory';
import { invalidateCache } from '../src/lib/server-cache';

// Without a reachable database the admin setting cannot be read, so these cover the
// environment and default layers.

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    saved[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  invalidateCache('certs:');
  return fn().finally(() => {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
}

test('defaults to Bill Robinson, Director, with no signature image when none is deployed', () =>
  withEnv({ DIGITIKA_CERT_SIGNATORY_NAME: undefined, DIGITIKA_CERT_SIGNATORY_TITLE: undefined, DIGITIKA_CERT_SIGNATURE_PNG_B64: undefined }, async () => {
    const s = await getSignatory();
    assert.equal(s.name, DEFAULT_SIGNATORY.name);
    assert.equal(s.name, 'Bill Robinson');
    assert.equal(s.title, 'Director, Codevertex Africa Limited');
    assert.equal(s.signaturePng, null);
    assert.deepEqual(s.sources, { name: 'default', title: 'default', signature: 'none' });
  }));

test('deploy settings override the defaults', () =>
  withEnv({ DIGITIKA_CERT_SIGNATORY_NAME: 'A Person', DIGITIKA_CERT_SIGNATORY_TITLE: 'Principal', DIGITIKA_CERT_SIGNATURE_PNG_B64: PNG_1PX }, async () => {
    const s = await getSignatory();
    assert.equal(s.name, 'A Person');
    assert.equal(s.title, 'Principal');
    assert.ok(s.signaturePng && s.signaturePng[0] === 0x89);
    assert.equal(s.sources.signature, 'default');
  }));

test('the patch schema only accepts PNG data URLs for the signature', () => {
  assert.ok(signatoryPatchSchema.safeParse({ signature: `data:image/png;base64,${PNG_1PX}` }).success);
  assert.ok(signatoryPatchSchema.safeParse({ signature: null }).success);
  assert.ok(!signatoryPatchSchema.safeParse({ signature: 'data:image/jpeg;base64,AAAA' }).success);
  assert.ok(!signatoryPatchSchema.safeParse({ name: 'x'.repeat(81) }).success);
});
