import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

// Serves a lab runtime file by its content hash. The lesson frame has no origin and sends no
// cookies, so the address itself is the key: it is only handed out with a lesson the learner may
// open, and cannot be guessed.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ hash: string; name: string[] }> }) {
  const { hash, name } = await params;
  if (!/^[a-f0-9]{32}$/.test(hash)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const file = await prisma.lmsAsset.findFirst({
    where: { hash, name: name.join('/') },
    select: { data: true, mime: true, name: true },
  });
  if (!file) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const inline = /^(text\/(javascript|css)|image\/)/.test(file.mime);
  return new NextResponse(Buffer.from(file.data), {
    headers: {
      'Content-Type': file.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      ...(inline ? {} : { 'Content-Disposition': `attachment; filename="${file.name.split('/').pop()!.replace(/[^\w.-]/g, '_')}"` }),
    },
  });
}
