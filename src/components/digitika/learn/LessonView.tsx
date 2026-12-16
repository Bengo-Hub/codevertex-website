'use client';

import { useCallback, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Loader2, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LabFrame, type FrameLesson } from './LabFrame';
import { LearnError, learnFetch, studentApi } from './learn-api';
import { ProjectBox } from './ProjectBox';
import { QuizView } from './QuizView';
import { unsentDraft, useLessonWork, type Draft, type SaveState } from './use-lesson-work';
import { formatDuration, type LessonBody, type OutlineLesson } from './types';

interface Props {
  studentId: string | null;
  readOnly: boolean;
  dataSaver: boolean;
  lesson: LessonBody;
  outline: OutlineLesson;
  previous: OutlineLesson | null;
  next: OutlineLesson | null;
  onOpen: (lessonId: string) => void;
  /** Progress changed: reload the outline and this lesson. */
  onChanged: () => Promise<void>;
}

const SAVE_TEXT: Record<SaveState, string> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Saved',
  offline: 'Not saved yet. Your work is kept on this device and we will try again when you are online.',
  'signed-out': 'Your sign-in ended. Your work is kept on this device. Reload the page and sign in to save it.',
  'too-large': 'This work is too large to save. Copy it to a file on your computer.',
};

function VideoPlayer({ lesson, dataSaver }: { lesson: LessonBody; dataSaver: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (!lesson.videoUrl) return null;
  if (!loaded) {
    return (
      <button
        onClick={() => setLoaded(true)}
        className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg bg-neutral-900 text-white/90 transition-colors hover:bg-neutral-800"
      >
        <PlayCircle aria-hidden="true" className="h-12 w-12" />
        <span className="text-sm font-semibold">
          {dataSaver ? `Tap to load video (data saver on${lesson.videoUrlSd ? ', lower quality' : ''})` : 'Tap to play'}
        </span>
      </button>
    );
  }
  return (
    <video controls autoPlay preload="metadata" className="aspect-video w-full rounded-lg bg-black" src={(dataSaver && lesson.videoUrlSd) || lesson.videoUrl} />
  );
}

/** Mounted once per lesson (the parent sets the lesson id as its key). */
export function LessonView({ studentId, readOnly, dataSaver, lesson, outline, previous, next, onOpen, onChanged }: Props) {
  const writer = readOnly ? null : studentId;
  // Work left on this device by a failed save is newer than what the server has.
  const [start] = useState<{ draft: Draft; unsent: boolean }>(() => {
    const unsent = writer ? unsentDraft(writer, lesson.id) : null;
    return { draft: unsent ?? { store: lesson.work.store, stepsDone: lesson.work.stepsDone }, unsent: Boolean(unsent) };
  });
  const { state: saveState, change, flush, current } = useLessonWork(writer, lesson.id, start.draft, start.unsent);
  const [stepsDone, setStepsDone] = useState(start.draft.stepsDone ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSave = useCallback(
    (key: string, value: string | null) =>
      change((d) => {
        const store = { ...d.store };
        if (value === null) delete store[key];
        else store[key] = value;
        return { ...d, store };
      }),
    [change]
  );
  const onProgress = useCallback(
    (done: number, total: number) => {
      if (total === 0) return;
      setStepsDone(done);
      if (done !== (current().stepsDone ?? 0)) change((d) => ({ ...d, stepsDone: done }));
    },
    [change, current]
  );
  const currentStore = useCallback(() => current().store, [current]);

  const frame: FrameLesson | null = useMemo(
    () =>
      lesson.format === 'html' && lesson.content
        ? {
            title: lesson.title,
            html: lesson.content,
            page: lesson.kit?.page ?? lesson.id,
            kit: lesson.kit?.js ?? null,
            css: lesson.kit?.css ?? [],
            files: lesson.kit?.files ?? {},
            script: lesson.kit?.script ?? null,
          }
        : null,
    [lesson]
  );

  async function complete() {
    if (!writer) return;
    setBusy(true);
    setError(null);
    try {
      await flush();
      await learnFetch(studentApi(writer, `lessons/${lesson.id}/complete`), { method: 'POST', body: { completed: true } });
      await onChanged();
      if (next && !next.locked) onOpen(next.id);
    } catch (err) {
      setError(err instanceof LearnError ? err.message : 'Could not save your progress. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const isQuiz = lesson.type === 'QUIZ' && Boolean(lesson.quiz);
  const stepsTotal = lesson.type === 'LAB' ? (lesson.lab?.steps ?? 0) : 0;
  const stepsLeft = Math.max(stepsTotal - stepsDone, 0);
  const canComplete = writer && !isQuiz && !lesson.completedAt && !lesson.lab?.reviewed;
  const details = [outline.label, formatDuration(outline.durationSec), stepsTotal > 0 ? `${stepsDone} of ${stepsTotal} steps done` : null].filter(Boolean).join(' · ');

  return (
    <article className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold leading-tight text-foreground text-balance">{lesson.title}</h2>
        {details && <p className="mt-1.5 text-sm text-muted-foreground">{details}</p>}
      </header>

      <VideoPlayer lesson={lesson} dataSaver={dataSaver} />

      {frame ? (
        <LabFrame lesson={frame} readOnly={!writer} onSave={onSave} onProgress={onProgress} currentStore={currentStore} />
      ) : (
        lesson.content && (
          <div className="prose prose-sm max-w-none leading-relaxed text-foreground/90 sm:prose-base dark:prose-invert prose-headings:text-foreground prose-li:my-0.5">
            {/* Markdown without raw HTML (react-markdown escapes it), so author text cannot inject markup. */}
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{lesson.content}</ReactMarkdown>
          </div>
        )
      )}

      {lesson.resourceUrl && (
        <a
          href={lesson.resourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2.5 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm font-semibold transition-colors hover:bg-muted/60"
        >
          <Download aria-hidden="true" className="h-4 w-4 text-primary" /> {lesson.resourceName ?? 'Download resource'}
        </a>
      )}

      {isQuiz && <QuizView studentId={studentId} lesson={lesson} readOnly={readOnly} onPassed={() => void onChanged()} />}
      {lesson.type === 'LAB' && <ProjectBox studentId={studentId} lesson={lesson} readOnly={readOnly} onSubmitted={() => void onChanged()} />}

      {lesson.sources.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Sources</summary>
          <ul className="mt-2 space-y-1">
            {lesson.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{s.title}</a> (checked {s.checkedOn})
              </li>
            ))}
          </ul>
        </details>
      )}

      <footer className="space-y-3 border-t border-border pt-4">
        <p aria-live="polite" className="min-h-5 text-xs text-muted-foreground">{SAVE_TEXT[saveState]}</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" disabled={!previous || previous.locked} onClick={() => previous && onOpen(previous.id)}>
            <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Previous
          </Button>
          <span className="flex-1" />
          {lesson.completedAt && (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> Done
            </span>
          )}
          {canComplete ? (
            <Button onClick={complete} disabled={busy || stepsLeft > 0}>
              {busy && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
              {stepsLeft > 0 ? `${stepsLeft} step${stepsLeft === 1 ? '' : 's'} left` : next ? 'Done, next lesson' : 'Mark as done'}
            </Button>
          ) : (
            next && (
              <Button variant="outline" disabled={next.locked} onClick={() => onOpen(next.id)}>
                Next <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            )
          )}
        </div>
      </footer>
    </article>
  );
}
