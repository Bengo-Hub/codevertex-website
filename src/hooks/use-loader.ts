'use client';

import { useCallback, useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { authedFetch } from '@/lib/auth/authed-fetch';

type Loaded<T> = { id: string; key: string; data: T | undefined };

/**
 * Fetches data for `key` and keeps the last result while a new key or a reload
 * is on its way, so lists do not blank out between pages. When the data must
 * belong to the current key (a course's cohorts), read it only when !loading.
 *
 * `loading` is derived from whether the stored result belongs to the current
 * key, so nothing calls setState in the effect body. Pass `null` as the key
 * to wait (for example until an id is known). `reload()` fetches the same key
 * again, for use after a create, edit or delete. A failed fetch (the fetcher
 * throws) keeps the data on a reload of the same key and clears it otherwise.
 */
export function useLoader<T>(key: string | null, fetcher: () => Promise<T>) {
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T>>({ id: '', key: '', data: undefined });
  const id = key === null ? null : `${nonce}|${key}`;
  const run = useEffectEvent(fetcher);

  useEffect(() => {
    if (id === null || key === null) return;
    let live = true;
    run().then(
      (data) => { if (live) setLoaded({ id, key, data }); },
      () => { if (live) setLoaded((prev) => ({ id, key, data: prev.key === key ? prev.data : undefined })); },
    );
    return () => { live = false; };
  }, [id, key]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  // Local changes (an optimistic edit, a removed row) without a refetch.
  const mutate = useCallback((update: (data: T | undefined) => T | undefined) => {
    setLoaded((prev) => ({ ...prev, data: update(prev.data) }));
  }, []);

  return { data: loaded.data, loading: id !== null && loaded.id !== id, reload, mutate };
}

/**
 * `useLoader` for a signed-in GET of JSON. A failed call keeps what was shown
 * before (nothing on the first load), so the page can show its empty state.
 */
export function useAuthedJson<T>(url: string | null) {
  return useLoader<T>(url, async () => {
    const res = await authedFetch(url as string);
    if (!res.ok) throw new Error(`GET ${url}: ${res.status}`);
    return (await res.json()) as T;
  });
}

const noSubscribe = () => () => {};

/** True only in the browser after hydration, without a mount effect. */
export function useMounted(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}
