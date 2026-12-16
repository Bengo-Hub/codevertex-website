'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/auth/authed-fetch';
import { STAGE_NEED_LABEL, type CareerPathData, type PathStage } from '@/lib/career-paths';

// Admin list and editor for career paths (/api/admin/career-paths).
type AdminPath = CareerPathData & { sortOrder: number; isActive: boolean; certificateCount: number };
interface CourseOption { id: string; name: string; isActive: boolean }

const INPUT_CLS = 'w-full text-sm rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';
const LABEL_CLS = 'block text-xs font-medium text-muted-foreground mb-1';
const ICON_BTN = 'p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground disabled:opacity-40';

async function errorText(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}));
  const issue = body?.issues?.[0];
  return issue ? `${issue.path?.join('.') || 'Field'}: ${issue.message}` : body?.error ?? fallback;
}

const send = (url: string, method: string, body?: object) =>
  authedFetch(url, { method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });

function StageEditor({ stage, index, last, courses, onChange, onMove, onRemove }: {
  stage: PathStage;
  index: number;
  last: boolean;
  courses: CourseOption[];
  onChange: (s: PathStage) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const label = (id: string) => {
    const c = courses.find((x) => x.id === id);
    return c ? `${c.name}${c.isActive ? '' : ' (hidden)'}` : `${id} (not created yet)`;
  };
  const setTrack = (t: number, track: string[]) =>
    onChange({ ...stage, tracks: track.length ? stage.tracks.map((x, i) => (i === t ? track : x)) : stage.tracks.filter((_, i) => i !== t) });
  const picker = (text: string, onPick: (id: string) => void) => (
    <select value="" aria-label={text} onChange={(e) => e.target.value && onPick(e.target.value)} className="max-w-full rounded-lg border border-dashed border-border bg-background px-2 py-1.5 text-xs text-muted-foreground">
      <option value="">{text}</option>
      {courses.map((c) => <option key={c.id} value={c.id}>{label(c.id)}</option>)}
    </select>
  );

  return (
    <fieldset className="rounded-xl border border-border p-4 space-y-3">
      <legend className="px-1 text-xs font-semibold text-foreground">Stage {index + 1}</legend>
      <div className="flex gap-2">
        <input aria-label="Stage title" value={stage.title} onChange={(e) => onChange({ ...stage, title: e.target.value })} placeholder="e.g. Learn to program" className={INPUT_CLS} />
        <button type="button" aria-label="Move stage up" disabled={index === 0} onClick={() => onMove(-1)} className={ICON_BTN}><ArrowUp className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label="Move stage down" disabled={last} onClick={() => onMove(1)} className={ICON_BTN}><ArrowDown className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label="Remove stage" onClick={onRemove} className={ICON_BTN}><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <select aria-label="What counts" value={stage.need} onChange={(e) => onChange({ ...stage, need: e.target.value as PathStage['need'] })} className={INPUT_CLS}>
          <option value="all">{STAGE_NEED_LABEL.all}: every course</option>
          <option value="one">{STAGE_NEED_LABEL.one} of these</option>
          <option value="optional">{STAGE_NEED_LABEL.optional} only</option>
        </select>
        <input aria-label="Note for learners" value={stage.note ?? ''} onChange={(e) => onChange({ ...stage, note: e.target.value })} placeholder="Note for learners (optional)" className={INPUT_CLS} />
      </div>
      <ul className="space-y-2">
        {stage.tracks.map((track, t) => (
          <li key={t} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/40 p-2">
            {track.map((id, i) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground">
                {i > 0 && <span className="text-muted-foreground">then</span>} {label(id)}
                <button type="button" aria-label={`Remove ${label(id)}`} onClick={() => setTrack(t, track.filter((x) => x !== id))} className="text-muted-foreground hover:text-foreground"><X className="h-3 w-3" /></button>
              </span>
            ))}
            {track.length < 6 && picker('then also…', (id) => !track.includes(id) && setTrack(t, [...track, id]))}
          </li>
        ))}
      </ul>
      {stage.tracks.length < 12 && picker('Add a course…', (id) => onChange({ ...stage, tracks: [...stage.tracks, [id]] }))}
    </fieldset>
  );
}

function PathModal({ path, courses, nextSortOrder, onClose, onSaved }: {
  path: AdminPath | null;
  courses: CourseOption[];
  nextSortOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = path === null;
  const [form, setForm] = useState({
    id: path?.id ?? '',
    name: path?.name ?? '',
    tagline: path?.tagline ?? '',
    description: path?.description ?? '',
    audience: path?.audience ?? '',
    roles: path?.roles.join(', ') ?? '',
    color: path?.color ?? '#9100B0',
    coverImage: path?.coverImage ?? '',
    sortOrder: String(path?.sortOrder ?? nextSortOrder),
    isActive: path?.isActive ?? false,
  });
  const [stages, setStages] = useState<PathStage[]>(path?.stages ?? [{ title: '', need: 'all', tracks: [] }]);
  const [saving, setSaving] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const move = (i: number, by: -1 | 1) =>
    setStages((s) => {
      const next = [...s];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });

  async function save() {
    setSaving(true);
    const res = await send(isNew ? '/api/admin/career-paths' : `/api/admin/career-paths/${path.id}`, isNew ? 'POST' : 'PATCH', {
      ...(isNew ? { id: form.id.trim() } : {}),
      name: form.name.trim(),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      audience: form.audience.trim(),
      roles: form.roles.split(',').map((r) => r.trim()).filter(Boolean),
      color: form.color,
      coverImage: form.coverImage.trim() || null,
      stages: stages.map((s) => ({ title: s.title.trim(), need: s.need, tracks: s.tracks, ...(s.note?.trim() ? { note: s.note.trim() } : {}) })),
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
    });
    setSaving(false);
    if (!res.ok) { toast.error(await errorText(res, 'Failed to save career path')); return; }
    toast.success(isNew ? 'Career path created' : 'Career path updated');
    onSaved();
    onClose();
  }

  const text = (key: 'name' | 'tagline' | 'audience' | 'roles' | 'coverImage', label: string, placeholder = '') => (
    <label className="col-span-2 block">
      <span className={LABEL_CLS}>{label}</span>
      <input value={form[key]} onChange={(e) => set(key, e.target.value)} placeholder={placeholder} className={INPUT_CLS} />
    </label>
  );

  return (
    <div ref={overlayRef} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="path-modal-title" className="w-full max-w-3xl bg-card rounded-2xl border border-border shadow-xl flex flex-col max-h-[90vh]">
        <div className="shrink-0 flex items-start justify-between px-6 pt-5 pb-4 border-b border-border">
          <div>
            <h2 id="path-modal-title" className="text-base font-semibold text-foreground">{isNew ? 'New career path' : 'Edit career path'}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Changing the stages changes what learners must finish. Certificates already issued stay valid.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            {isNew && (
              <label className="col-span-2 block">
                <span className={LABEL_CLS}>Path ID (used in the link, permanent)</span>
                <input value={form.id} onChange={(e) => set('id', e.target.value.toLowerCase())} placeholder="e.g. software-developer" className={INPUT_CLS} />
              </label>
            )}
            {text('name', 'Name')}
            {text('tagline', 'Tagline')}
            <label className="col-span-2 block">
              <span className={LABEL_CLS}>Description</span>
              <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} className={`${INPUT_CLS} resize-y`} />
            </label>
            {text('audience', 'Who it is for')}
            {text('roles', 'Jobs it prepares for, separated by commas')}
            {text('coverImage', 'Social image', '/images/courses/...')}
            <label className="block">
              <span className={LABEL_CLS}>Colour</span>
              <input type="color" value={form.color} onChange={(e) => set('color', e.target.value)} className="h-9 w-16 rounded border border-border bg-background" />
            </label>
            <label className="block">
              <span className={LABEL_CLS}>Sort order (lower first)</span>
              <input type="number" min={0} value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} className={INPUT_CLS} />
            </label>
          </div>
          {stages.map((s, i) => (
            <StageEditor
              key={i}
              stage={s}
              index={i}
              last={i === stages.length - 1}
              courses={courses}
              onChange={(next) => setStages((all) => all.map((x, j) => (j === i ? next : x)))}
              onMove={(by) => move(i, by)}
              onRemove={() => setStages((all) => all.filter((_, j) => j !== i))}
            />
          ))}
          <button type="button" disabled={stages.length >= 10} onClick={() => setStages((s) => [...s, { title: '', need: 'all', tracks: [] }])} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-muted">
            <Plus className="h-4 w-4" /> Add stage
          </button>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer select-none">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} className="rounded" />
            Visible on the website, and awards its badge and certificate
          </label>
        </div>
        <div className="shrink-0 flex gap-2 px-6 py-4 border-t border-border">
          <button onClick={save} disabled={saving} className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving ? 'Saving…' : isNew ? 'Create path' : 'Save changes'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function CareerPathsPanel({ courses, canManage }: { courses: CourseOption[]; canManage: boolean }) {
  const [paths, setPaths] = useState<AdminPath[] | null>(null);
  const [editing, setEditing] = useState<{ path: AdminPath | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const onSale = new Set(courses.filter((c) => c.isActive).map((c) => c.id));

  const load = useCallback(async () => {
    const res = await authedFetch('/api/admin/career-paths');
    if (res.ok) {
      setPaths(await res.json());
      return;
    }
    setPaths([]);
    toast.error(await errorText(res, 'Could not load the career paths'));
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function act(p: AdminPath, request: () => Promise<Response>, done: string) {
    setBusy(p.id);
    const res = await request();
    setBusy(null);
    setConfirmDelete(null);
    if (!res.ok) { toast.error(await errorText(res, 'Update failed')); return; }
    toast.success(done);
    void load();
  }

  if (!paths) return <div className="text-center py-16 text-muted-foreground text-sm">Loading…</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <p className="text-sm text-muted-foreground">A path links courses from a first step to an advanced one. Learners who finish its required stages get the path badge and certificate.</p>
        {canManage && (
          <button onClick={() => setEditing({ path: null })} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 shrink-0">
            <Plus className="h-4 w-4" /> New path
          </button>
        )}
      </div>
      {paths.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">No career paths yet.</div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {paths.map((p) => {
            const waiting = [...new Set(p.stages.flatMap((s) => s.tracks.flat()))].filter((id) => !onSale.has(id));
            return (
              <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-3.5 ${p.isActive ? '' : 'opacity-70'}`}>
                <span aria-hidden className="h-3 w-3 rounded-full shrink-0" style={{ background: p.color }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{p.name}{p.isActive ? '' : ' (hidden)'}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.stages.length} stages, {p.certificateCount} certificate{p.certificateCount === 1 ? '' : 's'} issued
                    {waiting.length > 0 && `. Not on sale yet: ${waiting.join(', ')}`}
                  </p>
                </div>
                {p.isActive && <a href={`/digitika/paths/${p.slug}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">View</a>}
                {canManage && (
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={busy === p.id}
                      aria-label={p.isActive ? `Hide ${p.name}` : `Show ${p.name}`}
                      title={p.isActive ? 'Hide from the website' : 'Show on the website'}
                      onClick={() => act(p, () => send(`/api/admin/career-paths/${p.id}`, 'PATCH', { isActive: !p.isActive }), p.isActive ? `${p.name} hidden` : `${p.name} is on the website`)}
                      className={ICON_BTN}
                    >
                      {p.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button aria-label={`Edit ${p.name}`} title="Edit" onClick={() => setEditing({ path: p })} className={ICON_BTN}><Pencil className="h-3.5 w-3.5" /></button>
                    {confirmDelete === p.id ? (
                      <>
                        <button disabled={busy === p.id} onClick={() => act(p, () => send(`/api/admin/career-paths/${p.id}`, 'DELETE'), `${p.name} deleted`)} className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50">Delete</button>
                        <button onClick={() => setConfirmDelete(null)} className="px-2.5 py-1.5 rounded-lg text-xs border border-border text-muted-foreground hover:bg-muted">Keep</button>
                      </>
                    ) : (
                      <button
                        aria-label={`Delete ${p.name}`}
                        disabled={p.certificateCount > 0}
                        title={p.certificateCount > 0 ? 'Learners hold its certificate: hide it instead' : 'Delete'}
                        onClick={() => setConfirmDelete(p.id)}
                        className={ICON_BTN}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <PathModal
          path={editing.path}
          courses={[...courses].sort((a, b) => a.name.localeCompare(b.name))}
          nextSortOrder={paths.reduce((m, p) => Math.max(m, p.sortOrder), 0) + 10}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
