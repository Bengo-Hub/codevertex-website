// A small in-process cache for public page data (courses, categories, projects, customer logos).
//
// Public pages render on each request so they never show data baked in at build time, but the data
// behind them changes rarely. Each value is kept for `ttlMs`; after that the stale value is served at
// once while one background refresh runs (stale-while-revalidate), so no visitor waits on the
// database or another service once a value has been loaded. A failed refresh keeps the stale value
// and waits `retryMs` before trying again, so an outage never turns into a request storm.
// Admin writes call invalidateCache(prefix) so their pod shows the change at once; other pods catch
// up within the TTL.

type Entry<T> = {
  value?: T;
  freshUntil: number;
  inflight?: Promise<T>;
  // Last time a refresh failed; refreshes wait retryMs after it.
  failedAt?: number;
};

const store = new Map<string, Entry<unknown>>();
// Keys are a fixed set of page queries, but cap it so a bug can never grow memory without bound.
const MAX_KEYS = 500;

export interface CacheOptions {
  ttlMs: number;
  retryMs?: number;
}

function refresh<T>(key: string, entry: Entry<T>, load: () => Promise<T>, ttlMs: number): Promise<T> {
  if (entry.inflight) return entry.inflight;
  const p = load()
    .then((value) => {
      entry.value = value;
      entry.freshUntil = Date.now() + ttlMs;
      entry.failedAt = undefined;
      return value;
    })
    .catch((err) => {
      entry.failedAt = Date.now();
      throw err;
    })
    .finally(() => {
      entry.inflight = undefined;
    });
  entry.inflight = p;
  return p;
}

/**
 * The cached value for `key`, loading it on first use. Throws only when there is no value at all
 * and the load fails; callers keep their own fallback for that case.
 */
export async function cached<T>(key: string, load: () => Promise<T>, { ttlMs, retryMs = 30_000 }: CacheOptions): Promise<T> {
  let entry = store.get(key) as Entry<T> | undefined;
  if (!entry) {
    if (store.size >= MAX_KEYS) store.delete(store.keys().next().value as string);
    entry = { freshUntil: 0 };
    store.set(key, entry as Entry<unknown>);
  }
  const now = Date.now();
  if (entry.value !== undefined) {
    const stale = now >= entry.freshUntil;
    const backingOff = entry.failedAt !== undefined && now - entry.failedAt < retryMs;
    if (stale && !backingOff) refresh(key, entry, load, ttlMs).catch(() => {});
    return entry.value;
  }
  return refresh(key, entry, load, ttlMs);
}

/** Drops every key starting with `prefix` (e.g. "courses:") so the next read loads fresh data. */
export function invalidateCache(prefix: string): void {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
