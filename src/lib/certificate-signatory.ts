import { z } from 'zod';
import { prisma } from '@/lib/db';
import { cached, invalidateCache } from '@/lib/server-cache';

// Who signs Digitika certificates. Each field is resolved in this order:
//   1. the admin setting (Certificates, Signatory), stored in site_settings under SETTING_KEY;
//   2. the deploy environment (DIGITIKA_CERT_SIGNATORY_NAME, DIGITIKA_CERT_SIGNATORY_TITLE and
//      DIGITIKA_CERT_SIGNATURE_PNG_B64, the last one from the encrypted deploy secret);
//   3. the defaults below.
// The signature image is never committed to this public repo; its default lives in the deploy secret.

export const SETTING_KEY = 'certificate.signatory';

export const DEFAULT_SIGNATORY = {
  name: 'Bill Robinson',
  title: 'Director, Codevertex Africa Limited',
};

export type SignatorySource = 'admin' | 'environment' | 'default' | 'none';

export interface Signatory {
  name: string;
  title: string;
  signaturePng: Uint8Array | null;
  /** Where each value came from, for the admin screen. */
  sources: { name: SignatorySource; title: SignatorySource; signature: SignatorySource };
}

const storedSchema = z.object({
  name: z.string().optional(),
  title: z.string().optional(),
  // true hides the signature image even when one is configured lower down.
  hideSignature: z.boolean().optional(),
});

function envSignature(): Uint8Array | null {
  const b64 = process.env.DIGITIKA_CERT_SIGNATURE_PNG_B64?.replace(/\s+/g, '');
  return b64 ? new Uint8Array(Buffer.from(b64, 'base64')) : null;
}

async function loadStored() {
  const row = await prisma.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  if (!row) return null;
  const parsed = storedSchema.safeParse(row.value);
  return { ...(parsed.success ? parsed.data : {}), image: row.data ? new Uint8Array(row.data) : null };
}

export async function getSignatory(): Promise<Signatory> {
  let stored: Awaited<ReturnType<typeof loadStored>> = null;
  try {
    stored = await cached('certs:signatory', loadStored, { ttlMs: 5 * 60_000 });
  } catch (err) {
    console.warn('[certificate-signatory] setting unreadable, using environment and defaults:', err instanceof Error ? err.message : err);
  }

  const pick = (admin: string | undefined, env: string | undefined, def: string): [string, SignatorySource] => {
    if (admin?.trim()) return [admin.trim(), 'admin'];
    if (env?.trim()) return [env.trim(), 'environment'];
    return [def, 'default'];
  };
  const [name, nameSrc] = pick(stored?.name, process.env.DIGITIKA_CERT_SIGNATORY_NAME, DEFAULT_SIGNATORY.name);
  const [title, titleSrc] = pick(stored?.title, process.env.DIGITIKA_CERT_SIGNATORY_TITLE, DEFAULT_SIGNATORY.title);

  let signaturePng: Uint8Array | null = null;
  let sigSrc: SignatorySource = 'none';
  if (!stored?.hideSignature) {
    if (stored?.image) {
      signaturePng = stored.image;
      sigSrc = 'admin';
    } else {
      signaturePng = envSignature();
      if (signaturePng) sigSrc = 'default';
    }
  }
  return { name, title, signaturePng, sources: { name: nameSrc, title: titleSrc, signature: sigSrc } };
}

// ── Admin update ───────────────────────────────────────────────────────────

const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/;
export const MAX_SIGNATURE_BYTES = 300 * 1024;

export const signatoryPatchSchema = z.object({
  // Empty string clears the override, so the environment or default applies again.
  name: z.string().trim().max(80).optional(),
  title: z.string().trim().max(120).optional(),
  // A PNG data URL replaces the image; null drops the uploaded one (back to the default).
  signature: z.string().regex(PNG_DATA_URL, 'Upload a PNG image').nullable().optional(),
  hideSignature: z.boolean().optional(),
});

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

export async function updateSignatory(patch: z.infer<typeof signatoryPatchSchema>, updatedBy: string | null) {
  const row = await prisma.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  const current = storedSchema.safeParse(row?.value ?? {});
  const value = { ...(current.success ? current.data : {}) };
  if (patch.name !== undefined) value.name = patch.name || undefined;
  if (patch.title !== undefined) value.title = patch.title || undefined;
  if (patch.hideSignature !== undefined) value.hideSignature = patch.hideSignature;

  let data: Uint8Array<ArrayBuffer> | null | undefined;
  if (patch.signature === null) data = null;
  else if (patch.signature) {
    const buf = Buffer.from(PNG_DATA_URL.exec(patch.signature)![1], 'base64');
    if (buf.length > MAX_SIGNATURE_BYTES) throw new SignatoryError('The signature image must be under 300 KB');
    if (!PNG_MAGIC.every((b, i) => buf[i] === b)) throw new SignatoryError('The signature file is not a PNG');
    data = new Uint8Array(buf);
  }

  const json = JSON.parse(JSON.stringify(value));
  await prisma.siteSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value: json, data: data ?? null, mimeType: data ? 'image/png' : null, updatedBy },
    update: {
      value: json,
      updatedBy,
      ...(data !== undefined ? { data, mimeType: data ? 'image/png' : null } : {}),
    },
  });
  invalidateCache('certs:');
}

export class SignatoryError extends Error {}
