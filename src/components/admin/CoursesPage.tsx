'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthedJson } from '@/hooks/use-loader';
import { RefreshCw, Pencil, X, Search, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { AdminPageHeader } from './AdminPageHeader';
import { formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/auth/authed-fetch';
import { COURSE_COVER_IMAGES, courseCover } from '@/config/courses';
import { placeholderCategory } from '@/config/course-categories';
import type { DbCourse, InstallmentPlan, WeeklyModule, Testimonial } from '@/types/course';
import { DEFAULT_INSTALLMENT_POLICY, coursePolicy, customLimits, type InstallmentPolicy } from '@/lib/installments';
import { durationLabel, enrollmentMode, showsAlumni, type EnrollmentMode } from '@/lib/course-mode';
import { CourseCategoriesPanel, type AdminCategory } from './CourseCategoriesPanel';
import { CareerPathsPanel } from './CareerPathsPanel';
import { useAuthStore } from '@/lib/store/auth-store';
import { seriesOf } from '@/lib/course-series';
import { externalProviderOf, KNOWN_PROVIDERS } from '@/lib/external-provider';
import { digitikaPerm, hasBypassRole, hasDigitikaPermission } from '@/lib/digitika-rbac-catalog';

type InstallmentPayment = InstallmentPlan['payments'][number];

// Mirrors the Prisma Course row as returned by /api/admin/courses.
type Course = Omit<DbCourse, 'createdAt' | 'updatedAt'>;

const PAGE_SIZE = 12;
const INPUT_CLS = 'w-full text-sm rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onChange}
      disabled={disabled}
      className={`w-9 h-5 rounded-full transition-colors shrink-0 ${
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      } disabled:opacity-50`}
    >
      <span
        className={`block w-3.5 h-3.5 rounded-full bg-white shadow-sm mx-0.5 transition-transform ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  );
}

// ── Installment Plan Editor ────────────────────────────────────────────────

function InstallmentPlanEditor({
  plans,
  onChange,
}: {
  plans: InstallmentPlan[];
  onChange: (plans: InstallmentPlan[]) => void;
}) {
  function updatePlan(idx: number, patch: Partial<InstallmentPlan>) {
    onChange(plans.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  }

  function updatePayment(planIdx: number, payIdx: number, patch: Partial<InstallmentPayment>) {
    onChange(
      plans.map((p, i) =>
        i === planIdx
          ? {
              ...p,
              payments: p.payments.map((pay, j) => (j === payIdx ? { ...pay, ...patch } : pay)),
              totalAmount: p.payments
                .map((pay, j) => (j === payIdx ? { ...pay, ...patch } : pay))
                .reduce((sum, pay) => sum + (Number(pay.amount) || 0), 0),
            }
          : p
      )
    );
  }

  function addPayment(planIdx: number) {
    const p = plans[planIdx];
    onChange(
      plans.map((plan, i) =>
        i === planIdx
          ? { ...plan, payments: [...plan.payments, { amount: 0, label: '' }] }
          : plan
      )
    );
  }

  function removePayment(planIdx: number, payIdx: number) {
    onChange(
      plans.map((plan, i) =>
        i === planIdx
          ? {
              ...plan,
              payments: plan.payments.filter((_, j) => j !== payIdx),
              totalAmount: plan.payments
                .filter((_, j) => j !== payIdx)
                .reduce((sum, pay) => sum + pay.amount, 0),
            }
          : plan
      )
    );
  }

  function addPlan() {
    onChange([...plans, { label: 'New Plan', payments: [{ amount: 0, label: 'At enrollment' }], totalAmount: 0 }]);
  }

  function removePlan(idx: number) {
    onChange(plans.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-3">
      {plans.map((plan, pidx) => (
        <div key={pidx} className="rounded-lg border border-border bg-background p-3">
          <div className="flex items-center gap-2 mb-2">
            <input
              value={plan.label}
              onChange={(e) => updatePlan(pidx, { label: e.target.value })}
              placeholder="Plan label"
              className="flex-1 text-xs rounded border border-border bg-muted px-2 py-1 text-foreground focus:outline-none"
            />
            <input
              value={plan.badge ?? ''}
              onChange={(e) => updatePlan(pidx, { badge: e.target.value || undefined })}
              placeholder="Badge (e.g. Popular)"
              className="w-28 text-xs rounded border border-border bg-muted px-2 py-1 text-foreground focus:outline-none"
            />
            <button
              onClick={() => removePlan(pidx)}
              className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
              title="Remove plan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5 ml-2">
            {plan.payments.map((pay, payidx) => (
              <div key={payidx} className="flex items-center gap-2">
                <input
                  value={pay.label}
                  onChange={(e) => updatePayment(pidx, payidx, { label: e.target.value })}
                  placeholder="Payment label"
                  className="flex-1 text-xs rounded border border-border bg-muted px-2 py-1 text-foreground focus:outline-none"
                />
                <span className="text-xs text-muted-foreground shrink-0">KES</span>
                <input
                  type="number"
                  min={0}
                  value={pay.amount}
                  onChange={(e) => updatePayment(pidx, payidx, { amount: Number(e.target.value) })}
                  className="w-24 text-xs rounded border border-border bg-muted px-2 py-1 text-foreground focus:outline-none text-right"
                />
                {plan.payments.length > 1 && (
                  <button
                    onClick={() => removePayment(pidx, payidx)}
                    className="text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}

            <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-border">
              <button
                onClick={() => addPayment(pidx)}
                className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80"
              >
                <Plus className="h-2.5 w-2.5" /> Add payment
              </button>
              <span className="text-[10px] text-muted-foreground">
                Total: KES {plan.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      ))}

      <button
        onClick={addPlan}
        className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 border border-dashed border-primary/30 rounded-lg px-3 py-2 w-full justify-center transition-colors"
      >
        <Plus className="h-3.5 w-3.5" /> Add installment plan
      </button>
    </div>
  );
}

// ── Course editor (create + edit) ──────────────────────────────────────────
// Every section of the public course page (/digitika/[courseId]) is edited here:
// core fields map to Course columns, page-only sections to Course.metadata.

type Tab = 'details' | 'page' | 'curriculum' | 'pricing' | 'instructors';

/**
 * True for a course manager (Digitika Admin, Digitika Staff or the platform bypass). Anyone
 * else, an instructor, edits only the teaching content of their own courses; the server
 * enforces this too (src/lib/auth/course-scope.ts), so this only shapes the screen.
 */
function useCanManageCourses(): boolean {
  const user = useAuthStore((s) => s.user);
  return (
    hasBypassRole(user?.roles, user?.is_platform_owner, user?.tenant_slug) ||
    hasDigitikaPermission(user?.permissions, digitikaPerm('courses', 'manage'))
  );
}

type StaffMember = { id: string; email: string; fullName: string | null; digitikaRoleCode: string | null };

function InstructorsPanel({ courseId }: { courseId: string }) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    authedFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/instructors`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { instructorIds: string[]; staff: StaffMember[] }) => {
        if (!live) return;
        setStaff(d.staff);
        setSelected(new Set(d.instructorIds));
      })
      .catch(() => live && setStaff([]));
    return () => { live = false; };
  }, [courseId]);

  async function save() {
    setSaving(true);
    const res = await authedFetch(`/api/admin/courses/${encodeURIComponent(courseId)}/instructors`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ siteUserIds: [...selected] }),
    });
    setSaving(false);
    if (res.ok) toast.success('Instructors saved');
    else toast.error((await res.json().catch(() => ({})))?.error ?? 'Could not save instructors');
  }

  if (!staff) return <div className="py-10 flex justify-center"><RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Instructors see and teach only the courses they are assigned to or created. Admins and staff see every course.
      </p>
      {staff.length === 0 ? (
        <p className="text-sm text-muted-foreground">No staff yet. Add people on the Users page first.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {staff.map((s) => (
            <li key={s.id}>
              <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/40">
                <input
                  type="checkbox"
                  checked={selected.has(s.id)}
                  onChange={() => setSelected((prev) => {
                    const next = new Set(prev);
                    if (next.has(s.id)) next.delete(s.id); else next.add(s.id);
                    return next;
                  })}
                  className="rounded"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-foreground truncate">{s.fullName || s.email}</span>
                  <span className="block text-xs text-muted-foreground truncate">{s.email}</span>
                </span>
                <span className="text-xs text-muted-foreground">{(s.digitikaRoleCode ?? '').replace('digitika_', '')}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <button
        onClick={save}
        disabled={saving}
        className="py-2 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
      >
        {saving ? 'Saving…' : 'Save instructors'}
      </button>
    </div>
  );
}

const TABS: { id: Tab; label: string }[] = [
  { id: 'details', label: 'Details' },
  { id: 'page', label: 'Page content' },
  { id: 'curriculum', label: 'Curriculum' },
  { id: 'pricing', label: 'Pricing' },
];

const linesToList = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean);
const listToLines = (v: string[] | undefined) => (v ?? []).join('\n');

function emptyCourse(categoryId: string): Course {
  return {
    id: '', categoryId, name: '', shortName: null, slug: '', duration: '', mode: 'In-person (Kisumu)',
    price: 0, currency: 'KES', description: '', longDescription: null, level: 'beginner', audience: null, stack: null,
    coverImage: null, outcomes: [], prerequisites: [], careerPaths: [], includes: [], featured: false, isActive: true,
    installmentsEnabled: false, installmentPlans: [], sortOrder: 0, metadata: { showAlumni: true, enrollmentMode: 'cohort' },
  };
}

// Cover images already in public/images/courses, offered as suggestions in the cover field.
const KNOWN_COVERS = [...new Set(Object.values(COURSE_COVER_IMAGES))].sort();

function CoverField({ value, fallback, onChange }: { value: string; fallback: string | null; onChange: (v: string) => void }) {
  // Remembers which image failed, so a new path is tried again.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const shown = value.trim() || fallback;
  const broken = brokenSrc !== null && brokenSrc === shown;
  const setBroken = (failed: boolean) => setBrokenSrc(failed ? shown : null);
  return (
    <div className="col-span-2">
      <label className="block text-xs font-medium text-muted-foreground mb-1">Cover image (/images/... path or https URL)</label>
      <div className="flex gap-3 items-start">
        <div className="flex-1">
          <input value={value} onChange={(e) => onChange(e.target.value)} list="known-course-covers" placeholder={fallback ?? '/images/courses/...'} className={INPUT_CLS} />
          <datalist id="known-course-covers">
            {KNOWN_COVERS.map((c) => <option key={c} value={c} />)}
          </datalist>
          <p className={`text-[11px] mt-1 ${broken ? 'text-rose-600' : 'text-muted-foreground'}`}>
            {broken
              ? 'This image could not be loaded. Check the path; the course page would show no cover.'
              : value.trim()
              ? 'Preview on the right.'
              : fallback
              ? 'Empty: the category cover is used (preview on the right).'
              : 'Empty and the category has no cover: the course shows without an image.'}
          </p>
        </div>
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of an arbitrary path
          <img src={shown} alt="" onError={() => setBroken(true)} className={`h-16 w-28 shrink-0 rounded-md border border-border object-cover ${broken ? 'hidden' : ''}`} />
        )}
      </div>
    </div>
  );
}

function LinesField({ label, value, onChange, hint, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; hint?: string; rows?: number }) {
  return (
    <div className="col-span-2">
      <label className="block text-xs font-medium text-muted-foreground mb-1">
        {label} <span className="font-normal">({hint ?? 'one per line'})</span>
      </label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={`${INPUT_CLS} resize-y`} />
    </div>
  );
}

function CurriculumEditor({ courseId, weeks, onChange }: { courseId: string; weeks: WeeklyModule[]; onChange: (w: WeeklyModule[]) => void }) {
  const [importing, setImporting] = useState(false);

  function update(idx: number, patch: Partial<WeeklyModule>) {
    onChange(weeks.map((w, i) => (i === idx ? { ...w, ...patch } : w)));
  }
  function move(idx: number, dir: -1 | 1) {
    const next = [...weeks];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  }

  // Keeps the website outline in sync with what is actually delivered in the LMS:
  // each LMS module becomes a week, its lessons become the topics.
  async function importFromLms() {
    if (!courseId) return;
    setImporting(true);
    const res = await authedFetch(`/api/admin/courses/${courseId}/modules`);
    setImporting(false);
    if (!res.ok) { toast.error('Could not load LMS modules'); return; }
    const modules: { title: string; lessons: { title: string }[] }[] = await res.json();
    if (modules.length === 0) { toast.info('This course has no LMS modules yet'); return; }
    if (weeks.length > 0 && !confirm('Replace the current curriculum with the LMS modules?')) return;
    onChange(modules.map((m, i) => ({ week: i + 1, title: m.title, topics: m.lessons.map((l) => l.title) })));
    toast.success(`Imported ${modules.length} module(s); review and save`);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Shown as the week-by-week curriculum on the course page.</p>
        <button
          onClick={importFromLms}
          disabled={!courseId || importing}
          className="text-xs px-2.5 py-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-50"
          title={courseId ? 'Build the outline from this course\'s LMS modules and lessons' : 'Save the course first'}
        >
          {importing ? 'Importing…' : 'Import from LMS modules'}
        </button>
      </div>
      {weeks.map((w, idx) => (
        <div key={idx} className="rounded-lg border border-border bg-background p-3 space-y-2">
          <div className="flex items-center gap-2">
            <input value={String(w.week)} onChange={(e) => update(idx, { week: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value })} className="w-16 text-xs rounded border border-border bg-muted px-2 py-1" title="Week" />
            <input value={w.title} onChange={(e) => update(idx, { title: e.target.value })} placeholder="Module title" className="flex-1 text-xs rounded border border-border bg-muted px-2 py-1" />
            <button onClick={() => move(idx, -1)} className="text-xs px-1 text-muted-foreground hover:text-foreground" title="Move up">↑</button>
            <button onClick={() => move(idx, 1)} className="text-xs px-1 text-muted-foreground hover:text-foreground" title="Move down">↓</button>
            <button onClick={() => onChange(weeks.filter((_, i) => i !== idx))} className="text-muted-foreground hover:text-destructive" title="Remove week"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
          <textarea value={listToLines(w.topics)} onChange={(e) => update(idx, { topics: linesToList(e.target.value) })} rows={3} placeholder="Topics, one per line" className="w-full text-xs rounded border border-border bg-muted px-2 py-1 resize-y" />
        </div>
      ))}
      <button
        onClick={() => onChange([...weeks, { week: weeks.length + 1, title: '', topics: [] }])}
        className="flex items-center gap-1.5 text-xs text-primary border border-dashed border-primary/30 rounded-lg px-3 py-2 w-full justify-center"
      >
        <Plus className="h-3.5 w-3.5" /> Add week
      </button>
    </div>
  );
}

function TestimonialsEditor({ items, onChange }: { items: Testimonial[]; onChange: (t: Testimonial[]) => void }) {
  const update = (idx: number, patch: Partial<Testimonial>) => onChange(items.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  return (
    <div className="col-span-2 space-y-2">
      <label className="block text-xs font-medium text-muted-foreground">Testimonials</label>
      {items.map((t, idx) => (
        <div key={idx} className="rounded-lg border border-border bg-background p-3 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <input value={t.name} onChange={(e) => update(idx, { name: e.target.value })} placeholder="Name" className="text-xs rounded border border-border bg-muted px-2 py-1" />
            <input value={t.role} onChange={(e) => update(idx, { role: e.target.value })} placeholder="Role" className="text-xs rounded border border-border bg-muted px-2 py-1" />
            <input value={t.company} onChange={(e) => update(idx, { company: e.target.value })} placeholder="Company / school" className="text-xs rounded border border-border bg-muted px-2 py-1" />
          </div>
          <div className="flex gap-2">
            <textarea value={t.quote} onChange={(e) => update(idx, { quote: e.target.value })} rows={2} placeholder="Quote" className="flex-1 text-xs rounded border border-border bg-muted px-2 py-1 resize-y" />
            <button onClick={() => onChange(items.filter((_, i) => i !== idx))} className="text-muted-foreground hover:text-destructive" title="Remove"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        </div>
      ))}
      <button onClick={() => onChange([...items, { name: '', role: '', company: '', quote: '' }])} className="flex items-center gap-1.5 text-xs text-primary border border-dashed border-primary/30 rounded-lg px-3 py-2 w-full justify-center">
        <Plus className="h-3.5 w-3.5" /> Add testimonial
      </button>
    </div>
  );
}

// ── Custom plan rules ──────────────────────────────────────────────────────

function PolicyNumber({
  label, hint, value, onChange, min = 0, max, suffix,
}: {
  label: string; hint: string; value: number | null; onChange: (v: number | null) => void;
  min?: number; max?: number; suffix?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? null : Math.max(min, Math.round(Number(e.target.value))))}
          className="w-full text-sm rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
        {suffix && <span className="shrink-0 text-xs text-muted-foreground">{suffix}</span>}
      </div>
      <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>
    </label>
  );
}

function CustomPlanRules({
  policy, price, currency, onChange,
}: {
  policy: InstallmentPolicy | null; price: number; currency: string; onChange: (p: InstallmentPolicy | null) => void;
}) {
  const enabled = !!policy;
  const p = policy ?? DEFAULT_INSTALLMENT_POLICY;
  const set = (patch: Partial<InstallmentPolicy>) => onChange({ ...p, ...patch });
  const limits = price > 0 ? customLimits(p, price) : null;
  return (
    <div className="rounded-lg border border-border">
      <div className="flex items-center justify-between p-3">
        <div>
          <p className="text-sm font-medium text-foreground">Let learners build their own plan</p>
          <p className="text-xs text-muted-foreground mt-0.5">They choose a deposit and how many payments, within the rules below</p>
        </div>
        <Toggle checked={enabled} onChange={() => onChange(enabled ? null : { ...DEFAULT_INSTALLMENT_POLICY })} />
      </div>
      {enabled && (
        <div className="space-y-3 border-t border-border p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <PolicyNumber label="Minimum deposit" hint="Share of the course price (after any discount)" value={p.minDepositPct} max={100} suffix="%" onChange={(v) => set({ minDepositPct: v ?? 0 })} />
            <PolicyNumber label="Minimum deposit amount" hint="The larger of this and the percentage applies" value={p.minDepositAmount} suffix={currency} onChange={(v) => set({ minDepositAmount: v ?? 0 })} />
            <PolicyNumber label="Most payments" hint="Deposit included: 3 means deposit plus two more" value={p.maxInstallments} min={2} max={12} onChange={(v) => set({ maxInstallments: Math.min(12, Math.max(2, v ?? 2)) })} />
            <PolicyNumber label="Smallest later payment" hint="No payment after the deposit may be below this" value={p.minInstallmentAmount} suffix={currency} onChange={(v) => set({ minInstallmentAmount: v ?? 0 })} />
            <PolicyNumber label="Days between payments" hint="Spacing from one payment to the next" value={p.intervalDays} min={1} max={180} suffix="days" onChange={(v) => set({ intervalDays: Math.min(180, Math.max(1, v ?? 1)) })} />
            <PolicyNumber label="Finish paying within" hint="Leave empty for no limit; spacing tightens to fit" value={p.maxSpanDays} min={1} max={730} suffix="days" onChange={(v) => set({ maxSpanDays: v === null ? null : Math.min(730, Math.max(1, v)) })} />
          </div>
          {limits && (
            <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              {limits.counts.length === 0
                ? 'At this price no custom plan fits these rules. Lower the smallest payment or the minimum deposit.'
                : <>At {currency} {price.toLocaleString()}: deposit from {currency} {limits.minDeposit.toLocaleString()} to {currency} {limits.maxDeposit.toLocaleString()}, then {limits.counts.map((n) => n - 1).join(' or ')} more payment{limits.counts[limits.counts.length - 1] > 2 ? 's' : ''}.</>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// The course editor, a full admin page (/admin/courses/new, /admin/courses/[id]/edit) rather
// than a modal, so long descriptions, curricula and payment plans get the room they need.
export function CourseEditor({
  course,
  isNew,
  categories,
  onSave,
  onClose,
}: {
  course: Course;
  isNew: boolean;
  categories: AdminCategory[];
  onSave: (id: string | null, data: Record<string, unknown>) => Promise<boolean>;
  onClose: () => void;
}) {
  const meta = course.metadata ?? {};
  // A course filed under a category that no longer has a row still lists it, so saving keeps it.
  const categoryOptions = categories.some((c) => c.id === course.categoryId) || !course.categoryId
    ? categories
    : [...categories, { ...placeholderCategory(course.categoryId), sortOrder: 0, isActive: false, courseCount: 0 }];
  const initialSeries = course.id ? seriesOf(course) : null;
  const initialProvider = externalProviderOf(course.metadata);
  const [form, setForm] = useState({
    id: course.id,
    slug: course.slug,
    categoryId: course.categoryId,
    name: course.name,
    shortName: course.shortName ?? '',
    duration: course.duration,
    mode: course.mode,
    level: course.level,
    audience: course.audience ?? '',
    stack: course.stack ?? '',
    coverImage: course.coverImage ?? '',
    description: course.description,
    longDescription: course.longDescription ?? '',
    price: String(course.price),
    sortOrder: String(course.sortOrder),
    outcomes: listToLines(course.outcomes),
    prerequisites: listToLines(course.prerequisites),
    careerPaths: listToLines(course.careerPaths),
    includes: listToLines(course.includes),
    installmentsEnabled: course.installmentsEnabled,
    installmentPlans: course.installmentPlans ?? [],
    // metadata
    ageRange: meta.ageRange ?? '',
    schedule: meta.schedule ?? '',
    location: meta.location ?? '',
    cohortSize: meta.cohortSize ? String(meta.cohortSize) : '',
    brochure: meta.brochure ?? '',
    showAlumni: showsAlumni(meta),
    enrollmentMode: enrollmentMode(meta) as EnrollmentMode,
    highlights: listToLines(meta.highlights),
    requirements: listToLines(meta.requirements),
    curriculum: meta.curriculum ?? [],
    testimonials: meta.testimonials ?? [],
    installmentPolicy: coursePolicy(meta) as InstallmentPolicy | null,
    seriesKey: initialSeries?.key ?? '',
    seriesName: initialSeries?.name ?? '',
    seriesLevel: initialSeries ? String(initialSeries.level) : '',
    bundleDiscountPct: initialSeries?.bundleDiscountPct != null ? String(initialSeries.bundleDiscountPct) : '',
    providerName: initialProvider?.name ?? '',
    providerLmsUrl: initialProvider?.lmsUrl ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>('details');
  const canManage = useCanManageCourses();
  const tabs = [
    ...TABS.filter((t) => canManage || t.id !== 'pricing'),
    ...(canManage && !isNew ? [{ id: 'instructors' as Tab, label: 'Instructors' }] : []),
  ];
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const continuous = form.enrollmentMode === 'continuous';

  async function handleSave() {
    if (!continuous && !form.duration.trim()) {
      toast.error('Duration is required for a cohort course. Switch to "Continuous" if it has no fixed length.');
      setTab('details');
      return;
    }
    setSaving(true);
    const plans = form.installmentPlans.map((p) => ({
      ...p,
      totalAmount: p.payments.reduce((s, pay) => s + (Number(pay.amount) || 0), 0),
    }));
    const payload: Record<string, unknown> = {
      ...(isNew ? { id: form.id.trim() } : {}),
      slug: form.slug.trim(),
      categoryId: form.categoryId.trim(),
      name: form.name,
      shortName: form.shortName || null,
      duration: form.duration.trim(),
      mode: form.mode,
      level: form.level,
      audience: form.audience || null,
      stack: form.stack || null,
      coverImage: form.coverImage || null,
      description: form.description,
      longDescription: form.longDescription || null,
      price: Number(form.price),
      sortOrder: Number(form.sortOrder),
      outcomes: linesToList(form.outcomes),
      prerequisites: linesToList(form.prerequisites),
      careerPaths: linesToList(form.careerPaths),
      includes: linesToList(form.includes),
      installmentsEnabled: form.installmentsEnabled,
      installmentPlans: plans,
      metadata: {
        ageRange: form.ageRange.trim(),
        schedule: form.schedule.trim(),
        location: form.location.trim(),
        ...(form.cohortSize ? { cohortSize: Number(form.cohortSize) } : {}),
        brochure: form.brochure.trim(),
        showAlumni: form.showAlumni,
        enrollmentMode: form.enrollmentMode,
        highlights: linesToList(form.highlights),
        requirements: linesToList(form.requirements),
        curriculum: form.curriculum
          .filter((w) => w.title.trim())
          .map((w) => ({ ...w, title: w.title.trim(), topics: w.topics.filter(Boolean) })),
        testimonials: form.testimonials.filter((t) => t.name.trim() && t.quote.trim()),
        installmentPolicy: form.installmentPolicy,
        // Blank key = standalone. Only course managers see these fields; the server drops
        // them from an instructor's save.
        ...(canManage
          ? {
              series: form.seriesKey.trim()
                ? {
                    key: form.seriesKey.trim().toLowerCase(),
                    name: form.seriesName.trim() || form.seriesKey.trim(),
                    level: Math.max(1, Math.round(Number(form.seriesLevel) || 1)),
                    ...(form.bundleDiscountPct.trim() ? { bundleDiscountPct: Math.round(Number(form.bundleDiscountPct) || 0) } : {}),
                  }
                : initialSeries ? null : undefined,
              // Blank provider = certified by Digitika.
              externalProvider: form.providerName.trim()
                ? { name: form.providerName.trim(), ...(form.providerLmsUrl.trim() ? { lmsUrl: form.providerLmsUrl.trim() } : {}) }
                : initialProvider ? null : undefined,
            }
          : {}),
      },
    };
    const ok = await onSave(isNew ? null : course.id, payload);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <div className="max-w-5xl mx-auto">
      <button onClick={onClose} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ChevronLeft className="h-4 w-4" /> All courses
      </button>
      <div className="bg-card rounded-2xl border border-border shadow-sm">
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-foreground">{isNew ? 'New Course' : 'Edit Course'}</h1>
            <p className="text-sm text-muted-foreground mt-0.5 truncate">
              {isNew ? 'Everything here appears on the public course page.' : `${course.name} · /digitika/${course.id}`}
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Course sections" className="sticky top-0 z-10 bg-card flex gap-1 border-b border-border px-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="px-6 py-6 min-h-[50vh]">
          {!canManage && (
            <p className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
              {isNew
                ? 'A new course stays hidden until a Digitika admin sets its price and publishes it.'
                : course.isActive
                  ? 'You edit the teaching content. Price, publishing and catalog order are set by a Digitika admin.'
                  : 'Waiting for a Digitika admin to set the price and publish this course.'}
            </p>
          )}
          {tab === 'instructors' && canManage && !isNew && <InstructorsPanel courseId={course.id} />}
          {tab === 'details' && (
            <div className="grid grid-cols-2 gap-4">
              {isNew && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Course ID (URL, permanent)</label>
                  <input value={form.id} onChange={(e) => set('id', e.target.value.toLowerCase())} placeholder="e.g. kids-ai-lab" className={INPUT_CLS} />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Slug</label>
                <input value={form.slug} onChange={(e) => set('slug', e.target.value.toLowerCase())} placeholder="e.g. young-innovators-ai" className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Category</label>
                <select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)} className={INPUT_CLS}>
                  {categoryOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{c.isActive ? '' : ' (hidden)'}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Course Name</label>
                <input value={form.name} onChange={(e) => set('name', e.target.value)} className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Short Name</label>
                <input value={form.shortName} onChange={(e) => set('shortName', e.target.value)} placeholder="e.g. Tech Explorers" className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Audience</label>
                <input value={form.audience} onChange={(e) => set('audience', e.target.value)} placeholder="e.g. Kids (Age 6-10)" className={INPUT_CLS} />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">How learners join</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'cohort', title: 'Cohorts', desc: 'Fixed intakes with start dates and slots. Duration required.' },
                    { id: 'continuous', title: 'Continuous', desc: 'Open all year, start anytime. No cohort, duration optional.' },
                  ] as const).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => set('enrollmentMode', o.id)}
                      aria-pressed={form.enrollmentMode === o.id}
                      className={`text-left p-3 rounded-lg border-2 transition-colors ${form.enrollmentMode === o.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'}`}
                    >
                      <p className="text-sm font-medium text-foreground">{o.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{o.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Duration {continuous && <span className="font-normal">(optional; empty shows &quot;Start anytime&quot;)</span>}
                </label>
                <input value={form.duration} onChange={(e) => set('duration', e.target.value)} placeholder={continuous ? 'e.g. Self-paced, about 6 weeks' : 'e.g. 8 weeks'} className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Mode</label>
                <input value={form.mode} onChange={(e) => set('mode', e.target.value)} className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Level</label>
                <select value={form.level} onChange={(e) => set('level', e.target.value)} className={INPUT_CLS}>
                  {['beginner', 'intermediate', 'advanced'].map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Sort Order</label>
                <input type="number" value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value)} className={INPUT_CLS} />
              </div>
              <CoverField
                value={form.coverImage}
                fallback={courseCover({ id: form.id || course.id, coverImage: null }, categoryOptions.find((c) => c.id === form.categoryId))}
                onChange={(v) => set('coverImage', v)}
              />
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Short Description (cards, search results)</label>
                <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={2} className={`${INPUT_CLS} resize-none`} />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Long Description</label>
                <textarea value={form.longDescription} onChange={(e) => set('longDescription', e.target.value)} rows={5} className={`${INPUT_CLS} resize-y`} placeholder="Detailed course description shown on the course page…" />
              </div>
            </div>
          )}

          {tab === 'page' && (
            <div className="grid grid-cols-2 gap-4">
              <LinesField label="What you'll achieve (outcomes)" value={form.outcomes} onChange={(v) => set('outcomes', v)} />
              <LinesField label="Everything included" value={form.includes} onChange={(v) => set('includes', v)} />
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Tech stack (comma separated)</label>
                <input value={form.stack} onChange={(e) => set('stack', e.target.value)} className={INPUT_CLS} />
              </div>
              <LinesField label="Prerequisites" value={form.prerequisites} onChange={(v) => set('prerequisites', v)} rows={3} />
              <LinesField label="What to bring" value={form.requirements} onChange={(v) => set('requirements', v)} rows={3} />
              <LinesField label="Career pathways" value={form.careerPaths} onChange={(v) => set('careerPaths', v)} rows={3} />
              <LinesField label="Hero highlights" value={form.highlights} onChange={(v) => set('highlights', v)} hint="one per line, max 8" rows={3} />
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Age range (kids courses)</label>
                <input value={form.ageRange} onChange={(e) => set('ageRange', e.target.value)} placeholder="e.g. 10-16" className={INPUT_CLS} />
              </div>
              {continuous ? <div /> : (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Cohort size</label>
                  <input type="number" min={1} value={form.cohortSize} onChange={(e) => set('cohortSize', e.target.value)} className={INPUT_CLS} />
                </div>
              )}
              <div className="col-span-2">
                <label className="block text-xs font-medium text-muted-foreground mb-1">Schedule</label>
                <input value={form.schedule} onChange={(e) => set('schedule', e.target.value)} placeholder="e.g. Saturdays 9am-12pm" className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Location</label>
                <input value={form.location} onChange={(e) => set('location', e.target.value)} className={INPUT_CLS} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Brochure (PDF path or URL)</label>
                <input value={form.brochure} onChange={(e) => set('brochure', e.target.value)} className={INPUT_CLS} />
              </div>
              <div className="col-span-2 flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                <div>
                  <p className="text-sm text-foreground">Show alumni companies strip</p>
                  <p className="text-xs text-muted-foreground mt-0.5">On by default for every course</p>
                </div>
                <Toggle checked={form.showAlumni} onChange={() => set('showAlumni', !form.showAlumni)} />
              </div>
              <TestimonialsEditor items={form.testimonials} onChange={(t) => set('testimonials', t)} />
            </div>
          )}

          {tab === 'curriculum' && (
            <CurriculumEditor courseId={isNew ? '' : course.id} weeks={form.curriculum} onChange={(w) => set('curriculum', w)} />
          )}

          {tab === 'pricing' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border p-3 space-y-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Series</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Levels of one programme share a series key. Learners can buy one level or the whole series in one checkout, and each level opens after the certificate for the one before. Leave the key blank for a standalone course.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Series key</label>
                    <input value={form.seriesKey} onChange={(e) => set('seriesKey', e.target.value.toLowerCase())} placeholder="e.g. scratch" className={INPUT_CLS} />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Series name</label>
                    <input value={form.seriesName} onChange={(e) => set('seriesName', e.target.value)} placeholder="e.g. Scratch Programming" className={INPUT_CLS} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Level</label>
                    <input type="number" min={1} max={20} value={form.seriesLevel} onChange={(e) => set('seriesLevel', e.target.value)} className={INPUT_CLS} />
                  </div>
                </div>
                {form.seriesLevel.trim() === '1' && (
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Whole-series discount (%)</label>
                    <input type="number" min={0} max={90} value={form.bundleDiscountPct} onChange={(e) => set('bundleDiscountPct', e.target.value)} placeholder="0" className={INPUT_CLS} />
                    <p className="text-xs text-muted-foreground mt-1">Taken off the sum of the level prices when a learner buys every level at once.</p>
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-border p-3 space-y-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Certified by an external provider</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    For courses whose certificate is earned on the provider&apos;s own platform, such as ICDL or Cisco Networking Academy. Digitika then issues no certificate of its own: staff record the provider&apos;s certificate link from Classroom &gt; Grades, and the learner and guardian are sent it. Leave blank for a Digitika certificate.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Provider</label>
                    <input value={form.providerName} onChange={(e) => set('providerName', e.target.value)} list="known-providers" placeholder="e.g. ICDL" className={INPUT_CLS} />
                    <datalist id="known-providers">{KNOWN_PROVIDERS.map((p) => <option key={p} value={p} />)}</datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Learner portal link (optional)</label>
                    <input value={form.providerLmsUrl} onChange={(e) => set('providerLmsUrl', e.target.value)} placeholder="https://…" className={INPUT_CLS} />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Price ({course.currency})</label>
                <input type="number" min={0} value={form.price} onChange={(e) => set('price', e.target.value)} className={INPUT_CLS} />
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                <div>
                  <p className="text-sm font-medium text-foreground">Enable installments</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Allow students to pay in multiple installments</p>
                </div>
                <Toggle checked={form.installmentsEnabled} onChange={() => set('installmentsEnabled', !form.installmentsEnabled)} />
              </div>
              {form.installmentsEnabled && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Payment plans</p>
                  <InstallmentPlanEditor plans={form.installmentPlans} onChange={(plans) => set('installmentPlans', plans)} />
                </div>
              )}
              {form.installmentsEnabled && (
                <CustomPlanRules
                  policy={form.installmentPolicy}
                  price={Number(form.price) || 0}
                  currency={course.currency}
                  onChange={(policy) => set('installmentPolicy', policy)}
                />
              )}
            </div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 flex gap-2 px-6 py-4 border-t border-border bg-card rounded-b-2xl">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 sm:flex-none sm:min-w-48 py-2 px-6 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {saving ? 'Saving…' : isNew ? 'Create Course' : 'Save Changes'}
          </button>
          {!isNew && (
            <a href={`/digitika/${course.id}`} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted transition-colors">
              View page
            </a>
          )}
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:bg-muted transition-colors">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

async function saveCourseRequest(id: string | null, data: Record<string, unknown>): Promise<boolean> {
  const res = await authedFetch(id ? `/api/admin/courses/${id}` : '/api/admin/courses', {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (res.ok) {
    toast.success(id ? 'Course updated; the website shows it on the next page load' : 'Course created');
    return true;
  }
  const body = await res.json().catch(() => ({}));
  const issue = body?.issues?.[0];
  toast.error(issue ? `${issue.path?.join('.') || 'Field'}: ${issue.message}` : body?.error ?? 'Failed to save changes');
  return false;
}

/** /admin/courses/new (optionally ?category=) and /admin/courses/[id]/edit. */
export function CourseEditorPage({ courseId, categoryId }: { courseId?: string; categoryId?: string }) {
  const router = useRouter();
  const [course, setCourse] = useState<Course | null>(null);
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const catRes = await authedFetch('/api/admin/course-categories');
      const cats: AdminCategory[] = catRes.ok ? await catRes.json() : [];
      if (!live) return;
      setCategories(cats);
      if (courseId) {
        const res = await authedFetch(`/api/admin/courses/${encodeURIComponent(courseId)}`);
        if (!live) return;
        if (res.ok) setCourse(await res.json());
        else setError(res.status === 404 ? 'Course not found.' : 'Could not load the course.');
        return;
      }
      const cat = cats.find((c) => c.id === categoryId) ?? cats.find((c) => c.isActive) ?? cats[0];
      if (!cat) setError('Create a category first (Courses, Categories tab).');
      else setCourse(emptyCourse(cat.id));
    })().catch(() => live && setError('Could not load the course.'));
    return () => { live = false; };
  }, [courseId, categoryId]);

  const back = useCallback(() => router.push('/admin/courses'), [router]);

  if (error) {
    return (
      <div className="max-w-5xl mx-auto rounded-2xl border border-border bg-card p-8 text-center space-y-3">
        <p className="text-sm text-muted-foreground">{error}</p>
        <button onClick={back} className="text-sm text-primary underline underline-offset-2">Back to courses</button>
      </div>
    );
  }
  if (!course || !categories) {
    return <div className="max-w-5xl mx-auto py-16 flex justify-center"><RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  }
  return (
    <CourseEditor
      key={course.id || 'new'}
      course={course}
      isNew={!courseId}
      categories={categories}
      onSave={saveCourseRequest}
      onClose={back}
    />
  );
}

// ── Main CoursesPage ───────────────────────────────────────────────────────

const NO_COURSES: Course[] = [];
const NO_CATEGORIES: AdminCategory[] = [];

export function CoursesPage() {
  const [includeInactive, setIncludeInactive] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const router = useRouter();
  const [toggling, setToggling] = useState<string | null>(null);
  const [view, setView] = useState<'courses' | 'categories' | 'paths'>('courses');
  const canManage = useCanManageCourses();

  const coursesQuery = useAuthedJson<Course[]>(`/api/admin/courses?${new URLSearchParams({ includeInactive: String(includeInactive) })}`);
  const courses = coursesQuery.data ?? NO_COURSES;
  const { loading, reload: load } = coursesQuery;
  const categoriesQuery = useAuthedJson<AdminCategory[]>('/api/admin/course-categories');
  const categories = categoriesQuery.data ?? NO_CATEGORIES;
  const loadCategories = categoriesQuery.reload;

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? placeholderCategory(id).name;
  // A new search or filter starts again at page 1 (adjusted while rendering, not in an effect).
  const filterKey = `${search}|${categoryFilter}|${includeInactive}`;
  const [pagedFor, setPagedFor] = useState(filterKey);
  if (pagedFor !== filterKey) {
    setPagedFor(filterKey);
    setPage(1);
  }

  async function toggleField(courseId: string, field: 'featured' | 'isActive' | 'installmentsEnabled', current: boolean) {
    setToggling(courseId);
    const res = await authedFetch(`/api/admin/courses/${courseId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: !current }),
    });
    if (res.ok) {
      const labels = { featured: 'Featured', isActive: 'Active', installmentsEnabled: 'Installments' };
      toast.success(`${labels[field]} ${!current ? 'enabled' : 'disabled'}`);
      load();
    } else {
      toast.error('Update failed');
    }
    setToggling(null);
  }

  // Filter options: categories in admin order, then any id a course uses that has no row.
  const usedIds = [...new Set(courses.map(c => c.categoryId))];
  const filterIds = [...categories.map(c => c.id).filter(id => usedIds.includes(id)), ...usedIds.filter(id => !categories.some(c => c.id === id))];
  const categoryRank = new Map(categories.map((c, i) => [c.id, i]));

  const filtered = courses.filter(c => {
    if (categoryFilter && c.categoryId !== categoryFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q) || c.level.toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const paginatedCategories = [...new Set(paginated.map(c => c.categoryId))]
    .sort((a, b) => (categoryRank.get(a) ?? 1e9) - (categoryRank.get(b) ?? 1e9) || a.localeCompare(b));

  return (
    <div className="max-w-7xl mx-auto">
      <AdminPageHeader
        title="Courses"
        description={view === 'paths'
          ? 'Career paths'
          : view === 'categories'
          ? `${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}`
          : `${filtered.length} course${filtered.length !== 1 ? 's' : ''}${search || categoryFilter ? ' (filtered)' : ''}`}
        actions={
          <div className="flex items-center gap-2">
            {view === 'courses' && (
              <button
                onClick={() => {
                  const first = categories.find((c) => c.isActive) ?? categories[0];
                  if (!first) { toast.error('Create a category first (Categories tab)'); setView('categories'); return; }
                  router.push(`/admin/courses/new?category=${encodeURIComponent(categoryFilter || first.id)}`);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                <Plus className="h-4 w-4" /> New course
              </button>
            )}
            <button onClick={() => { load(); loadCategories(); }} className="p-2 rounded-lg border border-border hover:bg-muted transition-colors" title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />

      <div role="tablist" aria-label="Courses, categories or career paths" className="flex border-b border-border mb-6">
        {([['courses', 'Courses'], ['categories', 'Categories'], ['paths', 'Career paths']] as const).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${view === id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'paths' ? (
        <CareerPathsPanel courses={courses} canManage={canManage} />
      ) : view === 'categories' ? (
        <CourseCategoriesPanel categories={categories} onChanged={() => { loadCategories(); load(); }} />
      ) : (
      <>
      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search courses…"
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="text-sm rounded-lg border border-border bg-background px-3 py-2 text-foreground"
        >
          <option value="">All categories</option>
          {filterIds.map(cat => <option key={cat} value={cat}>{categoryName(cat)}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
          <input type="checkbox" checked={includeInactive} onChange={e => setIncludeInactive(e.target.checked)} className="rounded" />
          Show inactive
        </label>
      </div>

      {loading ? (
        <div className="text-center py-16 text-muted-foreground text-sm">Loading…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground text-sm">No courses found.</div>
      ) : (
        <>
          <div className="space-y-8">
            {paginatedCategories.map(cat => (
              <div key={cat}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  {categoryName(cat)}
                  {categories.find((c) => c.id === cat)?.isActive === false && <span className="normal-case tracking-normal font-normal text-amber-600">hidden on the site</span>}
                  <span className="font-normal normal-case tracking-normal">
                    ({paginated.filter(c => c.categoryId === cat).length})
                  </span>
                </h3>
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/40">
                          {['Course', 'Level', 'Mode', 'Duration', 'Price', 'Featured', 'Active', 'Instl.', 'Plans', 'Order', ''].map(h => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {paginated.filter(c => c.categoryId === cat).map(course => (
                          <tr key={course.id} className={`hover:bg-muted/30 transition-colors ${!course.isActive ? 'opacity-50' : ''}`}>
                            <td className="px-4 py-3 min-w-48">
                              <p className="font-medium text-sm text-foreground">{course.name}</p>
                              {course.shortName && <p className="text-xs text-muted-foreground">{course.shortName}</p>}
                              {!course.isActive && !canManage && <p className="text-xs text-amber-600">Waiting for an admin to publish</p>}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs capitalize text-muted-foreground">{course.level}</span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs text-muted-foreground">{course.mode}</span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs text-muted-foreground">{durationLabel(course) || '-'}</span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs font-semibold text-foreground">{formatCurrency(course.price, course.currency)}</span>
                            </td>
                            <td className="px-4 py-3">
                              <Toggle checked={course.featured} onChange={() => toggleField(course.id, 'featured', course.featured)} disabled={!canManage || toggling === course.id} />
                            </td>
                            <td className="px-4 py-3">
                              <Toggle checked={course.isActive} onChange={() => toggleField(course.id, 'isActive', course.isActive)} disabled={!canManage || toggling === course.id} />
                            </td>
                            <td className="px-4 py-3">
                              <Toggle checked={course.installmentsEnabled} onChange={() => toggleField(course.id, 'installmentsEnabled', course.installmentsEnabled)} disabled={!canManage || toggling === course.id} />
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-xs text-muted-foreground">
                                {course.installmentPlans?.length ?? 0} plan{(course.installmentPlans?.length ?? 0) !== 1 ? 's' : ''}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-xs text-muted-foreground">{course.sortOrder}</span>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                onClick={() => router.push(`/admin/courses/${encodeURIComponent(course.id)}/edit`)}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center gap-1">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 transition-colors">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                  .reduce<(number | '…')[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('…');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === '…' ? (
                      <span key={`e-${i}`} className="px-1 text-muted-foreground text-xs">…</span>
                    ) : (
                      <button
                        key={p}
                        onClick={() => setPage(p as number)}
                        className={`min-w-8 h-8 rounded-lg text-xs font-medium transition-colors border ${
                          page === p ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-muted text-foreground'
                        }`}
                      >
                        {p}
                      </button>
                    )
                  )}
                <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-40 transition-colors">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
      </>
      )}

    </div>
  );
}
