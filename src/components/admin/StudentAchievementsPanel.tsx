'use client';

import { useCallback, useEffect, useState } from 'react';
import { Award, BadgeCheck, ClipboardCheck, ExternalLink, GraduationCap, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/auth/authed-fetch';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { courseBadges, shouldNotify, type BadgeDef } from '@/lib/badge-rules';
import { seriesOf } from '@/lib/course-series';
import { externalProviderOf, type ExternalProvider } from '@/lib/external-provider';
import { useAuthStore } from '@/lib/store/auth-store';
import { digitikaPerm, hasBypassRole, hasDigitikaPermission } from '@/lib/digitika-rbac-catalog';

// One learner's record for one course, inside Classroom > Grades: badges, offline tests and
// the certificate. Every action goes through /api/admin/students/[id]/achievements, so the
// notices (level badge, project badge, certificate) go out the moment the action is saved.

interface Award {
  id: string;
  courseId: string;
  badgeKey: string;
  name: string;
  kind: string;
  emoji: string | null;
  issuedAt: string;
  revoked: boolean;
  verifyToken: string;
  notifiedAt: string | null;
  awardedBy: string;
}
interface Assessment { id: string; courseId: string; title: string; kind: string; score: number; maxScore: number; assessedOn: string; remarks: string | null }
interface Certificate {
  id: string;
  courseId: string;
  certificateNumber: string;
  issuedAt: string;
  verifyToken: string;
  revoked: boolean;
  externalUrl?: string | null;
  externalProvider?: string | null;
  externalCredentialId?: string | null;
}

const inputCls = 'w-full h-9 text-sm rounded-lg border border-input bg-background px-3 text-foreground focus:outline-none focus:ring-2 focus:ring-ring';
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string) => new Date(d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });

export function StudentAchievementsPanel({
  studentId,
  courseId,
  progressPct,
  onChanged,
}: {
  studentId: string;
  courseId: string;
  progressPct: number;
  onChanged: () => void;
}) {
  const [awards, setAwards] = useState<Award[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [defs, setDefs] = useState<BadgeDef[]>([]);
  const [cfg, setCfg] = useState(courseBadges(null));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const [badgeKey, setBadgeKey] = useState('');
  const [badgeNote, setBadgeNote] = useState('');
  const [badgeDate, setBadgeDate] = useState(today());
  const [badgeNotify, setBadgeNotify] = useState(true);
  const [test, setTest] = useState({ title: '', kind: 'test', score: '', maxScore: '', assessedOn: today(), remarks: '' });
  const [doneOn, setDoneOn] = useState(today());
  const [completeNotify, setCompleteNotify] = useState(true);
  const [seriesLevel, setSeriesLevel] = useState(0);
  // Courses certified on a provider's LMS (ICDL, Cisco): staff paste the earned certificate's link.
  const [provider, setProvider] = useState<ExternalProvider | null>(null);
  const [ext, setExt] = useState({ url: '', credentialId: '', issuedOn: today(), notify: true });
  const user = useAuthStore((s) => s.user);
  const canUnlock =
    hasBypassRole(user?.roles, user?.is_platform_owner, user?.tenant_slug) ||
    hasDigitikaPermission(user?.permissions, digitikaPerm('enrollments', 'manage'));

  const load = useCallback(async () => {
    setLoading(true);
    const [a, c] = await Promise.all([
      authedFetch(`/api/admin/students/${encodeURIComponent(studentId)}/achievements`),
      authedFetch(`/api/admin/courses/${encodeURIComponent(courseId)}`),
    ]);
    if (a.ok) {
      const j = await a.json();
      setAwards(j.badges.filter((b: Award) => b.courseId === courseId));
      setAssessments(j.assessments.filter((x: Assessment) => x.courseId === courseId));
      setCerts(j.certificates.filter((x: Certificate) => x.courseId === courseId && !x.revoked));
    }
    if (c.ok) {
      const course = await c.json();
      const parsed = courseBadges(course.metadata);
      setCfg(parsed);
      setSeriesLevel(seriesOf(course)?.level ?? 0);
      setProvider(externalProviderOf(course.metadata));
      setDefs([...parsed.definitions, ...(parsed.levelBadge ? [{ ...parsed.levelBadge, kind: 'level' as const }] : [])]);
    }
    setLoading(false);
  }, [studentId, courseId]);

  // Deferred a tick so the effect body itself sets no state (same as CareerPathsPanel)
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function act(key: string, body: Record<string, unknown>, ok: string) {
    setBusy(key);
    const res = await authedFetch(`/api/admin/students/${encodeURIComponent(studentId)}/achievements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, ...body }),
    });
    setBusy(null);
    if (res.ok) {
      toast.success(ok);
      await load();
      onChanged();
      return true;
    }
    const j = await res.json().catch(() => ({}));
    const issue = j?.issues?.[0];
    toast.error(issue ? `${issue.path?.join('.')}: ${issue.message}` : j?.error ?? 'Failed');
    return false;
  }

  if (loading) return <p className="text-sm text-muted-foreground p-4"><Loader2 className="inline h-4 w-4 animate-spin mr-1" />Loading record…</p>;

  const live = awards.filter((a) => !a.revoked);
  const earned = new Set(live.map((a) => a.badgeKey));
  const awardable = defs.filter((d) => !earned.has(d.key));
  const selected = defs.find((d) => d.key === badgeKey);
  const cert = certs[0];

  return (
    <div className="grid lg:grid-cols-2 gap-4 p-4 bg-muted/20">
      {/* Badges */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><Award className="h-4 w-4 text-primary" /> Badges ({live.length} of {defs.length})</p>
        {live.length === 0 ? <p className="text-xs text-muted-foreground">No badges yet.</p> : (
          <ul className="space-y-1.5">
            {live.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <a href={`/badges/${a.verifyToken}`} target="_blank" rel="noreferrer" className="min-w-0 truncate group" title="Open the public badge page">
                  <span aria-hidden>{a.emoji ?? '🏅'}</span>{' '}
                  <span className="text-primary group-hover:underline">{a.name}</span>
                  <span className="text-xs text-muted-foreground"> · {a.kind} · {fmt(a.issuedAt)}{a.notifiedAt ? ' · notified' : ''}</span>
                </a>
                <span className="flex shrink-0 items-center gap-1">
                <a
                  href={`/badges/${a.verifyToken}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Open the public badge page (verify, LinkedIn, share)"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs text-primary hover:bg-primary/10"
                >
                  <ExternalLink className="h-3 w-3" /> Open
                </a>
                <button
                  title="Revoke"
                  disabled={busy !== null}
                  onClick={() => {
                    const reason = window.prompt(`Revoke "${a.name}"? Give a reason.`);
                    if (reason && reason.trim().length >= 3) act(`revoke-${a.id}`, { action: 'revoke-badge', awardId: a.id, reason }, 'Badge revoked');
                  }}
                  className="p-1 rounded text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {awardable.length > 0 && (
          <div className="border-t border-border pt-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Award a badge</p>
            <select
              value={badgeKey}
              onChange={(e) => {
                setBadgeKey(e.target.value);
                const d = defs.find((x) => x.key === e.target.value);
                setBadgeNotify(d ? shouldNotify(cfg, d.kind) : true);
              }}
              className={inputCls}
            >
              <option value="">Choose a badge…</option>
              {awardable.map((d) => <option key={d.key} value={d.key}>{d.emoji ?? ''} {d.name} ({d.kind})</option>)}
            </select>
            {selected && (
              <>
                <p className="text-xs text-muted-foreground">{selected.criteria || selected.description}</p>
                <textarea value={badgeNote} onChange={(e) => setBadgeNote(e.target.value)} rows={2} placeholder="Evidence, e.g. presented her project to the class" className={cn(inputCls, 'h-auto py-2')} />
                <div className="flex items-center gap-3">
                  <input type="date" value={badgeDate} onChange={(e) => setBadgeDate(e.target.value)} className={cn(inputCls, 'w-40')} />
                  <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={badgeNotify} onChange={(e) => setBadgeNotify(e.target.checked)} /> Notify learner and guardian</label>
                </div>
                <Button
                  size="sm"
                  disabled={busy !== null}
                  onClick={async () => {
                    if (await act('award', { action: 'award-badge', badgeKey, narrative: badgeNote || undefined, issuedOn: badgeDate, notify: badgeNotify }, badgeNotify ? 'Badge awarded; notices sent' : 'Badge awarded')) {
                      setBadgeKey(''); setBadgeNote('');
                    }
                  }}
                >
                  {busy === 'award' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Award badge'}
                </Button>
              </>
            )}
          </div>
        )}
      </section>

      {/* Tests */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck className="h-4 w-4 text-primary" /> Tests and assessments</p>
        {assessments.length === 0 ? <p className="text-xs text-muted-foreground">None recorded.</p> : (
          <ul className="space-y-1 text-sm">
            {assessments.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{a.title} <span className="text-xs text-muted-foreground">· {fmt(a.assessedOn)}</span></span>
                <span className="font-semibold shrink-0">{a.score}/{a.maxScore}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-border pt-3 grid grid-cols-6 gap-2">
          <input value={test.title} onChange={(e) => setTest({ ...test, title: e.target.value })} placeholder="Title, e.g. Scratch theory test" className={cn(inputCls, 'col-span-6')} />
          <select value={test.kind} onChange={(e) => setTest({ ...test, kind: e.target.value })} className={cn(inputCls, 'col-span-2')}>
            <option value="test">Test</option><option value="practical">Practical</option><option value="project">Project</option>
          </select>
          <input type="number" min={0} value={test.score} onChange={(e) => setTest({ ...test, score: e.target.value })} placeholder="Score" className={cn(inputCls, 'col-span-1')} />
          <input type="number" min={1} value={test.maxScore} onChange={(e) => setTest({ ...test, maxScore: e.target.value })} placeholder="Out of" className={cn(inputCls, 'col-span-1')} />
          <input type="date" value={test.assessedOn} onChange={(e) => setTest({ ...test, assessedOn: e.target.value })} className={cn(inputCls, 'col-span-2')} />
          <input value={test.remarks} onChange={(e) => setTest({ ...test, remarks: e.target.value })} placeholder="Remarks (optional)" className={cn(inputCls, 'col-span-4')} />
          <Button
            size="sm"
            className="col-span-2"
            disabled={busy !== null || !test.title || test.score === '' || !test.maxScore}
            onClick={async () => {
              if (await act('test', { action: 'record-assessment', title: test.title, kind: test.kind, score: Number(test.score), maxScore: Number(test.maxScore), assessedOn: test.assessedOn, remarks: test.remarks || undefined }, 'Assessment recorded')) {
                setTest({ title: '', kind: 'test', score: '', maxScore: '', assessedOn: today(), remarks: '' });
              }
            }}
          >
            {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Record'}
          </Button>
        </div>
      </section>

      {/* Completion and certificate */}
      <section className="lg:col-span-2 rounded-xl border border-border bg-card p-4 flex flex-wrap items-center gap-3">
        <GraduationCap className="h-5 w-5 text-primary" />
        {cert ? (
          <p className="text-sm flex-1">
            <BadgeCheck className="inline h-4 w-4 text-emerald-500 mr-1" />
            Certificate <a href={`/certificates/${cert.verifyToken}`} target="_blank" rel="noreferrer" className="font-mono underline">{cert.certificateNumber}</a> issued {fmt(cert.issuedAt)}
            {cert.externalUrl && (
              <> from {cert.externalProvider}: <a href={cert.externalUrl} target="_blank" rel="noreferrer" className="underline">open on {cert.externalProvider} <ExternalLink className="inline h-3 w-3" /></a></>
            )}.
          </p>
        ) : (
          <>
            <p className="text-sm flex-1 min-w-60">
              {progressPct < 100 ? 'Finished the level in class? Credit the remaining lessons. This awards' : 'Every lesson is done. Completing the level awards'} the session badges silently, then the level badge{provider ? '' : ' and the certificate'}{completeNotify ? ', and notifies the learner and guardian' : ''}.
              {provider && ` ${provider.name} issues the certificate on its own platform; record its link below.`}
            </p>
            <input type="date" value={doneOn} onChange={(e) => setDoneOn(e.target.value)} className={cn(inputCls, 'w-40')} />
            <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={completeNotify} onChange={(e) => setCompleteNotify(e.target.checked)} /> Notify</label>
            <Button
              size="sm"
              disabled={busy !== null}
              onClick={() => {
                if (window.confirm('Mark every lesson of this course complete for this learner?')) {
                  act('complete', { action: 'complete-lessons', completedOn: doneOn, notify: completeNotify }, completeNotify ? 'Level complete; badge, certificate and notices sent' : 'Level complete');
                }
              }}
            >
              {busy === 'complete' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Complete level'}
            </Button>
          </>
        )}
      </section>

      {provider && (
        <section className="lg:col-span-2 rounded-xl border border-border bg-card p-4 space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ExternalLink className="h-4 w-4 text-primary" /> {cert?.externalUrl ? 'Update' : 'Record'} the {provider.name} certificate
          </p>
          <p className="text-xs text-muted-foreground">
            Paste the link to the certificate the learner earned on {provider.name}
            {provider.lmsUrl && <> (<a href={provider.lmsUrl} target="_blank" rel="noreferrer" className="underline">learner portal</a>)</>}.
            {ext.notify ? ' The learner and their guardian get it by email and WhatsApp.' : ''}
            {seriesLevel > 0 ? ' The next level of the series opens with it.' : ''}
          </p>
          <div className="grid gap-2 sm:grid-cols-[1fr_12rem_10rem]">
            <input
              value={ext.url}
              onChange={(e) => setExt({ ...ext, url: e.target.value })}
              placeholder={cert?.externalUrl ?? 'https://… certificate link'}
              className={inputCls}
              type="url"
            />
            <input
              value={ext.credentialId}
              onChange={(e) => setExt({ ...ext, credentialId: e.target.value })}
              placeholder={cert?.externalCredentialId ?? 'Credential ID (optional)'}
              className={inputCls}
            />
            <input type="date" value={ext.issuedOn} max={today()} onChange={(e) => setExt({ ...ext, issuedOn: e.target.value })} className={inputCls} />
          </div>
          <div className="flex items-center justify-end gap-3">
            <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={ext.notify} onChange={(e) => setExt({ ...ext, notify: e.target.checked })} /> Notify</label>
            <Button
              size="sm"
              disabled={busy !== null || !ext.url.trim()}
              onClick={async () => {
                const ok = await act(
                  'external',
                  {
                    action: 'record-external-certificate',
                    url: ext.url.trim(),
                    credentialId: ext.credentialId.trim() || undefined,
                    issuedOn: cert ? undefined : ext.issuedOn,
                    notify: ext.notify,
                  },
                  ext.notify ? 'Certificate saved and the link sent' : 'Certificate saved',
                );
                if (ok) setExt({ url: '', credentialId: '', issuedOn: today(), notify: true });
              }}
            >
              {busy === 'external' ? <Loader2 className="h-4 w-4 animate-spin" /> : cert?.externalUrl ? 'Update link' : 'Save certificate'}
            </Button>
          </div>
        </section>
      )}

      {seriesLevel > 1 && canUnlock && (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
          <p className="text-sm flex-1 min-w-60">
            Level {seriesLevel} of a series opens once the learner holds the previous level&apos;s certificate. Open it now if they have covered that level elsewhere.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => {
              if (window.confirm('Open this level for the learner now, ahead of the previous level\'s certificate?')) {
                act('unlock', { action: 'unlock-level' }, 'Level opened for this learner');
              }
            }}
          >
            {busy === 'unlock' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Open level now'}
          </Button>
        </section>
      )}
    </div>
  );
}
