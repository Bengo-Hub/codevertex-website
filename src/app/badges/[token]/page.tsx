import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, CalendarDays, Clock, GraduationCap, Layers, Share2, XCircle } from 'lucide-react';

function LinkedInMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="#0A66C2">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}
import { prisma } from '@/lib/db';
import { siteUrl } from '@/lib/certificates';
import { linkedInAddUrl, linkedInShareUrl } from '@/lib/badge-art';

// Public badge record, laid out like a Credly badge page: who it was issued to and when, the badge
// image, issuer, attribute chips, description, earning criteria, skills and a verification panel,
// with "Add to LinkedIn" for the learner (or a parent) to show it on a profile. Token links are
// unguessable and kept out of search engines.

const KIND_LABEL: Record<string, string> = {
  session: 'Session badge',
  level: 'Level badge',
  project: 'Project badge',
  recognition: 'Recognition',
};

async function load(token: string) {
  return prisma.badgeAward.findUnique({
    where: { verifyToken: token },
    include: { course: { select: { id: true, name: true, shortName: true, level: true, duration: true, mode: true, stack: true, audience: true } } },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const b = await load(token);
  const base = siteUrl();
  if (!b || b.revoked) return { title: 'Badge not found | Digitika Academy', robots: { index: false, follow: false } };
  const title = `${b.name}: ${b.course?.shortName ?? b.courseName}`;
  return {
    title: `${title} | Digitika Academy`,
    description: b.description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description: `${b.name} badge issued by Digitika Academy. ${b.description}`,
      url: `${base}/badges/${token}`,
      images: [{ url: `${base}/api/badges/${token}/image?format=png`, width: 600, height: 600, alt: `${b.name} badge` }],
    },
  };
}

const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export default async function VerifyBadgePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const badge = await load(token);
  const valid = Boolean(badge && !badge.revoked);

  if (!valid || !badge) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center space-y-4">
          <XCircle className="h-12 w-12 text-destructive mx-auto" />
          <h1 className="text-xl font-bold">Badge Not Found</h1>
          <p className="text-sm text-muted-foreground">This badge link is invalid or the badge has been revoked.</p>
          <Link href="/digitika#courses" className="text-primary text-sm underline underline-offset-2">Browse Digitika courses</Link>
        </div>
      </main>
    );
  }

  const base = siteUrl();
  const url = `${base}/badges/${token}`;
  const evidence = (badge.evidence ?? {}) as { narrative?: string; url?: string; scorePct?: number };
  const course = badge.course;
  const skills = (course?.stack ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const chips = [
    { icon: Layers, label: KIND_LABEL[badge.kind] ?? 'Badge' },
    course?.level ? { icon: GraduationCap, label: course.level.charAt(0).toUpperCase() + course.level.slice(1) } : null,
    course?.duration ? { icon: Clock, label: course.duration } : null,
    course?.audience ? { icon: CalendarDays, label: course.audience } : null,
  ].filter(Boolean) as { icon: typeof Layers; label: string }[];
  const criteria = [badge.criteria, evidence.narrative].filter(Boolean) as string[];

  return (
    <main className="min-h-screen bg-background pt-24 pb-16">
      {/* Issued-to strip */}
      <section className="border-y border-border bg-muted/40">
        <div className="max-w-5xl mx-auto px-4 py-6 flex flex-wrap items-center gap-4 justify-between">
          <div className="text-sm">
            <p>This badge was issued to <span className="font-semibold text-foreground">{badge.studentName}</span></p>
            <p className="text-muted-foreground">Date issued: {fmt(badge.issuedAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="#verify" className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400 underline underline-offset-4">
              <BadgeCheck className="h-4 w-4" /> Verify
            </a>
            <a
              href={linkedInAddUrl({ name: `${badge.name} (${course?.shortName ?? badge.courseName})`, issuedAt: badge.issuedAt, url, certId: badge.verifyToken })}
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold hover:border-primary"
            >
              <LinkedInMark className="h-4 w-4" /> Add to LinkedIn profile
            </a>
            <a href={linkedInShareUrl(url)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-semibold hover:border-primary">
              <Share2 className="h-4 w-4" /> Share
            </a>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 py-10 grid md:grid-cols-[320px_1fr] gap-10 items-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={badge.imageUrl ?? `/api/badges/${token}/image`}
          alt={`${badge.name} badge`}
          width={320}
          height={320}
          className="w-64 h-64 md:w-80 md:h-80 mx-auto"
        />
        <div className="space-y-5">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold font-serif text-foreground">{badge.name}</h1>
            <p className="mt-2 text-sm">
              Issued by <Link href="/digitika" className="text-primary underline underline-offset-2">Digitika Academy, Codevertex Africa Limited</Link>
            </p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {chips.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1.5 text-sm font-medium">
                <Icon className="h-4 w-4 text-muted-foreground" /> {label}
              </li>
            ))}
          </ul>
          {badge.description && <p className="text-base leading-relaxed text-foreground/90">{badge.description}</p>}
          {course && (
            <Link href={`/digitika/${course.id}`} className="inline-block text-sm text-primary underline underline-offset-2">
              Learn more about {course.shortName ?? course.name}
            </Link>
          )}

          {criteria.length > 0 && (
            <div>
              <h2 className="text-lg font-bold mb-2">Earning criteria</h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-foreground/90">
                {criteria.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </div>
          )}

          {skills.length > 0 && (
            <div>
              <h2 className="text-lg font-bold mb-2">Skills</h2>
              <ul className="flex flex-wrap gap-2">
                {skills.map((s) => (
                  <li key={s} className="rounded-full border border-border px-3 py-1 text-sm">{s}</li>
                ))}
              </ul>
            </div>
          )}

          <div id="verify" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <BadgeCheck className="h-4 w-4" /> Verified
            </p>
            <p>Issued by Digitika Academy, Codevertex Africa Limited, to {badge.studentName} on {fmt(badge.issuedAt)} for {badge.courseName}.</p>
            <p className="text-muted-foreground">
              Credential ID <span className="font-mono">{badge.verifyToken}</span>. Machine-readable record (Open Badges 3.0):{' '}
              <a href={`/api/badges/${token}`} className="underline underline-offset-2">JSON</a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
