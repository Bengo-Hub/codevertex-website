import { z } from 'zod';

// Courses taught and certified on another organisation's platform (ICDL Workforce, Cisco
// Networking Academy and the like). Digitika enrols and teaches the learner, but the
// certificate is earned and issued on the provider's own LMS. For these courses staff record
// the provider's certificate link when the learner earns it; Digitika notifies the learner and
// guardian with that link, and every "download certificate" link opens it instead of a
// Digitika PDF. Plain module: client components import it too.

export const externalProviderSchema = z
  .object({
    /** The awarding body, shown to learners: "ICDL", "Cisco Networking Academy". */
    name: z.string().trim().min(2).max(80),
    /** Where learners sign in to study and collect the certificate. */
    lmsUrl: z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Use an https:// link').optional().or(z.literal('')),
  })
  .nullable();

export type ExternalProvider = { name: string; lmsUrl?: string };

/** The course's external provider, or null for a course certified by Digitika. */
export function externalProviderOf(metadata: unknown): ExternalProvider | null {
  const raw = (metadata as { externalProvider?: unknown } | null)?.externalProvider;
  const parsed = externalProviderSchema.safeParse(raw ?? null);
  if (!parsed.success || !parsed.data) return null;
  return { name: parsed.data.name, ...(parsed.data.lmsUrl ? { lmsUrl: parsed.data.lmsUrl } : {}) };
}

/** A provider certificate link: https only, so a typed javascript: or http link never reaches a learner. */
export const externalCertificateUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .regex(/^https:\/\/\S+$/, 'Paste the https:// link to the certificate on the provider site');

/** Common providers offered in the course editor; any other name can be typed. */
export const KNOWN_PROVIDERS = ['ICDL', 'Cisco Networking Academy', 'Microsoft Learn', 'AWS Skill Builder', 'Google Career Certificates'];
