'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, ChevronRight, List, Loader2, Lock, Wifi, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/lib/store/auth-store';
import { cn } from '@/lib/utils';
import { Discussion } from './learn/Discussion';
import { LearnError, learnFetch, studentApi } from './learn/learn-api';
import { LearnGate, type LearnerOption } from './learn/LearnGate';
import { LessonList } from './learn/LessonList';
import { LessonView } from './learn/LessonView';
import { NextInPath } from './learn/NextInPath';
import { timeAgo, type CourseContent, type LessonBody, type OutlineLesson } from './learn/types';

type Panel = 'lesson' | 'announcements' | 'discussion';
interface Announcement { id: string; title: string; body: string; createdAt: string }

const DATA_SAVER_KEY = 'digitika-data-saver';
const LINK = 'font-semibold underline underline-offset-2';

/** The first lesson still to do, else the first one open to this learner. */
function resumeLesson(lessons: OutlineLesson[]): string | null {
  return (lessons.find((l) => !l.locked && !l.completedAt) ?? lessons.find((l) => !l.locked))?.id ?? null;
}

function queryParam(name: string): string | null {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name);
}

export function LearnClient({ courseId, courseName, hasPreview }: { courseId: string; courseName: string; hasPreview: boolean }) {
  const ready = useAuthStore((s) => s.ready);
  // Signing in on this page starts over with that account. The id, not the token: a token is renewed mid-lesson.
  const accountId = useAuthStore((s) => s.user?.id);
  const [phase, setPhase] = useState<'loading' | 'gate' | 'open'>('loading');
  const [signedIn, setSignedIn] = useState(false);
  const [options, setOptions] = useState<LearnerOption[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  // null while looking at the free lessons without an account, and in the staff preview.
  const [studentId, setStudentId] = useState<string | null>(null);
  const [staffView, setStaffView] = useState(false);
  const [data, setData] = useState<CourseContent | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lesson, setLesson] = useState<LessonBody | null>(null);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>('lesson');
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [listOpen, setListOpen] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [issuing, setIssuing] = useState(false);

  const lessons = useMemo(() => data?.modules.flatMap((m) => m.lessons) ?? [], [data]);
  const preview = `/api/courses/${encodeURIComponent(courseId)}/preview`;

  const staffPreview = `/api/admin/courses/${encodeURIComponent(courseId)}/preview`;

  const loadOutline = useCallback(
    (sid: string | null, staff: boolean) => learnFetch<CourseContent>(sid ? studentApi(sid, `courses/${courseId}/content`) : staff ? staffPreview : preview),
    [courseId, preview, staffPreview]
  );
  const loadLesson = useCallback(
    (sid: string | null, id: string, staff: boolean) =>
      learnFetch<LessonBody>(sid ? studentApi(sid, `lessons/${id}`) : `${staff ? staffPreview : preview}?lesson=${encodeURIComponent(id)}`),
    [preview, staffPreview]
  );

  const open = useCallback(
    async (sid: string | null, staff = false) => {
      try {
        const outline = await loadOutline(sid, staff);
        const all = outline.modules.flatMap((m) => m.lessons);
        const wanted = queryParam('lesson');
        setStudentId(sid);
        setStaffView(staff);
        setData(outline);
        setMessage(null);
        setActiveId(all.some((l) => l.id === wanted && !l.locked) ? wanted : resumeLesson(all));
        setPhase('open');
        if (sid) {
          learnFetch<{ announcements: Announcement[] }>(studentApi(sid, `courses/${courseId}/announcements`))
            .then((r) => setAnnouncements(r.announcements))
            .catch(() => {});
        }
      } catch (err) {
        setMessage(err instanceof LearnError ? err.message : 'Could not open the course. Please try again.');
        setPhase('gate');
      }
    },
    [courseId, loadOutline]
  );

  // Who may open this course with the current account.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      try {
        const { learners } = await learnFetch<{ learners: LearnerOption[] }>(`/api/students/learners?courseId=${encodeURIComponent(courseId)}`);
        if (cancelled) return;
        // The editor's "View as learner" button: staff read the course without any learner.
        if (queryParam('view') === 'staff') return void (await open(null, true));
        setSignedIn(true);
        setOptions(learners);
        const enrolled = learners.filter((l) => l.enrolled);
        // Staff come from the Classroom with the learner in the address.
        const only = queryParam('student') ?? (enrolled.length === 1 ? enrolled[0].id : learners.length === 1 ? learners[0].id : null);
        if (only) await open(only);
        else setPhase('gate');
      } catch (err) {
        if (cancelled) return;
        if (err instanceof LearnError && err.status !== 401) setMessage(err.message);
        setPhase('gate');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, accountId, courseId, open]);

  useEffect(() => {
    void Promise.resolve().then(() => setDataSaver(window.localStorage.getItem(DATA_SAVER_KEY) === '1'));
  }, []);

  useEffect(() => {
    if (phase !== 'open' || !activeId) return;
    let cancelled = false;
    loadLesson(studentId, activeId, staffView)
      .then((body) => {
        if (cancelled) return;
        setLesson(body);
        setLessonError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setLessonError(err instanceof LearnError ? err.message : 'Could not open this lesson.');
      });
    return () => {
      cancelled = true;
    };
  }, [phase, studentId, staffView, activeId, loadLesson]);

  function openLesson(id: string) {
    setPanel('lesson');
    setListOpen(false);
    if (id !== activeId) {
      setLesson(null);
      setLessonError(null);
      setActiveId(id);
      const url = new URL(window.location.href);
      url.searchParams.set('lesson', id);
      window.history.replaceState(window.history.state, '', url);
    }
    window.scrollTo({ top: 0 });
  }

  const refresh = useCallback(async () => {
    if (!activeId) return;
    const [outline, body] = await Promise.all([loadOutline(studentId, staffView), loadLesson(studentId, activeId, staffView)]);
    setData(outline);
    setLesson(body);
  }, [studentId, staffView, activeId, loadOutline, loadLesson]);

  function toggleDataSaver() {
    const next = !dataSaver;
    setDataSaver(next);
    window.localStorage.setItem(DATA_SAVER_KEY, next ? '1' : '0');
  }

  async function issueCertificate() {
    if (!studentId) return;
    setIssuing(true);
    try {
      await learnFetch(studentApi(studentId, `courses/${courseId}/certificate`), { method: 'POST' });
      await refresh();
    } catch (err) {
      setMessage(err instanceof LearnError ? err.message : 'Could not issue the certificate. Please try again.');
    } finally {
      setIssuing(false);
    }
  }

  if (phase === 'gate') {
    return (
      <LearnGate
        courseId={courseId}
        courseName={courseName}
        signedIn={signedIn}
        options={options}
        message={message}
        hasPreview={hasPreview}
        onPick={(id) => void open(id)}
        onPreview={() => void open(null)}
      />
    );
  }
  if (phase === 'loading' || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center gap-3">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-primary" />
        <span className="text-sm text-muted-foreground">Loading your course…</span>
      </main>
    );
  }

  const index = lessons.findIndex((l) => l.id === activeId);
  const readOnly = data.viewer === 'staff';
  const badges = data.badges ?? [];
  const tabs: { key: Panel; label: string }[] = studentId
    ? [
        { key: 'lesson', label: 'Lessons' },
        { key: 'discussion', label: 'Questions' },
        { key: 'announcements', label: announcements.length ? `Updates (${announcements.length})` : 'Updates' },
      ]
    : [];

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 pb-16 pt-24 sm:px-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <h1 className="min-w-0 text-lg font-bold leading-tight text-foreground">{courseName}</h1>
              <button
                onClick={toggleDataSaver}
                title={dataSaver ? 'Data saver is on: videos load only when you tap them' : 'Turn on data saver for slower connections'}
                aria-pressed={dataSaver}
                className={cn(
                  'flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors',
                  dataSaver ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                {dataSaver ? <WifiOff aria-hidden="true" className="h-3 w-3" /> : <Wifi aria-hidden="true" className="h-3 w-3" />}
                Data saver
              </button>
            </div>

            {data.learner && data.viewer !== 'learner' && (
              <p className="mt-1 text-sm text-muted-foreground">
                {readOnly ? `Viewing ${data.learner.name}'s course (read only)` : `Learning as ${data.learner.name}`}
              </p>
            )}

            {staffView && (
              <p className="mt-3 rounded-lg border border-border bg-muted/40 p-3 text-sm text-foreground">
                You see this course as a learner does. Labs work, but nothing is saved.{' '}
                <a href={`/admin/content?course=${encodeURIComponent(courseId)}`} className={LINK}>Back to the editor</a>
              </p>
            )}

            {studentId && (
              <div className="mt-3">
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-semibold text-foreground">{data.progressPct}% complete</span>
                  <span className="text-muted-foreground">{data.completedLessons} of {data.totalLessons} lessons</span>
                </div>
                <div role="progressbar" aria-label="Course progress" aria-valuenow={data.progressPct} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${data.progressPct}%` }} />
                </div>
              </div>
            )}

            {badges.length > 0 && (
              <ul aria-label="Your badges" className="mt-3 flex flex-wrap gap-1.5">
                {badges.map((b) => (
                  <li key={b.verifyToken}>
                    <a
                      href={`/badges/${b.verifyToken}`}
                      title={b.name}
                      aria-label={b.name}
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-full border text-lg',
                        b.kind === 'session' ? 'border-border bg-muted/50' : 'border-amber-400 bg-amber-50 dark:bg-amber-950/40'
                      )}
                    >
                      <span aria-hidden>{b.emoji ?? '🏅'}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}

            {!data.hasAccess && (
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
                <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                {data.levelLock ? (
                  <span>
                    This level opens when you earn your certificate for{' '}
                    <a href={`/digitika/${data.levelLock.previous?.id ?? ''}/learn`} className={LINK}>{data.levelLock.previous?.name ?? 'the previous level'}</a>.
                  </span>
                ) : (
                  <span>
                    You are looking at the free lessons. <a href={`/digitika/${courseId}`} className={LINK}>Enrol to open the whole course</a>.
                  </span>
                )}
              </p>
            )}

            {studentId && (data.progressPct === 100 || data.certificate) && (
              <div className="mt-3 space-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">
                <p className="flex items-center gap-1.5 font-semibold"><Award aria-hidden="true" className="h-4 w-4" /> Course complete</p>
                {data.certificate ? (
                  <a href={data.certificate.url} className={cn(LINK, 'inline-flex items-center gap-1')}>
                    View your certificate <ChevronRight aria-hidden="true" className="h-3 w-3" />
                  </a>
                ) : data.externalProvider ? (
                  <p>
                    {data.externalProvider.name} issues your certificate
                    {data.externalProvider.lmsUrl && <> on <a href={data.externalProvider.lmsUrl} target="_blank" rel="noreferrer" className={LINK}>its learner portal</a></>}. Once you earn it, your instructor adds the link here.
                  </p>
                ) : (
                  !readOnly && (
                    <Button size="sm" disabled={issuing} onClick={issueCertificate}>
                      {issuing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />} Get certificate
                    </Button>
                  )
                )}
              </div>
            )}
            {data.paths && data.paths.length > 0 && <NextInPath paths={data.paths} />}
          </div>

          {tabs.length > 0 && (
            <div className="flex gap-1 rounded-lg border border-border bg-card p-1">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setPanel(t.key)}
                  aria-pressed={panel === t.key}
                  className={cn(
                    'flex-1 rounded-md px-2 py-2 text-sm font-semibold transition-colors',
                    panel === t.key ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <Button variant="outline" className="w-full lg:hidden" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}>
            <List aria-hidden="true" className="h-4 w-4" /> {listOpen ? 'Hide lessons' : 'Show all lessons'}
          </Button>
          <div className={cn(!listOpen && 'hidden lg:block')}>
            <LessonList modules={data.modules} activeId={activeId} onOpen={openLesson} />
          </div>
        </aside>

        <section className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-7">
          {message && <p role="alert" className="mb-4 text-sm text-destructive">{message}</p>}
          {panel === 'discussion' && studentId ? (
            <Discussion studentId={studentId} courseId={courseId} canPost={data.hasAccess && !readOnly} />
          ) : panel === 'announcements' ? (
            <div className="space-y-5">
              <h2 className="text-2xl font-bold text-foreground">Updates</h2>
              {announcements.length === 0 && <p className="text-sm text-muted-foreground">No updates from your instructors yet.</p>}
              {announcements.map((a) => (
                <article key={a.id} className="border-t border-border pt-4">
                  <h3 className="font-bold text-foreground">{a.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{a.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{timeAgo(a.createdAt)}</p>
                </article>
              ))}
            </div>
          ) : lessonError ? (
            <p role="alert" className="text-sm text-destructive">{lessonError}</p>
          ) : !activeId ? (
            <p className="text-sm text-muted-foreground">
              {lessons.length === 0 ? 'Lessons for this course are on their way.' : 'There are no free lessons for this course yet.'}
            </p>
          ) : !lesson || lesson.id !== activeId ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Opening the lesson…
            </p>
          ) : (
            <LessonView
              key={`${studentId}-${lesson.id}`}
              studentId={studentId}
              readOnly={readOnly}
              dataSaver={dataSaver}
              lesson={lesson}
              outline={lessons[index]}
              previous={lessons[index - 1] ?? null}
              next={lessons[index + 1] ?? null}
              onOpen={openLesson}
              onChanged={refresh}
            />
          )}
        </section>
      </div>
    </main>
  );
}
