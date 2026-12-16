'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface FrameLesson {
  title: string;
  html: string;
  page: string;
  kit: string | null;
  css: string[];
  files: Record<string, string>;
  script: string | null;
}

interface Props {
  lesson: FrameLesson;
  readOnly: boolean;
  onSave: (key: string, value: string | null) => void;
  onProgress: (done: number, total: number) => void;
  /** The saved work to start the frame with, also after a restart. */
  currentStore: () => Record<string, string>;
}

const PING_MS = 5000;
// Loading Python with pandas can keep a slow phone busy for a while, so this is generous.
const STUCK_MS = 25000;
const MAX_HEIGHT = 30000;

// Never add allow-same-origin: the frame runs learners' code and must not reach the session.
const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads';

const absolute = (url: string) => new URL(url, window.location.origin).href;

/** Shows an HTML lesson and its practice tools in the sandboxed runtime (public/lms-runtime). */
export function LabFrame({ lesson, readOnly, onSave, onProgress, currentStore }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const [run, setRun] = useState(0);
  const [height, setHeight] = useState(320);
  const [started, setStarted] = useState(false);
  const [stuck, setStuck] = useState(false);
  const latest = useRef({ lesson, readOnly, onSave, onProgress, currentStore, dark });
  useEffect(() => {
    latest.current = { lesson, readOnly, onSave, onProgress, currentStore, dark };
  });

  const restart = useCallback(() => {
    setStarted(false);
    setStuck(false);
    setRun((n) => n + 1);
  }, []);

  useEffect(() => {
    let heard = Date.now();
    const post = (message: object) => ref.current?.contentWindow?.postMessage({ cvxLms: 1, ...message }, '*');

    function onMessage(e: MessageEvent) {
      const m = e.data;
      if (!ref.current || e.source !== ref.current.contentWindow || !m || m.cvxLms !== 1) return;
      heard = Date.now();
      setStuck(false);
      const now = latest.current;
      if (m.type === 'ready') {
        const { files, css, kit, ...rest } = now.lesson;
        post({
          type: 'lesson',
          lesson: {
            ...rest,
            store: now.currentStore(),
            kit: kit && absolute(kit),
            css: css.map(absolute),
            files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, absolute(v)])),
            dark: now.dark,
            readOnly: now.readOnly,
          },
        });
      } else if (m.type === 'height' && Number.isFinite(m.height)) {
        setHeight(Math.min(Math.max(m.height, 120), MAX_HEIGHT));
      } else if (m.type === 'save' && typeof m.key === 'string') {
        now.onSave(m.key.slice(0, 200), typeof m.value === 'string' ? m.value : null);
      } else if (m.type === 'progress') {
        now.onProgress(Number(m.done) || 0, Number(m.total) || 0);
      } else if (m.type === 'started') {
        setStarted(true);
      } else if (m.type === 'reload') {
        restart();
      }
    }

    window.addEventListener('message', onMessage);
    const timer = setInterval(() => {
      if (document.hidden) {
        heard = Date.now();
        return;
      }
      post({ type: 'ping' });
      if (Date.now() - heard > STUCK_MS) setStuck(true);
    }, PING_MS);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(timer);
    };
  }, [run, restart]);

  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ cvxLms: 1, type: 'theme', dark }, '*');
  }, [dark]);

  return (
    <div>
      {stuck && (
        <div role="alert" className="sticky top-2 z-10 mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3 text-sm shadow-md">
          <span className="flex-1">This tool has been busy for a while. If your code has a loop that never ends, restart it. Your saved work stays.</span>
          <Button size="sm" onClick={restart}>Restart</Button>
        </div>
      )}
      {!started && (
        <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Opening the lesson…
        </p>
      )}
      <iframe
        key={run}
        ref={ref}
        src="/lms-runtime/frame.html"
        title={lesson.title}
        sandbox={SANDBOX}
        allow="clipboard-write; autoplay"
        style={{ height }}
        className="block w-full border-0"
      />
    </div>
  );
}
