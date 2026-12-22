// Which contact messages are not sales leads (owner, 2026-11-24): people asking for attachment,
// an internship or a job, and businesses offering their own services. They go to the applications
// store, never to MarketFlow's leads. The lists are configuration: ENQUIRY_JOB_KEYWORDS and
// ENQUIRY_SERVICE_OFFER_KEYWORDS (comma separated) replace the defaults below.

export type EnquiryKind = 'lead' | 'attachment' | 'job' | 'service_offer';

const DEFAULT_ATTACHMENT_KEYWORDS = [
  'attachment application', 'industrial attachment', 'attachment opportunity', 'attachment place', 'attachment position',
  'for attachment', 'for an attachment', 'internship', ' intern ', 'student attachment',
];
const DEFAULT_JOB_KEYWORDS = [
  'job opportunity', 'vacancy', 'vacancies', 'employment', 'hire me', 'my cv', 'my resume', 'curriculum vitae',
  'joining codevertex', 'join your team', 'interested in joining', 'looking for a job', 'apply for a position', 'position of',
];
const DEFAULT_SERVICE_OFFER_KEYWORDS = [
  'hi agency owner', 'we are a web development company', 'we’re a web development company', "we're a web development company",
  'our services include', 'outsource', 'white label partner', 'seo services', 'we offer our services', 'projects for clients worldwide',
];

// A phrase list misses the next wording ("apply for my attachments"), so these patterns also read
// how applicants write. They run on lower-case words with the punctuation removed. A file
// attachment ("see my attachment", "thanks for the attachment", "email attachments") is not one.
// marketflow-api's internal/modules/leads/nonlead.go and marketflow-ai's internal/ai/applicant.go
// hold the same patterns: change all three.
// APPLICANT_FILLER is the words a student puts before "attachment" ("an ICT attachment", "any
// computer science attachment", "a 3 months attachment"); "the attachment" stays a file.
const APPLICANT_FILLER = String.raw`( (a|an|any|some|my|our|his|her|industrial|student|school|college|university|ict|it|computer|science|engineering|\w+ months?|\w+ weeks?))*`;
const APPLICANT_PATTERNS: { kind: EnquiryKind; re: RegExp }[] = [
  { kind: 'attachment', re: /\b(apply|applying|applied|application|request|requesting|looking|seeking|searching|interested|opportunity|chance|place|position|placement|slot|space|vacancy|enquire|inquire|enquiring|inquiring)( \w+){0,2} (for|in|about|on)( (a|an|my|our|his|her|industrial|student|school|college|university|\w+ months?|\w+ weeks?|ict|it))* attachments?\b/ },
  { kind: 'attachment', re: /\battachments? (opportunit(y|ies)|places?|placements?|positions?|vacanc(y|ies)|slots?|program(me)?s?|applications?|students?|intake)\b/ },
  { kind: 'attachment', re: /\b(industrial|student|school|college) attachments?\b/ },
  { kind: 'attachment', re: /\b(intern|internships?|attachee)\b/ },
  // How chat visitors asked (17 to 22 December 2026), Swahili included.
  { kind: 'attachment', re: new RegExp(String.raw`\b(do|does|did) (you|u|ya|your \w+|codevertex|you guys)( \w+){0,2} (offer|take|accept|give|have)` + APPLICANT_FILLER + String.raw` attachments?\b`) },
  { kind: 'attachment', re: new RegExp(String.raw`\b(can|could|may|will) (i|we|my \w+) (get|have|secure|do|be given)` + APPLICANT_FILLER + String.raw` attachments?\b`) },
  { kind: 'attachment', re: /\battachments? (for|of) (\w+ )?(\d+|one|two|three|four|five|six|a few) (months?|weeks?)\b/ },
  { kind: 'attachment', re: /\b(\d+|one|two|three|four|five|six) (months?|weeks?) attachments?\b/ },
  { kind: 'attachment', re: /\b(computer science|information technology|ict|it|software|engineering|networking|accounting|business|marketing|electrical|data science|cyber ?security|science|technology|tvet|diploma|degree) attachments?\b/ },
  { kind: 'attachment', re: /\b(nafasi ya|nataka|natafuta|naomba|tunaomba|tafuta)( \w+){0,2} attachments?\b|\battachments? (kwenu|kwa kampuni|hapo kwenu)\b/ },
  { kind: 'job', re: /\b(am|i m|im|to|i) (apply|applying) for (a|an|the|any|your)( \w+){0,3} (jobs?|role|position|vacancy)\b/ },
];

/** The contact form's topics for applicants (CAREER_TOPICS in services.ts). */
const APPLICANT_TOPICS: Record<string, EnquiryKind> = { attachment: 'attachment', internship: 'attachment', job: 'job' };

/** MarketFlow's not_a_lead answer as an enquiry kind; anything it adds later is a job enquiry. */
export function applicationKind(notALead: string): EnquiryKind {
  return notALead === 'attachment' || notALead === 'service_offer' ? notALead : 'job';
}

function list(env: string | undefined, fallback: string[]): string[] {
  const v = (env ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return v.length ? v : fallback;
}

export const ENQUIRY_KEYWORDS = {
  attachment: list(process.env.ENQUIRY_ATTACHMENT_KEYWORDS, DEFAULT_ATTACHMENT_KEYWORDS),
  job: list(process.env.ENQUIRY_JOB_KEYWORDS, DEFAULT_JOB_KEYWORDS),
  serviceOffer: list(process.env.ENQUIRY_SERVICE_OFFER_KEYWORDS, DEFAULT_SERVICE_OFFER_KEYWORDS),
};

/**
 * Classifies a contact or chat enquiry. The attachment form is always an attachment application;
 * otherwise the topic and message are matched against the keyword lists (case-insensitive).
 */
export function classifyEnquiry(
  input: { form?: string; service?: string | null; message?: string | null },
  keywords = ENQUIRY_KEYWORDS,
): EnquiryKind {
  if (input.form === 'attachment') return 'attachment';
  const topic = APPLICANT_TOPICS[(input.service ?? '').trim().toLowerCase()];
  if (topic) return topic;
  const text = ` ${(input.service ?? '').toLowerCase()} ${(input.message ?? '').toLowerCase()} `.replace(/\s+/g, ' ');
  const has = (words: string[]) => words.some((w) => text.includes(w));
  if (has(keywords.attachment)) return 'attachment';
  if (has(keywords.job)) return 'job';
  if (has(keywords.serviceOffer)) return 'service_offer';
  const words = text.replace(/[^\p{L}\p{N}]+/gu, ' ');
  return APPLICANT_PATTERNS.find((p) => p.re.test(words))?.kind ?? 'lead';
}
