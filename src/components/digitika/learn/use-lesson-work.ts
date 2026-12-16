'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_STORE_BYTES } from '@/lib/lesson-metadata';
import { LearnError, learnFetch, studentApi } from './learn-api';

export type SaveState = 'idle' | 'saving' | 'saved' | 'offline' | 'signed-out' | 'too-large';

const DEBOUNCE_MS = 1500;
const MAX_RETRIES = 5;

export interface Draft {
  store: Record<string, string>;
  stepsDone?: number;
}

const draftKey = (studentId: string, lessonId: string) => `digitika-draft-${studentId}-${lessonId}`;

/** Work that never reached the server last time, kept on this device. */
export function unsentDraft(studentId: string, lessonId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(draftKey(studentId, lessonId));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

/**
 * Saves a learner's work on one lesson a moment after each change. A failed save is retried with
 * growing pauses, at most five times, and kept on the device until a later save succeeds.
 */
export function useLessonWork(studentId: string | null, lessonId: string, initial: Draft, unsent: boolean) {
  const [state, setState] = useState<SaveState>('idle');
  const draft = useRef<Draft>(initial);
  const dirty = useRef(unsent);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retries = useRef(0);
  const inflight = useRef<Promise<void> | null>(null);
  const flushRef = useRef<(keepalive?: boolean) => Promise<void>>(async () => {});

  const flush = useCallback(
    async (keepalive = false): Promise<void> => {
      clearTimeout(timer.current);
      if (inflight.current && !keepalive) await inflight.current;
      if (!studentId || !dirty.current) return;
      const body = draft.current;
      if (JSON.stringify(body.store).length > MAX_STORE_BYTES) {
        setState('too-large');
        return;
      }
      dirty.current = false;
      setState('saving');
      const run = learnFetch(studentApi(studentId, `lessons/${lessonId}/work`), { method: 'PUT', body, keepalive })
        .then(() => {
          retries.current = 0;
          if (dirty.current) return;
          setState('saved');
          window.localStorage.removeItem(draftKey(studentId, lessonId));
        })
        .catch((err: unknown) => {
          dirty.current = true;
          const status = err instanceof LearnError ? err.status : 0;
          setState(status === 401 ? 'signed-out' : 'offline');
          // Only trouble that can pass by itself is worth another try.
          if ((status === 0 || status >= 500) && retries.current < MAX_RETRIES) {
            timer.current = setTimeout(() => void flushRef.current(), 2000 * 2 ** retries.current++);
          }
        })
        .finally(() => {
          inflight.current = null;
        });
      inflight.current = run;
      await run;
    },
    [studentId, lessonId]
  );

  const change = useCallback(
    (next: (d: Draft) => Draft) => {
      if (!studentId) return;
      draft.current = next(draft.current);
      dirty.current = true;
      retries.current = 0;
      try {
        window.localStorage.setItem(draftKey(studentId, lessonId), JSON.stringify(draft.current));
      } catch {
        // Device storage full or blocked: the server copy is the one that counts.
      }
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [studentId, lessonId, flush]
  );

  useEffect(() => {
    flushRef.current = flush;
    const leave = () => void flush(true);
    const online = () => {
      retries.current = 0;
      void flush();
    };
    window.addEventListener('pagehide', leave);
    window.addEventListener('online', online);
    // Work left over from a failed save goes up as soon as the lesson opens again.
    if (dirty.current) timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('online', online);
      void flush();
    };
  }, [flush]);

  const current = useCallback(() => draft.current, []);
  return { state, change, flush, current };
}
