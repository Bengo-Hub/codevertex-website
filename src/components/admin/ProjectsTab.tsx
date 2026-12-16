'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileCheck2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { authedFetch } from '@/lib/auth/authed-fetch';

interface Submission {
  studentId: string;
  studentName: string;
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  url: string | null;
  submittedAt: string | null;
  state: 'waiting' | 'changes' | 'passed';
  passPct: number;
  rubric: { criterion: string; points: number }[];
  review: { score: number; maxScore: number; passed: boolean; remarks?: string; by: string; at: string } | null;
}

const STATE = {
  waiting: { label: 'To mark', variant: 'warning' },
  changes: { label: 'Changes asked', variant: 'outline' },
  passed: { label: 'Passed', variant: 'success' },
} as const;

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function MarkForm({ courseId, s, onDone }: { courseId: string; s: Submission; onDone: () => void }) {
  const lines = s.rubric.length ? s.rubric : [{ criterion: 'Mark', points: 100 }];
  const [points, setPoints] = useState<string[]>(lines.map(() => ''));
  const [remarks, setRemarks] = useState(s.review?.remarks ?? '');
  const [saving, setSaving] = useState(false);
  const max = lines.reduce((t, l) => t + l.points, 0);
  const total = points.reduce((t, p) => t + (Number(p) || 0), 0);
  const ready = points.every((p, i) => p !== '' && Number(p) >= 0 && Number(p) <= lines[i].points);
  const passes = total * 100 >= max * s.passPct;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await authedFetch(`/api/admin/courses/${courseId}/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: s.studentId, lessonId: s.lessonId, points: points.map(Number), ...(remarks.trim() ? { remarks: remarks.trim() } : {}) }),
    });
    const body = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      toast.error(body.error ?? 'Could not save the mark');
      return;
    }
    toast.success(body.complete ? `${s.studentName} passed and finished the course` : body.passed ? `${s.studentName} passed` : 'Sent back for changes');
    onDone();
  }

  return (
    <form onSubmit={save} className="mt-4 space-y-3 border-t border-border pt-4">
      {lines.map((l, i) => (
        <label key={l.criterion} className="flex items-center justify-between gap-4 text-sm">
          <span>{l.criterion}</span>
          <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
            <input
              type="number"
              min={0}
              max={l.points}
              step={1}
              required
              value={points[i]}
              onChange={(e) => setPoints((all) => all.map((p, j) => (j === i ? e.target.value : p)))}
              className="h-10 w-20 rounded-lg border border-input bg-background px-3 text-right text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            of {l.points}
          </span>
        </label>
      ))}
      <label className="block text-sm">
        <span className="mb-1 block">Feedback for the learner</span>
        <textarea
          rows={3}
          maxLength={2000}
          required={ready && !passes}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="What works, and what to change"
          className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={!ready || saving}>
          {saving && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />} {ready && !passes ? 'Ask for changes' : 'Save mark'}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {total} of {max}. A pass is {s.passPct}%.
        </p>
      </div>
    </form>
  );
}

/** Projects learners sent in, with the ones waiting for a mark first. */
export function ProjectsTab({ courseId }: { courseId: string }) {
  const [items, setItems] = useState<Submission[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await authedFetch(`/api/admin/courses/${courseId}/submissions`);
    setFailed(!res.ok);
    setItems(res.ok ? (await res.json()).submissions : []);
  }, [courseId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  if (!items) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (failed) return <p role="alert" className="text-sm text-destructive">Could not load the projects. <button onClick={() => void load()} className="font-semibold underline">Try again</button></p>;
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-8 text-center">
        <FileCheck2 className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No projects sent in yet. They appear here when a learner sends a link for marking.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((s) => {
        const key = `${s.studentId}:${s.lessonId}`;
        return (
          <li key={key} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
                  {s.studentName} <Badge variant={STATE[s.state].variant}>{STATE[s.state].label}</Badge>
                </p>
                <p className="mt-1 text-sm text-foreground">{s.lessonTitle}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {s.moduleTitle}{s.submittedAt && `, sent ${day(s.submittedAt)}`}
                </p>
                {s.review && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Marked {s.review.score} of {s.review.maxScore} by {s.review.by} on {day(s.review.at)}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {s.url && (
                  <Button asChild size="sm" variant="outline">
                    <a href={s.url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /> Open work</a>
                  </Button>
                )}
                <Button size="sm" variant={openKey === key ? 'default' : 'outline'} aria-expanded={openKey === key} onClick={() => setOpenKey(openKey === key ? null : key)}>
                  {s.review ? 'Mark again' : 'Mark'}
                </Button>
              </div>
            </div>
            {openKey === key && <MarkForm courseId={courseId} s={s} onDone={() => { setOpenKey(null); void load(); }} />}
          </li>
        );
      })}
    </ul>
  );
}
