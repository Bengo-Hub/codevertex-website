'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, GraduationCap, MessagesSquare, School, Award, FileWarning, FileCheck2 } from 'lucide-react';
import { StatCard } from './StatCard';
import { authedFetch } from '@/lib/auth/authed-fetch';

interface TeachingCourse {
  id: string;
  name: string;
  categoryId: string;
  learners: number;
  lessons: number;
  avgProgressPct: number | null;
  unansweredQuestions: number;
  projectsToMark: number;
}

interface TeachingStats {
  totals: { courses: number; teaching: number; learners: number; unansweredQuestions: number; projectsToMark: number; withoutContent: number };
  courses: TeachingCourse[];
  recentBadges: { id: string; name: string; emoji: string | null; kind: string; studentName: string; courseName: string; issuedAt: string; verifyToken: string }[];
}

/**
 * The teaching section of the role-based dashboard (classroom.view): every active course with its
 * learners, progress and unanswered questions, linking straight into Classroom and Course Content.
 * Courses with no learners yet are listed too, so a new level (Scratch Level 2 or 3) is visible
 * to its instructor before anyone enrolls.
 */
export function TeachingDashboard({ canEditContent }: { canEditContent: boolean }) {
  const [data, setData] = useState<TeachingStats | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    authedFetch('/api/admin/dashboard/teaching')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`teaching dashboard ${r.status}`))))
      .then(setData)
      .catch((err) => {
        console.error(err);
        setFailed(true);
      });
  }, []);

  if (failed) return <p className="text-sm text-muted-foreground">The teaching figures could not be loaded. Refresh to try again.</p>;
  if (!data) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-muted/30 animate-pulse" />
        ))}
      </div>
    );
  }

  // Courses with learners first, then the rest (new levels, courses not yet started).
  const sorted = [...data.courses].sort((a, b) => Number(b.learners > 0) - Number(a.learners > 0));
  const visible = showAll ? sorted : sorted.filter((c) => c.learners > 0 || c.unansweredQuestions > 0 || c.projectsToMark > 0).slice(0, 12);
  const list = visible.length > 0 ? visible : sorted.slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Courses with learners" value={data.totals.teaching} sub={`${data.totals.courses} active courses`} icon={School} color="text-primary" />
        <StatCard label="Learners" value={data.totals.learners} sub="Enrolled and paid" icon={GraduationCap} color="text-blue-500" />
        <StatCard label="Unanswered questions" value={data.totals.unansweredQuestions} sub="In Classroom Q&A" icon={MessagesSquare} color="text-amber-500" />
        <StatCard label="Projects to mark" value={data.totals.projectsToMark} sub="In Classroom projects" icon={FileCheck2} color="text-emerald-600" />
        <StatCard label="Courses without lessons" value={data.totals.withoutContent} sub="Need content" icon={FileWarning} color="text-muted-foreground" />
      </div>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border">
          <p className="text-sm font-semibold">Courses</p>
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs text-primary hover:underline">
            {showAll ? 'Show courses in progress' : `Show all ${data.courses.length} courses`}
          </button>
        </div>
        <ul className="divide-y divide-border">
          {list.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.learners} learner{c.learners === 1 ? '' : 's'} · {c.lessons} lesson{c.lessons === 1 ? '' : 's'}
                  {c.unansweredQuestions > 0 && <span className="text-amber-600"> · {c.unansweredQuestions} unanswered</span>}
                  {c.projectsToMark > 0 && <span className="text-emerald-700 dark:text-emerald-400"> · {c.projectsToMark} to mark</span>}
                </p>
              </div>
              <div className="w-32">
                {c.avgProgressPct === null ? (
                  <span className="text-xs text-muted-foreground">No learners yet</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${c.avgProgressPct}%` }} />
                    </div>
                    <span className="text-xs tabular-nums text-muted-foreground">{c.avgProgressPct}%</span>
                  </div>
                )}
              </div>
              <div className="flex gap-1.5">
                <Link href={`/admin/classroom?course=${encodeURIComponent(c.id)}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
                  <School className="h-3 w-3" /> Classroom
                </Link>
                {canEditContent && (
                  <Link href={`/admin/content?course=${encodeURIComponent(c.id)}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
                    <BookOpen className="h-3 w-3" /> Content
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {data.recentBadges.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-4">
          <p className="flex items-center gap-2 text-sm font-semibold mb-3"><Award className="h-4 w-4 text-primary" /> Recent badges</p>
          <ul className="space-y-1.5">
            {data.recentBadges.map((b) => (
              <li key={b.id} className="text-sm flex flex-wrap items-baseline gap-x-1.5">
                <span aria-hidden>{b.emoji ?? '🏅'}</span>
                <a href={`/badges/${b.verifyToken}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">{b.name}</a>
                <span className="text-xs text-muted-foreground">
                  {b.studentName} · {b.courseName} · {new Date(b.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
