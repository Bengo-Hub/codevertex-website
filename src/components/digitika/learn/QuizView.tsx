'use client';

import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LearnError, learnFetch, studentApi } from './learn-api';
import type { LessonBody, QuizResult } from './types';

interface Props {
  studentId: string | null;
  lesson: LessonBody;
  readOnly: boolean;
  onPassed: () => void;
}

export function QuizView({ studentId, lesson, readOnly, onPassed }: Props) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const quiz = lesson.quiz;
  if (!quiz) return null;
  const answered = Object.keys(answers).length;
  const total = quiz.questions.length;

  async function submit() {
    if (!quiz || !studentId) return;
    setBusy(true);
    setError(null);
    try {
      const json = await learnFetch<QuizResult>(studentApi(studentId, `lessons/${lesson.id}/quiz-attempt`), {
        method: 'POST',
        body: { answers: quiz.questions.map((_, i) => answers[i]) },
      });
      setResult(json);
      if (json.passed) onPassed();
    } catch (err) {
      setError(err instanceof LearnError ? err.message : 'Could not mark the quiz. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {total} questions. You need {quiz.passingScore}% to pass, and you may try again as often as you like.
        {lesson.completedAt && !result && ' You have already passed this quiz.'}
      </p>
      {quiz.questions.map((q, qi) => {
        const key = showKey ? lesson.answerKey?.[qi] : undefined;
        const review = result?.review?.[qi] ?? (key && { ...key, correct: answers[qi] === key.correctIndex });
        return (
          <fieldset key={q.id} disabled={Boolean(result)} className="min-w-0">
            <legend className="mb-2.5 text-sm font-bold text-foreground">{qi + 1}. {q.prompt}</legend>
            <div className="space-y-1.5">
              {q.options.map((opt, oi) => {
                const chosen = answers[qi] === oi;
                const right = Boolean(review) && (review?.correctIndex === oi || (chosen && review?.correct));
                return (
                  <label
                    key={oi}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm transition-colors',
                      !result && 'cursor-pointer hover:bg-muted/40',
                      right
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : chosen && review
                          ? 'border-destructive/50 bg-destructive/10'
                          : chosen
                            ? 'border-primary bg-primary/5'
                            : 'border-border'
                    )}
                  >
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      checked={chosen}
                      onChange={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                      className="accent-primary"
                    />
                    <span className="min-w-0 flex-1 break-words">{opt}</span>
                    {chosen && review &&
                      (review.correct ? (
                        <CheckCircle2 aria-label="Correct" className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle aria-label="Not correct" className="h-4 w-4 shrink-0 text-destructive" />
                      ))}
                  </label>
                );
              })}
            </div>
            {review?.why && <p className="mt-2 text-sm text-muted-foreground">{review.why}</p>}
          </fieldset>
        );
      })}
      <div aria-live="polite" className="space-y-3">
        {result && (
          <p
            className={cn(
              'flex items-center gap-2 rounded-lg border p-3.5 text-sm font-semibold',
              result.passed
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-destructive/20 bg-destructive/10 text-destructive'
            )}
          >
            {result.passed ? <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" /> : <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />}
            You scored {result.scorePct}%.{' '}
            {result.passed ? 'Passed, well done.' : `You need ${result.passingScore}%. Go back over the questions marked in red, then try again.`}
          </p>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      {lesson.answerKey ? (
        <Button variant="outline" aria-pressed={showKey} onClick={() => setShowKey((s) => !s)}>{showKey ? 'Hide the answers' : 'Show the answers'}</Button>
      ) : result ? (
        <Button variant="outline" onClick={() => { setResult(null); setAnswers({}); }}>Try again</Button>
      ) : studentId && !readOnly ? (
        <Button onClick={submit} disabled={busy || answered < total}>
          {busy && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          {answered < total ? `${answered} of ${total} answered` : 'Submit quiz'}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">
          {readOnly ? 'You are viewing this course as staff, so quizzes cannot be submitted.' : 'Sign in to submit this quiz.'}
        </p>
      )}
    </div>
  );
}
