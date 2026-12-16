import { authedFetch } from '@/lib/auth/authed-fetch';

export class LearnError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

/** JSON request as the signed-in account. Throws LearnError with the server's own message. */
export async function learnFetch<T>(url: string, init?: { method?: string; body?: unknown; keepalive?: boolean }): Promise<T> {
  let res: Response;
  try {
    res = await authedFetch(url, {
      method: init?.method ?? 'GET',
      cache: 'no-store',
      keepalive: init?.keepalive,
      ...(init?.body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) } : {}),
    });
  } catch {
    throw new LearnError('You seem to be offline. Check your connection and try again.', 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new LearnError(json.error ?? 'Something went wrong. Please try again.', res.status, json.code);
  return json as T;
}

export const studentApi = (studentId: string, path: string) => `/api/students/${encodeURIComponent(studentId)}/${path}`;
