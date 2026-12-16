'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LearnError, learnFetch, studentApi } from './learn-api';
import { timeAgo, type LessonBody } from './types';

const STATUS: Record<string, string> = {
  waiting: 'Sent. Your instructor will mark it.',
  passed: 'Passed.',
  changes: 'Your instructor asked for changes. Update your work and send the link again.',
};

interface Props {
  studentId: string | null;
  lesson: LessonBody;
  readOnly: boolean;
  onSubmitted: () => void;
}

/** The link to a learner's project, its marking guide and the instructor's mark. */
export function ProjectBox({ studentId, lesson, readOnly, onSubmitted }: Props) {
  const lab = lesson.lab;
  const { review, reviewState, submittedAt } = lesson.work;
  const [url, setUrl] = useState(lesson.work.submissionUrl ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!lab?.submission || lab.submission === 'none') return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) return;
    setBusy(true);
    setError(null);
    try {
      await learnFetch(studentApi(studentId, `lessons/${lesson.id}/work`), { method: 'PUT', body: { submissionUrl: url.trim() } });
      onSubmitted();
    } catch (err) {
      setError(err instanceof LearnError ? err.message : 'Could not send your link. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-muted/20 p-4 sm:p-5">
      <h3 className="text-base font-bold text-foreground">{lab.reviewed ? 'Send your project for marking' : 'Link to your work'}</h3>
      {lab.rubric && lab.rubric.length > 0 && (
        <table className="w-full text-sm">
          <caption className="mb-1 text-left text-muted-foreground">How it is marked</caption>
          <tbody>
            {lab.rubric.map((r) => (
              <tr key={r.criterion} className="border-t border-border">
                <td className="py-1.5 pr-3">{r.criterion}</td>
                <td className="py-1.5 text-right tabular-nums">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {STATUS[reviewState] && (
        <p className="text-sm font-semibold text-foreground">
          {STATUS[reviewState]}
          {submittedAt && reviewState === 'waiting' && <span className="font-normal text-muted-foreground"> Sent {timeAgo(submittedAt)}.</span>}
        </p>
      )}
      {review && (
        <div className="text-sm">
          <p>Mark: {review.score} out of {review.maxScore}</p>
          {review.remarks && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{review.remarks}</p>}
        </div>
      )}
      {studentId && !readOnly && reviewState !== 'passed' && (
        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Link to your work</span>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/your-name/project"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
            {submittedAt ? 'Update link' : 'Send'}
          </Button>
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        Use a link your instructor can open: GitHub, Google Drive, Figma or a live site. Do not put passwords or customers&apos; details in your work.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  );
}
