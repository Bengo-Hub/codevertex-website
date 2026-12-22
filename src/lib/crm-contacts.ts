import { marketflow, splitName } from '@/lib/marketflow';
import { isPlaceholderEmail } from '@/lib/learner-rules';

/** The people on one Digitika enrollment, as MarketFlow (the CRM) should know them. */
export interface EnrollmentContacts {
  studentId: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  courseName: string;
  guardian?: { name?: string | null; email?: string | null; phone?: string | null } | null;
  /** 'public_checkout' or 'staff_enrollment'. */
  channel: string;
}

/** Contact rows for bulk-import: the learner, and the parent or guardian who pays for a child.
 *  A row needs an email or a phone, since MarketFlow dedups on those. */
export function enrollmentContactRows(e: EnrollmentContacts) {
  const base = { source: 'digitika_enrollment', channel: e.channel, student_id: e.studentId, course: e.courseName };
  const rows: Record<string, unknown>[] = [];
  // A child without their own email carries a made-up placeholder; MarketFlow must never mail it.
  const learnerEmail = (e.email && !isPlaceholderEmail(e.email) ? e.email.trim() : '') || undefined;
  const learnerPhone = e.phone?.trim() || undefined;
  if (learnerEmail || learnerPhone) {
    rows.push({
      external_ref: `codevertex-website:digitika:${e.studentId}`,
      email: learnerEmail,
      phone: learnerPhone,
      ...splitName(e.fullName),
      contact_type: 'customer',
      metadata: { ...base, role: 'learner' },
    });
  }
  const g = e.guardian;
  const gEmail = g?.email?.trim() || undefined;
  const gPhone = g?.phone?.trim() || undefined;
  // A guardian sharing the learner's email is the same person to MarketFlow; one row is enough.
  if (g && (gEmail || gPhone) && !(gEmail && gEmail.toLowerCase() === learnerEmail?.toLowerCase())) {
    rows.push({
      external_ref: `codevertex-website:digitika:guardian:${e.studentId}`,
      email: gEmail,
      phone: gPhone,
      ...splitName(g.name),
      contact_type: 'customer',
      metadata: { ...base, role: 'guardian', learner: e.fullName },
    });
  }
  return rows;
}

/** Adds the enrollment's learner and guardian to MarketFlow contacts (matched by email or phone).
 *  One already there gets the name or phone the form collected where it had none. Best effort: a
 *  CRM outage never blocks or fails an enrollment. */
export async function syncEnrollmentContacts(e: EnrollmentContacts): Promise<void> {
  const rows = enrollmentContactRows(e);
  if (rows.length === 0) return;
  try {
    await marketflow.upsertContacts(rows, { fillEmpty: true });
  } catch (err) {
    console.error(`[crm] contact sync failed for ${e.studentId}:`, err);
  }
}
