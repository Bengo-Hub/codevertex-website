import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cached, invalidateCache } from '../src/lib/server-cache';

const tick = () => new Promise((r) => setTimeout(r, 5));

test('loads once and serves the cached value while fresh', async () => {
  let calls = 0;
  const load = async () => ++calls;
  assert.equal(await cached('t1:a', load, { ttlMs: 60_000 }), 1);
  assert.equal(await cached('t1:a', load, { ttlMs: 60_000 }), 1);
  assert.equal(calls, 1);
});

test('concurrent first reads share one load', async () => {
  let calls = 0;
  const load = async () => {
    calls++;
    await tick();
    return 'v';
  };
  const [a, b] = await Promise.all([cached('t2:a', load, { ttlMs: 60_000 }), cached('t2:a', load, { ttlMs: 60_000 })]);
  assert.deepEqual([a, b, calls], ['v', 'v', 1]);
});

test('a stale value is served at once and refreshed in the background', async () => {
  let n = 0;
  const load = async () => ++n;
  assert.equal(await cached('t3:a', load, { ttlMs: 0 }), 1);
  assert.equal(await cached('t3:a', load, { ttlMs: 0 }), 1);
  await tick();
  assert.equal(await cached('t3:a', load, { ttlMs: 60_000 }), 2);
});

test('a failed first load throws and is not cached', async () => {
  let fail = true;
  const load = async () => {
    if (fail) throw new Error('down');
    return 'ok';
  };
  await assert.rejects(cached('t4:a', load, { ttlMs: 60_000 }), /down/);
  fail = false;
  assert.equal(await cached('t4:a', load, { ttlMs: 60_000 }), 'ok');
});

test('a failed refresh keeps the stale value and backs off', async () => {
  let calls = 0;
  let fail = false;
  const load = async () => {
    calls++;
    if (fail) throw new Error('down');
    return calls;
  };
  assert.equal(await cached('t5:a', load, { ttlMs: 0, retryMs: 60_000 }), 1);
  fail = true;
  assert.equal(await cached('t5:a', load, { ttlMs: 0, retryMs: 60_000 }), 1);
  await tick();
  assert.equal(await cached('t5:a', load, { ttlMs: 0, retryMs: 60_000 }), 1);
  await tick();
  assert.equal(calls, 2, 'no second refresh inside the back-off window');
});

test('invalidateCache drops keys by prefix only', async () => {
  let n = 0;
  const load = async () => ++n;
  await cached('t6:courses:a', load, { ttlMs: 60_000 });
  await cached('t6:blog:a', load, { ttlMs: 60_000 });
  invalidateCache('t6:courses:');
  assert.equal(await cached('t6:courses:a', load, { ttlMs: 60_000 }), 3);
  assert.equal(await cached('t6:blog:a', load, { ttlMs: 60_000 }), 2);
});
