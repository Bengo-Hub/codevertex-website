import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { prisma } from '@/lib/db';
import { badgeSvg } from '@/lib/badge-art';

// GET /api/badges/[token]/image[?format=png]
// The badge medallion: SVG by default (the verify page, the OB 3.0 credential), PNG for link
// previews and social cards, which do not take SVG. PNG leaves the emoji out: server renderers have
// no colour emoji font.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await prisma.badgeAward.findUnique({
    where: { verifyToken: token },
    select: { verifyToken: true, name: true, kind: true, emoji: true, courseName: true, revoked: true, course: { select: { shortName: true } } },
  });
  if (!b || b.revoked) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const png = req.nextUrl.searchParams.get('format') === 'png';
  const svg = badgeSvg({
    id: b.verifyToken,
    name: b.name,
    kind: b.kind,
    emoji: b.emoji,
    courseLabel: b.course?.shortName || b.courseName,
    noEmoji: png,
  });
  const cache = { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' };
  if (!png) return new NextResponse(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', ...cache } });
  const body = await sharp(Buffer.from(svg)).resize(600, 600).png().toBuffer();
  return new NextResponse(new Uint8Array(body), { headers: { 'Content-Type': 'image/png', ...cache } });
}
