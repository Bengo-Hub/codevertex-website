'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
  CheckCircle2, Clock, Users, MapPin, Calendar, ChevronDown, ChevronUp,
  Download, ArrowRight, ArrowLeft, Share2, Check, BookOpen, Target,
  Star, Briefcase, GraduationCap, Award, TrendingUp, Zap, Code2, AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { type CourseCategory, ALUMNI_COMPANIES, COURSE_COVER_CREDITS, courseCover } from '@/config/courses';
import { type DbCourse } from '@/types/course';
import type { SeriesSummary } from '@/lib/course-series';
import { formatCurrency } from '@/lib/utils';
import { EnrollmentModal } from './EnrollmentModal';
import { CourseMindMap } from './CourseMindMap';
import { cn } from '@/lib/utils';
import { PhotoCredit } from '@/components/site/PhotoCredit';
import { durationLabel, isContinuous, showsAlumni } from '@/lib/course-mode';

interface CohortInfo {
  id: string;
  name: string;
  startDate: string;
  endDate: string | null;
  registrationFrom: string | null;
  registrationOpen: boolean;
  maxSlots: number;
  enrolledCount: number;
  availableSlots: number;
  isFull: boolean;
}

interface Props {
  course: DbCourse;
  category: CourseCategory;
  /** The levelled series this course belongs to, if any. */
  series?: SeriesSummary | null;
  /** Career paths this course is a step of. */
  paths?: { slug: string; name: string; step: number; steps: number; stage: string; next: string | null }[];
}

const LEVEL_CONFIG: Record<string, { label: string; steps: number; color: string }> = {
  beginner:     { label: 'Beginner',     steps: 1, color: 'bg-emerald-500' },
  intermediate: { label: 'Intermediate', steps: 2, color: 'bg-amber-500' },
  advanced:     { label: 'Advanced',     steps: 3, color: 'bg-rose-500' },
};

function fadeUp(delay = 0) {
  return {
    initial: { opacity: 0, y: 18 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.45, delay },
  };
}

export function CourseDetailClient({ course, category, series, paths = [] }: Props) {
  // Every page section below is DB-driven (Course row + Course.metadata), editable in /admin/courses.
  const meta = course.metadata ?? {};
  const plans = course.installmentsEnabled ? course.installmentPlans : [];
  const defaultPlanIdx = plans.findIndex(p => p.badge) >= 0 ? plans.findIndex(p => p.badge) : 0;

  const [showCurriculum, setShowCurriculum] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(defaultPlanIdx);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cohorts, setCohorts] = useState<CohortInfo[]>([]);
  // A continuous course has no cohorts: learners enrol and start any time.
  const continuous = isContinuous(meta);
  const [cohortsLoading, setCohortsLoading] = useState(!continuous);
  const [selectedCohortId, setSelectedCohortId] = useState<string | null>(null);

  useEffect(() => {
    if (continuous) return;
    fetch(`/api/courses/${course.id}/cohorts`)
      .then((r) => r.json())
      .then((data: CohortInfo[]) => {
        setCohorts(data);
        // Pre-select the first cohort that is actually enrollable (open for
        // registration and not full).
        const first = data.find((c) => c.registrationOpen && !c.isFull);
        if (first) setSelectedCohortId(first.id);
      })
      .catch(() => setCohorts([]))
      .finally(() => setCohortsLoading(false));
  }, [course.id, continuous]);

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (navigator.share) {
      try { await navigator.share({ title: course.name, text: course.description, url }); }
      catch { /* dismissed */ }
    } else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // A session course may hold two sessions a week, so its outline says "Session 1" itself.
  const bySession = /session/i.test(course.duration) || /^Session/.test(String(meta.curriculum?.[0]?.week ?? ''));
  const hasCurriculum = Boolean(meta.curriculum && meta.curriculum.length > 0);
  const hasInstallments = plans.length > 0;
  const hasTestimonials = Boolean(meta.testimonials && meta.testimonials.length > 0);
  const hasAlumni = showsAlumni(meta);
  const cover = courseCover(course, category);
  const level = LEVEL_CONFIG[course.level] ?? LEVEL_CONFIG.beginner;

  // Every cohort flag below is false for a continuous course, so none of the cohort
  // notices ("no open cohorts", "opens soon", "fully booked") can show on it.
  const hasActiveCohorts = !continuous && cohorts.length > 0;
  const openCohorts = cohorts.filter((c) => c.registrationOpen);
  const enrollableCohorts = openCohorts.filter((c) => !c.isFull);
  // Cohorts exist, but registration for none of them has opened yet (all upcoming).
  const noneOpenYet = hasActiveCohorts && openCohorts.length === 0;
  // Registration is open for some cohort(s), but every open one is fully booked.
  const allCohortsFull = hasActiveCohorts && openCohorts.length > 0 && enrollableCohorts.length === 0;
  const selectedCohort = cohorts.find((c) => c.id === selectedCohortId) ?? null;
  const canEnroll = continuous || (!!selectedCohort && selectedCohort.registrationOpen && !selectedCohort.isFull);
  // Earliest date registration opens, for the "opens soon" message.
  const nextOpensAt = noneOpenYet
    ? cohorts
        .map((c) => c.registrationFrom)
        .filter((d): d is string => !!d)
        .sort()[0] ?? null
    : null;

  return (
    <div className="min-h-screen bg-background pt-20">
      {/* Breadcrumb */}
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-20 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-2 text-sm">
          <Link href="/digitika" className="text-muted-foreground hover:text-primary transition-colors flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Digitika Academy
          </Link>
          <span className="text-border">/</span>
          <Link href={`/digitika?category=${course.categoryId}#courses`} className="hidden sm:inline text-muted-foreground hover:text-primary transition-colors shrink-0">
            {category.name}
          </Link>
          <span className="hidden sm:inline text-border">/</span>
          <span className="font-medium text-foreground truncate">{course.shortName ?? course.name}</span>
        </div>
      </div>

      {/* ── Hero ──────────────────────────────────────────────────────────────── */}
      <div className="py-12 px-4 sm:px-6 lg:px-8 bg-secondary border-b border-border">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">

            {/* Left: text */}
            <motion.div {...fadeUp(0)}>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium mb-4"
                style={{ background: `${category.color}18`, color: category.color }}
              >
                {category.name}
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-foreground tracking-tight leading-tight mb-3">
                {course.name}
              </h1>
              <p className="text-muted-foreground text-lg leading-relaxed mb-5">
                {course.longDescription ?? course.description}
              </p>

              {series && (
                <div className="mb-5 rounded-xl border border-border bg-background/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    {series.name}: Level {series.index + 1} of {series.levels.length}
                  </p>
                  <ol className="flex flex-wrap gap-2">
                    {series.levels.map((l, i) => (
                      <li key={l.id}>
                        <Link
                          href={`/digitika/${l.id}`}
                          aria-current={i === series.index ? 'page' : undefined}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
                            i === series.index
                              ? 'border-primary bg-primary/10 text-primary font-semibold'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <span className="font-semibold">{i + 1}</span> {l.shortName ?? l.name}
                        </Link>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Levels open in order: each one unlocks when you earn the certificate for the one before.
                    {series.index === 0 && ` Take the whole series for ${formatCurrency(series.bundleTotal, course.currency)}`}
                    {series.index === 0 && series.bundleTotal < series.bundleSubtotal && ` instead of ${formatCurrency(series.bundleSubtotal, course.currency)}`}
                    {series.index === 0 && '.'}
                  </p>
                </div>
              )}

              {paths.length > 0 && (
                <div className="mb-5 border-y border-border py-3 text-sm">
                  <p className="font-semibold text-foreground">Where this course takes you</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {paths.map((p) => (
                      <li key={p.slug} className="text-muted-foreground">
                        <Link href={`/digitika/paths/${p.slug}`} className="font-semibold text-primary underline underline-offset-2">{p.name}</Link>
                        {`, step ${p.step} of ${p.steps}.`}{p.next && ` Next: ${p.next}.`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Level indicator */}
              <div className="flex items-center gap-3 mb-5">
                <span className="text-xs font-semibold text-muted-foreground">Difficulty:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3].map(s => (
                    <div
                      key={s}
                      className={cn('h-2 w-8 rounded-full transition-colors', s <= level.steps ? level.color : 'bg-border')}
                    />
                  ))}
                  <span className="ml-2 text-xs font-bold text-foreground">{level.label}</span>
                </div>
              </div>

              {/* Meta chips */}
              <div className="flex flex-wrap gap-2 mb-6">
                {[
                  { icon: Clock,        label: durationLabel(course) },
                  { icon: BookOpen,     label: course.mode },
                  ...(meta.cohortSize && !continuous ? [{ icon: Users,    label: `${meta.cohortSize} slots per cohort` }] : []),
                  ...(meta.location   ? [{ icon: MapPin,   label: meta.location }] : []),
                  ...(meta.schedule   ? [{ icon: Calendar, label: meta.schedule }] : []),
                  ...(course.audience       ? [{ icon: GraduationCap, label: course.audience }] : []),
                  ...(meta.highlights ?? []).map((h) => ({ icon: Star, label: h })),
                ].map(({ icon: Icon, label }) => (
                  <div key={label} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-background border border-border text-sm text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="font-medium">{label}</span>
                  </div>
                ))}
              </div>

              {/* Quick outcome pills */}
              <div className="flex flex-wrap gap-1.5">
                {course.outcomes.slice(0, 4).map(o => (
                  <span key={o} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/8 border border-primary/20 text-[11px] font-semibold text-primary">
                    <CheckCircle2 className="h-3 w-3 shrink-0" /> {o}
                  </span>
                ))}
                {course.outcomes.length > 4 && (
                  <span className="px-2.5 py-1 rounded-full bg-secondary border border-border text-[11px] text-muted-foreground">
                    +{course.outcomes.length - 4} more
                  </span>
                )}
              </div>
            </motion.div>

            {/* Right: cover image card */}
            {cover && (
              <motion.div {...fadeUp(0.15)} className="flex flex-col gap-4">
                <div className="relative w-full rounded-2xl overflow-hidden border border-border shadow-2xl shadow-black/10 bg-card aspect-video">
                  <Image
                    src={cover}
                    alt={course.name}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    priority
                  />
                  {COURSE_COVER_CREDITS[cover] && <PhotoCredit credit={COURSE_COVER_CREDITS[cover]} />}
                </div>

                {/* Certificate badge */}
                <div className="flex items-center gap-3 p-4 rounded-xl bg-card border border-border">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <Award className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-foreground">You&apos;ll earn a certificate</p>
                    <p className="text-xs text-muted-foreground">It carries a link where any employer can check that it is genuine</p>
                  </div>
                </div>

                {/* Share */}
                <button
                  onClick={handleShare}
                  className="self-start flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary border border-border text-sm font-medium text-muted-foreground hover:text-primary hover:border-primary/30 transition-all"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
                  {copied ? 'Link copied!' : 'Share this course'}
                </button>
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {/* ── Key stats strip ───────────────────────────────────────────────────── */}
      <div className="border-y border-border bg-secondary/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-border">
            {[
              { icon: Clock,     label: 'Duration',    value: durationLabel(course) },
              { icon: TrendingUp, label: 'Level',      value: level.label },
              { icon: BookOpen,  label: 'Format',      value: course.mode.split(' ')[0] },
              { icon: Zap,       label: 'Outcomes',    value: `${course.outcomes.length} skills` },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-3 px-6 py-4">
                <Icon className="h-5 w-5 text-primary shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                  <p className="text-sm font-bold text-foreground">{value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Main content ──────────────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

          {/* Left: course content */}
          <div className="lg:col-span-2 space-y-12">

            {/* Outcomes */}
            <motion.section {...fadeUp(0)}>
              <h2 className="text-xl font-bold text-foreground mb-5 flex items-center gap-2">
                <Target className="h-5 w-5 text-primary" /> What you&apos;ll achieve
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {course.outcomes.map(o => (
                  <div key={o} className="flex items-start gap-3 p-3 rounded-xl bg-secondary/50 border border-border hover:border-primary/20 transition-colors">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
                    <span className="text-sm text-foreground">{o}</span>
                  </div>
                ))}
              </div>
            </motion.section>

            {/* Includes */}
            {course.includes.length > 0 && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-5">Everything included</h2>
                <div className="rounded-2xl border border-border bg-card overflow-hidden">
                  <div className="h-1 bg-primary" />
                  <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {course.includes.map(item => (
                      <div key={item} className="flex items-start gap-2.5 text-sm">
                        <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                        <span className="text-foreground">{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.section>
            )}

            {meta.mindMap && <CourseMindMap map={meta.mindMap} color={category.color} />}

            {/* Curriculum (if available) */}
            {hasCurriculum && (
              <motion.section {...fadeUp(0)}>
                <button
                  onClick={() => setShowCurriculum(!showCurriculum)}
                  className="w-full flex items-center justify-between text-xl font-bold text-foreground mb-2 hover:text-primary transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-primary" />
                    {bySession ? `${meta.curriculum!.length} sessions, one by one` : `${meta.curriculum!.length} weeks, one by one`}
                  </span>
                  {showCurriculum ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                </button>
                <p className="text-sm text-muted-foreground mb-4">
                  {showCurriculum ? 'Hide' : 'Show'} what each {bySession ? 'session' : 'week'} covers
                </p>

                {showCurriculum && (
                  <div className="space-y-3">
                    {meta.curriculum!.map((mod, idx) => (
                      <motion.div
                        key={mod.week}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        className="flex gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/20 transition-colors"
                      >
                        <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-xs font-bold bg-primary text-primary-foreground">
                          {typeof mod.week === 'number' ? `${bySession ? 'S' : 'W'}${mod.week}` : mod.week.replace(/^Session /, 'S')}
                        </div>
                        <div>
                          <p className="font-bold text-foreground text-sm mb-2">{mod.title}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {mod.topics.map(t => (
                              <span key={t} className="text-[10px] font-medium text-muted-foreground px-2 py-0.5 rounded-full bg-secondary border border-border">
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </motion.section>
            )}

            {/* Course structure (for courses without curriculum) */}
            {!hasCurriculum && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-5 flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" /> How this course works
                </h2>
                <div className="space-y-3">
                  {[
                    { icon: Users,       title: 'Instructor-led sessions', desc: course.duration.trim()
                      ? `${course.duration} of live, interactive classes with experienced instructors, ${course.mode.toLowerCase()}.`
                      : `Live, interactive classes with experienced instructors, ${course.mode.toLowerCase()}. Join any time and learn at your own pace.` },
                    { icon: Code2,       title: 'Hands-on practicals', desc: 'Every concept is applied immediately through guided lab work, real-world exercises, and project builds.' },
                    { icon: Target,      title: 'Targeted assessments', desc: 'Regular quizzes and milestone assessments keep you on track and prepare you for the final certification exam.' },
                    { icon: Award,       title: 'Certificate & portfolio', desc: 'Graduate with a Codevertex certificate and proof-of-work to show employers and clients.' },
                  ].map(({ icon: Icon, title, desc }, i) => (
                    <motion.div
                      key={title}
                      initial={{ opacity: 0, x: -8 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.07 }}
                      className="flex gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/20 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-bold text-foreground text-sm">{title}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Stack */}
            {course.stack && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                  <Code2 className="h-5 w-5 text-primary" /> Tech Stack
                </h2>
                <div className="flex flex-wrap gap-2">
                  {course.stack.split(',').map(tool => (
                    <span
                      key={tool}
                      className="px-3 py-1.5 rounded-full text-sm font-medium bg-secondary border border-border text-foreground hover:border-primary/30 transition-colors"
                    >
                      {tool.trim()}
                    </span>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Prerequisites */}
            {course.prerequisites.length > 0 && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-4">Prerequisites</h2>
                <div className="p-4 rounded-xl bg-secondary/50 border border-border space-y-2">
                  {course.prerequisites.map(p => (
                    <div key={p} className="flex items-center gap-2.5 text-sm text-muted-foreground">
                      <div className="w-1.5 h-1.5 rounded-full shrink-0 bg-primary" />
                      {p}
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Parents (kids & teens courses) */}
            {course.categoryId === 'kids' && (
              <motion.section {...fadeUp(0)}>
                <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 text-sm text-muted-foreground">
                  <p className="font-bold text-foreground mb-1">For parents</p>
                  Follow your child&apos;s progress, see results and pay fees anytime on the{' '}
                  <Link href="/digitika/parent" className="font-semibold text-primary underline underline-offset-2">parent portal</Link>
                  , using the Student ID and a one-time code. No account needed.
                </div>
              </motion.section>
            )}

            {/* What to bring */}
            {meta.requirements && meta.requirements.length > 0 && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-4">What to bring</h2>
                <div className="p-4 rounded-xl bg-secondary/50 border border-border space-y-2">
                  {meta.requirements.map(r => (
                    <div key={r} className="flex items-center gap-2.5 text-sm text-muted-foreground">
                      <div className="w-1.5 h-1.5 rounded-full shrink-0 bg-primary" />
                      {r}
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Career paths */}
            {course.careerPaths.length > 0 && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                  <Briefcase className="h-5 w-5 text-primary" /> Career Pathways
                </h2>
                <div className="flex flex-wrap gap-2">
                  {course.careerPaths.map(path => (
                    <span
                      key={path}
                      className="px-3 py-1.5 rounded-full text-sm font-medium border border-primary/30 bg-primary/5 text-primary"
                    >
                      {path}
                    </span>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Alumni companies */}
            {hasAlumni && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-2">Our graduates work at</h2>
                <p className="text-sm text-muted-foreground mb-6">Companies that have hired Digitika Academy graduates</p>
                <div className="flex flex-wrap items-center gap-8">
                  {ALUMNI_COMPANIES.map(co => (
                    <div key={co.name} className="grayscale hover:grayscale-0 opacity-50 hover:opacity-100 transition-all duration-300" title={co.name}>
                      <Image src={co.logo} alt={co.name} width={100} height={32} className="h-7 w-auto object-contain" />
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Testimonials */}
            {hasTestimonials && (
              <motion.section {...fadeUp(0)}>
                <h2 className="text-xl font-bold text-foreground mb-6">What graduates say</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {meta.testimonials!.map((t, i) => (
                    <motion.div
                      key={t.name}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.1 }}
                      className="p-5 rounded-2xl bg-card border border-border hover:border-primary/20 transition-colors"
                    >
                      <Star className="h-4 w-4 text-primary mb-3" />
                      <p className="text-sm text-muted-foreground leading-relaxed mb-4 italic">&ldquo;{t.quote}&rdquo;</p>
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full flex items-center justify-center text-primary-foreground bg-primary text-xs font-bold shrink-0">
                          {t.name.split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-foreground">{t.name}</p>
                          <p className="text-[11px] text-muted-foreground">{t.role} · {t.company}</p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* "Still have questions?" CTA section */}
            <motion.section {...fadeUp(0)}>
              <div className="rounded-2xl bg-primary/5 border border-primary/20 p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="flex-1">
                  <h3 className="font-bold text-foreground text-base mb-1">Still have questions?</h3>
                  <p className="text-sm text-muted-foreground">Our team is available Monday–Saturday, 8am–6pm EAT. We reply within the hour.</p>
                </div>
                <div className="flex gap-2 flex-wrap shrink-0">
                  <a
                    href="https://wa.me/254743793901"
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 rounded-xl bg-[#25D366] text-white text-sm font-bold hover:opacity-90 transition-opacity"
                  >
                    WhatsApp
                  </a>
                  <a
                    href="tel:+254743793901"
                    className="px-4 py-2 rounded-xl bg-secondary border border-border text-sm font-bold text-foreground hover:border-primary/30 transition-colors"
                  >
                    Call us
                  </a>
                </div>
              </div>
            </motion.section>
          </div>

          {/* Right: Pricing card (sticky) */}
          <div className="lg:col-span-1">
            <div className="sticky top-28 space-y-4">
              <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xl shadow-black/5">
                <div className="h-1.5 bg-primary" />
                <div className="p-6">

                  {hasInstallments ? (
                    <>
                      <h3 className="font-bold text-foreground text-base mb-4">Choose a payment plan</h3>
                      <div className="space-y-3 mb-6">
                        {plans.map((plan, idx) => (
                          <button
                            key={plan.label}
                            onClick={() => setSelectedPlan(idx)}
                            className={cn(
                              'w-full text-left p-4 rounded-xl border-2 transition-all',
                              selectedPlan === idx ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'
                            )}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className={cn('w-4 h-4 rounded-full border-2 flex items-center justify-center', selectedPlan === idx ? 'border-primary' : 'border-border')}>
                                  {selectedPlan === idx && <div className="w-2 h-2 rounded-full bg-primary" />}
                                </div>
                                <span className="text-sm font-bold text-foreground">{plan.label}</span>
                              </div>
                              {plan.badge && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary text-primary-foreground">{plan.badge}</span>
                              )}
                            </div>
                            <div className="ml-6 space-y-1">
                              {plan.payments.map(p => (
                                <div key={p.label} className="flex justify-between text-xs text-muted-foreground">
                                  <span>{p.label}</span>
                                  <span className="font-semibold text-foreground">{formatCurrency(p.amount, 'KES')}</span>
                                </div>
                              ))}
                            </div>
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between items-baseline mb-5 px-1">
                        <span className="text-sm text-muted-foreground">Total</span>
                        <span className="text-2xl font-bold text-foreground">
                          {formatCurrency(plans[selectedPlan]?.totalAmount ?? course.price, 'KES')}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="mb-6">
                      <p className="text-xs text-muted-foreground mb-1">Course fee</p>
                      <div className="text-3xl font-bold text-foreground mb-1">{formatCurrency(course.price, 'KES')}</div>
                      <p className="text-xs text-muted-foreground">one-time · M-Pesa & card accepted</p>
                    </div>
                  )}

                  {/* Cohort selection */}
                  {continuous && (
                    <div className="mb-4 p-3 rounded-xl bg-emerald-500/8 border border-emerald-500/20 flex items-start gap-2">
                      <Calendar className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                        Open all year. Enrol today and start at a time that suits you, no intake date to wait for.
                      </p>
                    </div>
                  )}

                  {!continuous && !cohortsLoading && hasActiveCohorts && (
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-muted-foreground mb-2">Select cohort</p>
                      <div className="space-y-2">
                        {cohorts.map((c) => {
                          const selectable = c.registrationOpen && !c.isFull;
                          return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={!selectable}
                            onClick={() => selectable && setSelectedCohortId(c.id)}
                            className={cn(
                              'w-full text-left p-3 rounded-xl border-2 transition-all text-sm',
                              !selectable
                                ? 'border-border bg-secondary/40 opacity-60 cursor-not-allowed'
                                : selectedCohortId === c.id
                                ? 'border-primary bg-primary/5'
                                : 'border-border hover:border-primary/30'
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {selectable && (
                                  <div className={cn('w-3.5 h-3.5 rounded-full border-2 shrink-0', selectedCohortId === c.id ? 'border-primary bg-primary' : 'border-border')} />
                                )}
                                <span className="font-semibold text-foreground text-xs leading-snug">
                                  {new Date(c.startDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                </span>
                              </div>
                              {c.isFull ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold">Full</span>
                              ) : !c.registrationOpen ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                                  {c.registrationFrom
                                    ? `Opens ${new Date(c.registrationFrom).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                                    : 'Opening soon'}
                                </span>
                              ) : (
                                <span className="text-[10px] text-muted-foreground">{c.availableSlots} slot{c.availableSlots !== 1 ? 's' : ''} left</span>
                              )}
                            </div>
                          </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!continuous && !cohortsLoading && !hasActiveCohorts && (
                    <div className="mb-4 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                        No upcoming cohorts are currently open. <a href="https://wa.me/254743793901" className="font-bold underline">Contact us</a> to get notified when the next cohort launches.
                      </p>
                    </div>
                  )}

                  {!cohortsLoading && noneOpenYet && (
                    <div className="mb-4 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">
                        Registration for the next cohort
                        {nextOpensAt ? ` opens ${new Date(nextOpensAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ' opens soon'}.
                        {' '}<a href="https://wa.me/254743793901" className="font-bold underline">Contact us</a> to reserve your spot early.
                      </p>
                    </div>
                  )}

                  {!cohortsLoading && allCohortsFull && (
                    <div className="mb-4 p-3 rounded-xl bg-rose-500/8 border border-rose-500/20 flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                        All current cohorts are fully booked. <a href="https://wa.me/254743793901" className="font-bold underline">Join the waitlist</a> to be first for the next intake.
                      </p>
                    </div>
                  )}

                  <Button
                    onClick={() => canEnroll && setEnrollOpen(true)}
                    className="w-full"
                    size="lg"
                    disabled={!canEnroll || cohortsLoading}
                  >
                    {continuous
                      ? 'Enroll Now'
                      : cohortsLoading
                      ? 'Loading…'
                      : !hasActiveCohorts
                      ? 'No Open Cohorts'
                      : noneOpenYet
                      ? 'Registration Opens Soon'
                      : allCohortsFull
                      ? 'All Cohorts Full'
                      : canEnroll
                      ? 'Apply Now'
                      : 'Select a Cohort'}
                    {canEnroll && <ArrowRight className="h-4 w-4" />}
                  </Button>

                  {meta.brochure && (
                    <Link
                      href={meta.brochure}
                      target="_blank"
                      className="flex items-center justify-center gap-2 mt-3 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Course Brochure
                    </Link>
                  )}

                  <p className="text-[11px] text-center text-muted-foreground mt-4 leading-relaxed">
                    Questions?{' '}
                    <a href="https://wa.me/254743793901" className="font-semibold text-primary hover:underline">WhatsApp us</a>
                    {' '}or call{' '}
                    <a href="tel:+254743793901" className="font-semibold text-primary hover:underline">+254 743 793 901</a>
                  </p>
                </div>
              </div>

              {/* Share card */}
              <div className="p-4 rounded-xl bg-secondary border border-border">
                <p className="text-xs font-bold text-foreground mb-2">Share this course</p>
                <div className="flex gap-2 flex-wrap">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`Check out this course: ${course.name} at Digitika Academy: https://codevertexafrica.com/digitika/${course.id}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 text-center px-3 py-2 rounded-lg bg-[#25D366] text-white text-xs font-bold hover:opacity-90 transition-opacity"
                  >
                    WhatsApp
                  </a>
                  <button
                    onClick={handleShare}
                    className="flex-1 text-center px-3 py-2 rounded-lg bg-background border border-border text-xs font-bold text-foreground hover:border-primary/30 transition-colors"
                  >
                    {copied ? '✓ Copied' : 'Copy link'}
                  </button>
                </div>
              </div>

              <Link
                href={`/digitika?category=${course.categoryId}#courses`}
                className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
              >
                <ArrowLeft className="h-4 w-4" /> More {category.name} courses
              </Link>
            </div>
          </div>
        </div>
      </div>

      {enrollOpen && (
        <EnrollmentModal
          course={course}
          category={category}
          cohortId={selectedCohortId ?? undefined}
          series={series && series.index === 0 ? series : null}
          onClose={() => setEnrollOpen(false)}
        />
      )}
    </div>
  );
}
