import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, XCircle } from 'lucide-react';
import { prisma } from '@/lib/db';

// Public verify page for a digital badge, the link the learner shares (LinkedIn "Credential
// URL", WhatsApp, a CV). Token links are unguessable and kept out of search engines.
export const metadata: Metadata = {
  title: 'Verify a badge | Digitika Academy',
  robots: { index: false, follow: false },
};

const KIND_LABEL: Record<string, string> = {
  session: 'Session badge',
  level: 'Level badge',
  project: 'Project badge',
  recognition: 'Recognition',
};

export default async function VerifyBadgePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const badge = await prisma.badgeAward.findUnique({ where: { verifyToken: token } });
  const valid = Boolean(badge && !badge.revoked);
  const evidence = (badge?.evidence ?? {}) as { narrative?: string; url?: string };

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 pt-28 pb-16">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center space-y-5">
        {valid && badge ? (
          <>
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-linear-to-br from-amber-200 via-amber-100 to-violet-200 ring-4 ring-amber-300/60 text-5xl" aria-hidden>
              {badge.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={badge.imageUrl} alt="" className="h-20 w-20 rounded-full object-cover" />
              ) : (
                badge.emoji ?? '🏅'
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">{KIND_LABEL[badge.kind] ?? 'Badge'}</p>
              <h1 className="text-2xl font-bold mt-1">{badge.name}</h1>
              {badge.description && <p className="text-sm text-muted-foreground mt-2">{badge.description}</p>}
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-left text-sm space-y-1.5">
              <p><span className="text-muted-foreground">Earned by:</span> <span className="font-medium">{badge.studentName}</span></p>
              <p><span className="text-muted-foreground">Course:</span> <span className="font-medium">{badge.courseName}</span></p>
              <p><span className="text-muted-foreground">Issued:</span> {badge.issuedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              {badge.criteria && <p><span className="text-muted-foreground">How it is earned:</span> {badge.criteria}</p>}
              {evidence.narrative && <p><span className="text-muted-foreground">Evidence:</span> {evidence.narrative}</p>}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-600">
              <BadgeCheck className="h-4 w-4" /> Issued and verified by Digitika Academy, Codevertex
            </p>
          </>
        ) : (
          <>
            <XCircle className="h-12 w-12 text-destructive mx-auto" />
            <div>
              <h1 className="text-xl font-bold">Badge Not Found</h1>
              <p className="text-sm text-muted-foreground mt-1">This badge link is invalid or the badge has been revoked.</p>
            </div>
            <Link href="/digitika#courses" className="text-primary text-sm underline underline-offset-2">
              Browse Digitika courses
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
