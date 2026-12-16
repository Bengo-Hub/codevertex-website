import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, XCircle, Download } from 'lucide-react';
import { prisma } from '@/lib/db';
import { siteUrl } from '@/lib/certificates';
import { linkedInAddUrl } from '@/lib/badge-art';

export const metadata: Metadata = {
  title: 'Verify a certificate | Digitika Academy',
  robots: { index: false, follow: false },
};

export default async function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const cert = await prisma.certificate.findUnique({ where: { verifyToken: token } });
  const valid = Boolean(cert && !cert.revoked);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-4 pt-28 pb-16">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8 text-center space-y-5">
        {valid && cert ? (
          <>
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
            <div>
              <h1 className="text-xl font-bold">Certificate Verified</h1>
              <p className="text-sm text-muted-foreground mt-1">
                {cert.externalUrl
                  ? `Earned on ${cert.externalProvider ?? 'the provider'}'s platform through Digitika Academy.`
                  : 'This is a genuine Digitika Academy certificate.'}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-left text-sm space-y-1.5">
              <p><span className="text-muted-foreground">Student:</span> <span className="font-medium">{cert.studentName}</span></p>
              <p><span className="text-muted-foreground">{cert.pathId ? 'Career path:' : 'Course:'}</span> <span className="font-medium">{cert.courseName}</span></p>
              <p><span className="text-muted-foreground">Certificate No:</span> <span className="font-mono">{cert.certificateNumber}</span></p>
              {cert.externalProvider && <p><span className="text-muted-foreground">Awarded by:</span> <span className="font-medium">{cert.externalProvider}</span></p>}
              {cert.externalCredentialId && <p><span className="text-muted-foreground">Credential ID:</span> <span className="font-mono">{cert.externalCredentialId}</span></p>}
              <p><span className="text-muted-foreground">Issued:</span> {cert.issuedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
            <a
              href={`/api/certificates/${token}/pdf`}
              target="_blank"
              className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold"
            >
              <Download className="h-4 w-4" /> {cert.externalUrl ? `Open certificate on ${cert.externalProvider ?? 'provider site'}` : 'Download PDF'}
            </a>
            <a
              href={linkedInAddUrl({
                name: cert.courseName,
                issuedAt: cert.issuedAt,
                url: `${siteUrl()}/certificates/${token}`,
                certId: cert.externalCredentialId ?? cert.certificateNumber,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-primary"
            >
              Add to LinkedIn profile
            </a>
          </>
        ) : (
          <>
            <XCircle className="h-12 w-12 text-destructive mx-auto" />
            <div>
              <h1 className="text-xl font-bold">Certificate Not Found</h1>
              <p className="text-sm text-muted-foreground mt-1">
                This certificate link is invalid, expired, or has been revoked.
              </p>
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
