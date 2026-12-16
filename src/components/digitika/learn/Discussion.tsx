'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LearnError, learnFetch, studentApi } from './learn-api';
import { timeAgo } from './types';

interface Reply {
  id: string;
  body: string;
  createdAt: string;
  isAdminReply: boolean;
  authorName: string;
}

interface Thread {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  authorName: string;
  isOwn: boolean;
  replies: Reply[];
}

const FIELD = 'w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

/** Course questions and answers. Learners with access post; staff reply from the admin Classroom. */
export function Discussion({ studentId, courseId, canPost }: { studentId: string; courseId: string; canPost: boolean }) {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const url = studentApi(studentId, `courses/${courseId}/threads`);

  const load = useCallback(async () => {
    try {
      setThreads((await learnFetch<{ threads: Thread[] }>(url)).threads);
      setError(null);
    } catch (err) {
      setError(err instanceof LearnError ? err.message : 'Could not load the questions.');
    }
  }, [url]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function send(key: string, target: string, payload: object, done: () => void) {
    setBusy(key);
    setError(null);
    try {
      await learnFetch(target, { method: 'POST', body: payload });
      done();
      await load();
    } catch (err) {
      setError(err instanceof LearnError ? err.message : 'Could not post. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    void send('ask', url, { title, body }, () => {
      setTitle('');
      setBody('');
      setAsking(false);
    });
  }

  function reply(threadId: string) {
    const text = replies[threadId]?.trim();
    if (!text) return;
    void send(threadId, studentApi(studentId, `threads/${threadId}/replies`), { body: text }, () => setReplies((r) => ({ ...r, [threadId]: '' })));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-foreground">Questions and answers</h2>
        {canPost && !asking && <Button size="sm" onClick={() => setAsking(true)}>Ask a question</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {asking && (
        <form onSubmit={ask} className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-4">
          <label className="block text-sm font-semibold">
            Your question in one line
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={cn(FIELD, 'mt-1 h-10 font-normal')} />
          </label>
          <label className="block text-sm font-semibold">
            What have you tried, and what happened?
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className={cn(FIELD, 'mt-1 py-2 font-normal')} />
          </label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy === 'ask' || !title.trim() || !body.trim()}>
              {busy === 'ask' && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />} Post question
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {threads === null ? (
        !error && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Loading…</p>
      ) : threads.length === 0 ? (
        <p className="text-sm text-muted-foreground">No questions yet. {canPost ? 'Ask the first one.' : 'Learners on this course can ask one.'}</p>
      ) : (
        <ul className="space-y-3">
          {threads.map((t) => (
            <li key={t.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-foreground">{t.title}</h3>
                {t.pinned && <Badge variant="default">Pinned</Badge>}
                {t.isOwn && <Badge variant="outline">You</Badge>}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{t.body}</p>
              <p className="mt-2 text-xs text-muted-foreground">{t.authorName}, {timeAgo(t.createdAt)}</p>
              {t.replies.length > 0 && (
                <ul className="mt-3 space-y-2.5 rounded-md bg-muted/30 p-3">
                  {t.replies.map((r) => (
                    <li key={r.id} className="text-sm">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className={cn('font-semibold', r.isAdminReply ? 'text-primary' : 'text-foreground')}>{r.authorName}</span>
                        {r.isAdminReply && <CheckCircle2 aria-label="Digitika team" className="h-3.5 w-3.5 text-primary" />}
                        <span className="text-xs text-muted-foreground">{timeAgo(r.createdAt)}</span>
                      </span>
                      <p className="mt-0.5 whitespace-pre-wrap leading-relaxed text-foreground/90">{r.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              {canPost && (
                <form onSubmit={(e) => { e.preventDefault(); reply(t.id); }} className="mt-3 flex gap-2">
                  <input
                    aria-label={`Reply to ${t.title}`}
                    value={replies[t.id] ?? ''}
                    onChange={(e) => setReplies((r) => ({ ...r, [t.id]: e.target.value }))}
                    placeholder="Write a reply…"
                    className={cn(FIELD, 'h-9 flex-1')}
                  />
                  <Button type="submit" size="icon" variant="secondary" disabled={busy === t.id} aria-label="Post reply" className="h-9 w-9 shrink-0">
                    {busy === t.id ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Send aria-hidden="true" className="h-4 w-4" />}
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
