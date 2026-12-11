import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureDurableConsumer, type ConsumerAdmin } from '../src/lib/nats-consumer';

// A stand-in for the JetStream manager's consumers API. `existing` is the consumer the server
// already holds; adding one with a different config fails the way NATS 2.10+ does.
function fakeAdmin(existing: Record<string, unknown> | null) {
  const calls: string[] = [];
  const admin: ConsumerAdmin = {
    async info(_stream, name) {
      calls.push(`info:${name}`);
      if (!existing) throw Object.assign(new Error('consumer not found'), { api_error: { err_code: 10014 } });
      return { config: existing };
    },
    async add(_stream, cfg) {
      calls.push(`add:${cfg.durable_name}`);
      if (existing) throw new Error('consumer already exists');
      existing = { ...cfg };
      return { config: existing };
    },
  };
  return { admin, calls };
}

const CFG = { durable_name: 'codevertex-website-treasury', filter_subject: 'treasury.payment.succeeded' };

test('an existing consumer is reused even when its config differs (the live failure)', async () => {
  const { admin, calls } = fakeAdmin({ ...CFG, inactive_threshold: 604800000000000 });
  await ensureDurableConsumer(admin, 'treasury', CFG);
  assert.deepEqual(calls, ['info:codevertex-website-treasury']);
});

test('a missing consumer is created', async () => {
  const { admin, calls } = fakeAdmin(null);
  await ensureDurableConsumer(admin, 'treasury', CFG);
  assert.deepEqual(calls, ['info:codevertex-website-treasury', 'add:codevertex-website-treasury']);
});

test('another pod creating it first is not an error', async () => {
  const { admin } = fakeAdmin(null);
  const racing: ConsumerAdmin = {
    info: admin.info,
    async add() {
      throw new Error('consumer already exists');
    },
  };
  await ensureDurableConsumer(racing, 'treasury', CFG);
});

test('other errors still surface', async () => {
  const broken: ConsumerAdmin = {
    async info() {
      throw new Error('stream not found');
    },
    async add() {
      throw new Error('unreachable');
    },
  };
  await assert.rejects(ensureDurableConsumer(broken, 'treasury', CFG), /stream not found/);
});
