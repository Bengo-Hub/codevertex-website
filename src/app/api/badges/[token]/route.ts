import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { badgeLink } from '@/lib/badges';
import { siteUrl } from '@/lib/certificates';

// GET /api/badges/[token]
// The badge as an Open Badges 3.0 shaped credential (unsigned: the verify page on our own
// domain is the proof). The learner's name is the only personal detail; no contacts, no ids.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await prisma.badgeAward.findUnique({ where: { verifyToken: token } });
  if (!b || b.revoked) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const base = siteUrl();
  const evidence = (b.evidence ?? {}) as { narrative?: string; url?: string };
  return NextResponse.json(
    {
      '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
      id: badgeLink(b.verifyToken),
      type: ['VerifiableCredential', 'OpenBadgeCredential'],
      issuer: { id: `${base}/digitika`, type: ['Profile'], name: 'Digitika Academy by Codevertex', url: `${base}/digitika` },
      validFrom: b.issuedAt.toISOString(),
      name: b.name,
      credentialSubject: {
        type: ['AchievementSubject'],
        name: b.studentName,
        achievement: {
          id: `${base}/digitika/${b.courseId}#badge-${b.badgeKey}`,
          type: ['Achievement'],
          achievementType: b.kind === 'level' ? 'Certificate' : 'Badge',
          name: b.name,
          description: b.description,
          criteria: { narrative: b.criteria },
          image: {
            id: b.imageUrl ? (b.imageUrl.startsWith('/') ? `${base}${b.imageUrl}` : b.imageUrl) : `${base}/api/badges/${b.verifyToken}/image?format=png`,
            type: 'Image',
          },
        },
      },
      ...(evidence.narrative || evidence.url
        ? { evidence: [{ type: ['Evidence'], ...(evidence.narrative ? { narrative: evidence.narrative } : {}), ...(evidence.url ? { id: evidence.url } : {}) }] }
        : {}),
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } }
  );
}
