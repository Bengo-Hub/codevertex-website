// Which applications the site takes right now. erp-api owns recruitment: an intake is open only
// while an open, public posting exists there (owner, 22 December 2026: applications only while a
// position is open, closed by default, so the inbox is not flooded). Opening an intake is
// publishing an internship posting in ERP > Recruitment; closing or deleting it closes the form.
// An unreachable ERP counts as closed. Vera (marketflow-ai internal/careers) reads the same route.
import { CAREER_TOPICS, ENQUIRY_GROUPS } from '../config/services';
import { ERP } from './constants';

export type Intake = { attachment: boolean; jobs: boolean };

export const CLOSED: Intake = { attachment: false, jobs: false };

type Posting = { title?: string; employment_type?: string };

/** An attachment or internship posting: its employment type, else its title. */
export function isAttachmentPosting(p: Posting): boolean {
  const t = `${p.employment_type ?? ''} ${p.title ?? ''}`.toLowerCase();
  return t.includes('intern') || t.includes('attach');
}

export function intakeFrom(postings: Posting[]): Intake {
  return { attachment: postings.some(isAttachmentPosting), jobs: postings.some((p) => !isAttachmentPosting(p)) };
}

/** Seconds a page or the contact route may reuse the answer. */
export const INTAKE_REVALIDATE = 300;

/** The open intakes, from erp-api's public postings; one attempt of at most 3 seconds. */
export async function careersIntake(fetcher: typeof fetch = fetch): Promise<Intake> {
  const url = `${ERP.apiBaseUrl.replace(/\/$/, '')}/api/v1/careers/${encodeURIComponent(ERP.tenant)}/postings`;
  try {
    const res = await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
      next: { revalidate: INTAKE_REVALIDATE },
    } as RequestInit);
    if (!res.ok) return CLOSED;
    const body = (await res.json()) as { data?: Posting[] };
    return intakeFrom(Array.isArray(body.data) ? body.data : []);
  } catch {
    return CLOSED;
  }
}

/** The contact form's topic groups: the careers topics only while that intake is open. */
export function enquiryGroupsFor(intake: Intake): typeof ENQUIRY_GROUPS {
  const open: Record<string, boolean> = { attachment: intake.attachment, job: intake.jobs };
  return ENQUIRY_GROUPS.map((g) => (g.topics === CAREER_TOPICS ? { ...g, topics: g.topics.filter((t) => open[t.value]) } : g)).filter(
    (g) => g.topics.length > 0,
  );
}

/**
 * The application the site refuses now, or null: an attachment (the form, the topic or the
 * message says so) while no attachment intake is open, or a job picked as the topic while no job
 * is open. A message that only mentions work ("employment records in the ERP") is never refused,
 * since a customer may write it; it is stored as before.
 */
export function refusedApplication(kind: string, jobTopic: boolean, intake: Intake): 'attachment' | 'job' | null {
  if (kind === 'attachment' && !intake.attachment) return 'attachment';
  if (kind === 'job' && jobTopic && !intake.jobs) return 'job';
  return null;
}
