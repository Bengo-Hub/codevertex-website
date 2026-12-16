import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requirePermission } from '@/lib/auth/rbac';
import { isCourseScoped } from '@/lib/auth/course-scope';
import { digitikaPerm } from '@/lib/digitika-rbac-catalog';
import { assetCacheKey, assetHash, assetMime, MAX_ASSET_BYTES } from '@/lib/lms-assets';
import { invalidateCache } from '@/lib/server-cache';

const KIT_RE = /^[a-z0-9-]{1,40}$/;
const NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(\/[A-Za-z0-9_][A-Za-z0-9_.-]*){0,3}$/;

// GET /api/admin/lms-assets[?kit=name]: what is stored, without the files themselves.
export async function GET(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('content', 'manage'));
  if ('response' in guard) return guard.response;
  const kit = req.nextUrl.searchParams.get('kit');
  const assets = await prisma.lmsAsset.findMany({
    where: kit ? { kit } : {},
    orderBy: [{ kit: 'asc' }, { name: 'asc' }],
    select: { kit: true, name: true, hash: true, mime: true, size: true, updatedAt: true },
  });
  return NextResponse.json({ assets });
}

// PUT /api/admin/lms-assets?kit=da&name=data/sales_data.csv with the file as the body.
// A kit's code runs for every learner who opens its lessons, so instructors limited to their own
// courses may not replace it.
export async function PUT(req: NextRequest) {
  const guard = await requirePermission(req, digitikaPerm('content', 'manage'));
  if ('response' in guard) return guard.response;
  if (isCourseScoped(guard.session)) return NextResponse.json({ error: 'Only staff who manage every course can change lab files.' }, { status: 403 });
  const kit = req.nextUrl.searchParams.get('kit') ?? '';
  const name = req.nextUrl.searchParams.get('name') ?? '';
  if (!KIT_RE.test(kit) || !NAME_RE.test(name)) return NextResponse.json({ error: 'Invalid kit or file name' }, { status: 400 });

  const data = new Uint8Array(await req.arrayBuffer());
  if (data.length === 0) return NextResponse.json({ error: 'The file is empty' }, { status: 400 });
  if (data.length > MAX_ASSET_BYTES) return NextResponse.json({ error: 'The file is larger than 8 MB' }, { status: 413 });

  const values = { hash: assetHash(data), mime: assetMime(name), size: data.length, data };
  const row = await prisma.lmsAsset.upsert({
    where: { kit_name: { kit, name } },
    create: { kit, name, ...values },
    update: values,
    select: { kit: true, name: true, hash: true, size: true },
  });
  invalidateCache(assetCacheKey(kit));
  return NextResponse.json(row);
}
