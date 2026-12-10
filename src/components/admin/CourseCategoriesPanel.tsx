'use client';

import { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2, X, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/auth/authed-fetch';
import { FALLBACK_CATEGORY_COLOR, type CourseCategory } from '@/config/course-categories';

// Admin list and editor for course categories (/api/admin/course-categories).
export type AdminCategory = CourseCategory & { sortOrder: number; isActive: boolean; courseCount: number };

const INPUT_CLS = 'w-full text-sm rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';

async function errorText(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}));
  const issue = body?.issues?.[0];
  return issue ? `${issue.path?.join('.') || 'Field'}: ${issue.message}` : body?.error ?? fallback;
}

function CategoryModal({
  category,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  nextSortOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = category === null;
  const [form, setForm] = useState({
    id: category?.id ?? '',
    name: category?.name ?? '',
    tagline: category?.tagline ?? '',
    description: category?.description ?? '',
    color: category?.color ?? FALLBACK_CATEGORY_COLOR,
    coverImage: category?.coverImage ?? '',
    sortOrder: String(category?.sortOrder ?? nextSortOrder),
    isActive: category?.isActive ?? true,
  });
  const [saving, setSaving] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  async function save() {
    setSaving(true);
    const payload = {
      ...(isNew ? { id: form.id.trim() } : {}),
      name: form.name.trim(),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      color: form.color,
      coverImage: form.coverImage.trim() || null,
      sortOrder: Number(form.sortOrder) || 0,
      isActive: form.isActive,
    };
    const res = await authedFetch(isNew ? '/api/admin/course-categories' : `/api/admin/course-categories/${category.id}`, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (!res.ok) { toast.error(await errorText(res, 'Failed to save category')); return; }
    toast.success(isNew ? 'Category created' : 'Category updated');
    onSaved();
    onClose();
  }

  return (
    <div ref={overlayRef} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="category-modal-title" className="w-full max-w-lg bg-card rounded-2xl border border-border shadow-xl flex flex-col max-h-[90vh]">
        <div className="shrink-0 flex items-start justify-between px-6 pt-5 pb-4 border-b border-border">
          <div>
            <h2 id="category-modal-title" className="text-base font-semibold text-foreground">{isNew ? 'New category' : 'Edit category'}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Shown as a catalog tab, a hero chip and a home page link.</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 grid grid-cols-2 gap-4 content-start">
          {isNew && (
            <div className="col-span-2">
              <label className="block text-xs font-medium text-muted-foreground mb-1">Category ID (used in links, permanent)</label>
              <input value={form.id} onChange={(e) => set('id', e.target.value.toLowerCase())} placeholder="e.g. digital-skills" className={INPUT_CLS} />
            </div>
          )}
          <div className="col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">Name</label>
            <input value={form.name} onChange={(e) => set('name', e.target.value)} className={INPUT_CLS} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">Tagline</label>
            <input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} placeholder="e.g. Ages 6-16 | CBC-aligned" className={INPUT_CLS} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
            <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} className={`${INPUT_CLS} resize-y`} />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Colour</label>
            <div className="flex gap-2">
              <input type="color" value={form.color} onChange={(e) => set('color', e.target.value)} aria-label="Pick colour" className="h-9 w-10 rounded border border-border bg-background" />
              <input value={form.color} onChange={(e) => set('color', e.target.value)} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Sort order (lower first)</label>
            <input type="number" min={0} value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} className={INPUT_CLS} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">Fallback cover (for courses without their own)</label>
            <input value={form.coverImage} onChange={(e) => set('coverImage', e.target.value)} placeholder="/images/courses/..." className={INPUT_CLS} />
          </div>
          <label className="col-span-2 flex items-center gap-2 text-sm text-foreground cursor-pointer select-none">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} className="rounded" />
            Visible on the website (hidden categories also hide their courses from the catalog)
          </label>
        </div>
        <div className="shrink-0 flex gap-2 px-6 py-4 border-t border-border">
          <button onClick={save} disabled={saving} className="flex-1 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving ? 'Saving…' : isNew ? 'Create category' : 'Save changes'}
          </button>
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function CourseCategoriesPanel({ categories, onChanged }: { categories: AdminCategory[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<{ category: AdminCategory | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const nextSortOrder = categories.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 10;

  async function toggleActive(c: AdminCategory) {
    setBusy(c.id);
    const res = await authedFetch(`/api/admin/course-categories/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !c.isActive }),
    });
    setBusy(null);
    if (!res.ok) { toast.error(await errorText(res, 'Update failed')); return; }
    toast.success(c.isActive ? `${c.name} hidden from the website` : `${c.name} shown on the website`);
    onChanged();
  }

  async function remove(c: AdminCategory) {
    setBusy(c.id);
    const res = await authedFetch(`/api/admin/course-categories/${c.id}`, { method: 'DELETE' });
    setBusy(null);
    setConfirmDelete(null);
    if (!res.ok) { toast.error(await errorText(res, 'Delete failed')); return; }
    toast.success(`${c.name} deleted`);
    onChanged();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3">
        <p className="text-sm text-muted-foreground">Categories group courses in the catalog. A category with courses can be hidden, but only deleted once its courses are moved.</p>
        <button onClick={() => setEditing({ category: null })} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 shrink-0">
          <Plus className="h-4 w-4" /> New category
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">No categories yet.</div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {['Category', 'Tagline', 'Courses', 'Order', 'Visible', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {categories.map((c) => (
                <tr key={c.id} className={`hover:bg-muted/30 ${c.isActive ? '' : 'opacity-60'}`}>
                  <td className="px-4 py-3 min-w-48">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full shrink-0" style={{ background: c.color }} aria-hidden />
                      <div>
                        <p className="font-medium text-foreground">{c.name}</p>
                        <p className="text-xs text-muted-foreground">{c.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-64 truncate">{c.tagline}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{c.courseCount}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{c.sortOrder}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleActive(c)} disabled={busy === c.id} title={c.isActive ? 'Hide from the website' : 'Show on the website'} className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground disabled:opacity-50">
                      {c.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 justify-end">
                      <button onClick={() => setEditing({ category: c })} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-muted text-muted-foreground hover:text-foreground">
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      {confirmDelete === c.id ? (
                        <>
                          <button onClick={() => remove(c)} disabled={busy === c.id} className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50">Delete</button>
                          <button onClick={() => setConfirmDelete(null)} className="px-2.5 py-1.5 rounded-lg text-xs border border-border text-muted-foreground hover:bg-muted">Keep</button>
                        </>
                      ) : (
                        <button
                          onClick={() => setConfirmDelete(c.id)}
                          disabled={c.courseCount > 0}
                          title={c.courseCount > 0 ? 'Move its courses to another category first, or hide it' : 'Delete category'}
                          className="p-1.5 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-600 text-muted-foreground disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <CategoryModal category={editing.category} nextSortOrder={nextSortOrder} onClose={() => setEditing(null)} onSaved={onChanged} />
      )}
    </div>
  );
}
