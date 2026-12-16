import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db';
import { cached } from '@/lib/server-cache';

export const MAX_ASSET_BYTES = 8 * 1024 * 1024;
const CACHE_PREFIX = 'lms-assets:';

export const assetCacheKey = (kit: string) => `${CACHE_PREFIX}${kit}`;

export function assetHash(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex').slice(0, 32);
}

/** Address of a file. It carries the content hash, so browsers may keep it forever. */
export function assetUrl(asset: { hash: string; name: string }): string {
  return `/api/lms-assets/${asset.hash}/${asset.name.split('/').map(encodeURIComponent).join('/')}`;
}

const MIME: Record<string, string> = {
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json; charset=utf-8',
  ipynb: 'application/x-ipynb+json',
  txt: 'text/plain; charset=utf-8',
  sql: 'text/plain; charset=utf-8',
  py: 'text/plain; charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function assetMime(name: string): string {
  return MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

export interface LessonKit {
  js: string | null;
  css: string[];
  /** Short name used in lessons and tools, e.g. data/sales_data.csv, to its address. */
  files: Record<string, string>;
}

/** Everything the lesson frame must load for a kit. */
export async function lessonKit(kit: string): Promise<LessonKit> {
  return cached(assetCacheKey(kit), async () => {
    const rows = await prisma.lmsAsset.findMany({ where: { kit }, select: { name: true, hash: true }, orderBy: { name: 'asc' } });
    const out: LessonKit = { js: null, css: [], files: {} };
    for (const row of rows) {
      if (row.name === 'kit.js') out.js = assetUrl(row);
      else if (row.name === 'kit.css') out.css.push(assetUrl(row));
      else out.files[row.name] = assetUrl(row);
    }
    return out;
  }, { ttlMs: 60_000 });
}
