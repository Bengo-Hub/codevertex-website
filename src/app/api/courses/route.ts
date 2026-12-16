import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const categoryId = url.searchParams.get('categoryId') ?? undefined;

  // One cached list, filtered here: a key per requested category would let a caller fill the cache.
  const all = await cached(
    'courses:api',
    () => prisma.course.findMany({ where: { isActive: true }, orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }] }),
    { ttlMs: 2 * 60_000 },
  );
  const courses = categoryId ? all.filter((c) => c.categoryId === categoryId) : all;

  return NextResponse.json(courses, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
  });
}
