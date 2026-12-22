'use client';

import { GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/lib/store/auth-store';
import Link from 'next/link';

export interface LearnerOption {
  id: string;
  name: string;
  enrolled: boolean;
}

interface Props {
  courseId: string;
  courseName: string;
  signedIn: boolean;
  /** More than one learner may open the course with this account: a guardian picks the child. */
  options: LearnerOption[];
  message?: string | null;
  hasPreview: boolean;
  onPick: (studentId: string) => void;
  onPreview: () => void;
}

/** Shown before the course opens: sign in, or choose which child is learning. */
export function LearnGate({ courseId, courseName, signedIn, options, message, hasPreview, onPick, onPreview }: Props) {
  const login = useAuthStore((s) => s.login);
  return (
    <main className="min-h-screen bg-background px-4 pb-16 pt-28">
      <div className="mx-auto max-w-lg space-y-6">
        <header className="space-y-3">
          <GraduationCap aria-hidden="true" className="h-9 w-9 text-primary" />
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground text-balance">{courseName}</h1>
        </header>

        {message && <p role="alert" className="rounded-lg border border-border bg-muted/40 p-3.5 text-sm">{message}</p>}

        {options.length > 1 ? (
          <section className="space-y-3">
            <h2 className="text-base font-semibold">Who is learning?</h2>
            <ul className="space-y-2">
              {options.map((o) => (
                <li key={o.id}>
                  <Button variant="outline" size="lg" className="w-full justify-between" onClick={() => onPick(o.id)}>
                    {o.name}
                    {!o.enrolled && <span className="text-xs font-normal text-muted-foreground">Not on this course yet</span>}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : !signedIn ? (
          <section className="space-y-3">
            <p className="text-base leading-relaxed text-muted-foreground">
              Sign in with the account we sent you after you enrolled. Your progress, labs and certificates are saved to it.
            </p>
            <Button size="lg" className="w-full" onClick={() => login(`/digitika/${courseId}/learn`, 'student')}>Sign in</Button>
            <p className="text-sm text-muted-foreground">
              Parent or guardian without an account? <Link href="/digitika/parent" className="font-semibold text-primary underline underline-offset-2">Get a one-time code</Link>, then open the course from your child&apos;s page.
            </p>
          </section>
        ) : (
          <p className="text-base leading-relaxed text-muted-foreground">
            This account is not on the course. If you enrolled with another email, sign in with that one, or{' '}
            <a href="/contact" className="font-semibold text-primary underline underline-offset-2">ask us for help</a>.
          </p>
        )}

        <div className="flex flex-wrap gap-3 border-t border-border pt-5">
          {hasPreview && <Button variant="secondary" onClick={onPreview}>Look at the free lessons</Button>}
          <a href={`/digitika/${courseId}`} className="inline-flex items-center text-sm font-semibold text-primary underline underline-offset-2">About this course</a>
        </div>
      </div>
    </main>
  );
}
