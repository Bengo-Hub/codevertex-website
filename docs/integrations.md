# Codevertex Website — Integrations

## 1. Treasury Payment Integration

### Overview

Digitika course payments flow through the Codevertex Treasury service (same system used by ordering-service, POS, and subscriptions). The website does **not** call Treasury API server-to-server — it performs a simple browser redirect to the Treasury pay page.

### Payment Flow

```
Enrollment Modal (Step 2)
→ "Proceed to Payment" clicked
→ POST /api/enrollments (saves pending record to DB)
→ window.open(TREASURY_PAY_URL + queryParams, '_blank')
→ User pays via M-Pesa or Paystack on Treasury UI
→ treasury.payment.succeeded (NATS) → treasury-subscriber.ts updates enrollment payment_status
```

### URL Construction

```typescript
const params = new URLSearchParams({
  amount:         String(course.price),
  tenant:         process.env.NEXT_PUBLIC_TREASURY_TENANT ?? 'codevertex',
  reference_id:   `digitika-${course.id}-${Date.now()}`,
  reference_type: 'digitika_enrollment',
  currency:       course.currency,
  description:    `Digitika — ${course.name}`,
  redirect_url:   `${window.location.origin}/digitika/success`,
  button_text:    'View My Enrollment',
  gateways:       'paystack,mpesa',
});
window.open(`${TREASURY_PAY_URL}?${params}`, '_blank');
```

### Environment Variables

```env
NEXT_PUBLIC_TREASURY_TENANT=codevertex
# Treasury pay URL is hardcoded in lib/constants.ts:
# TREASURY.payUrl = 'https://books.codevertexafrica.com/pay'
```

### Payment Confirmation (NATS, not HTTP webhook)

treasury-api has no outbound HTTP webhook dispatcher — it only publishes events over NATS
JetStream via the shared-events transactional outbox. Payment confirmation is consumed here by
`src/lib/treasury-subscriber.ts`, a durable JetStream consumer (`codevertex-website-treasury`)
filtered on subject `treasury.payment.succeeded`, started from `instrumentation.ts` when
`EVENTS_NATS_URL` is set.

On a matching event (`reference_type: "digitika_enrollment"`), the subscriber marks the next
installment paid, updates the enrollment, and publishes `digitika.payment.succeeded` (consumed
by notifications-api's `digitika_consumer` to send the payment receipt email).

**Idempotency note**: the event payload's `provider_reference` field is not guaranteed present
(omitted for cash/manual/till settlements) or unique — do not key dedup logic on it. The event
envelope's `id` is the reliable dedup key; see
[docs.codevertexafrica.com/platform-standards/idempotency-and-outbox](https://docs.codevertexafrica.com/platform-standards/idempotency-and-outbox).

**Idempotency since Dec 2026:** the claim is keyed on the treasury intent id
(`treasury-intent:<id>`) and written inside the same transaction as the payment
(`applyEnrollmentPayment`, option `claim`). It used to be committed first, on its own, so a payment
that then failed would have been acked as a "duplicate" on redelivery and lost. Claims written before the change are keyed on the event id and still count as seen.

**Attaching to the consumer:** `ensureDurableConsumer` (`src/lib/nats-consumer.ts`) reuses the
durable consumer as it stands and creates it only when it is missing. Calling `consumers.add()` on
every start failed with "consumer already exists" once the stored consumer gained a server-side
`inactive_threshold`, and the subscriber retried every 10 seconds without ever consuming (11 Dec 2026:
Brendah Chebet's KES 12,000 stayed pending until the fixed subscriber reattached and drained the
backlog of 1,337 events). If the
pod logs repeat "[treasury-subscriber] connect failed", payments are not being applied.

**A payment that never arrived:** Installments, "Apply online payment" (`POST
/api/admin/enrollments/{id}/reconcile` with the treasury intent id, `installments.manage`) reads
the intent from treasury, checks it succeeded, belongs to this enrollment and is in its currency,
and applies it under the same idempotency key. Nothing is booked in treasury, so it is the right
tool when the learner paid online; "Record payment" is only for money received outside the
website, as it books a new payment in treasury.

There is no `/api/webhooks/treasury` HTTP route — an earlier version of this integration assumed
one, but treasury never called it, and the working payment-confirmation path is the NATS
subscriber described above.

---

### Payments received outside the website (Oct 2026)

Bank deposits, cash, cheques and M-Pesa sent straight to the till are recorded by an admin
("Record payment" on the Enrollments and Installments pages, permission
`digitika.installments.manage`): `POST /api/admin/enrollments/{id}/payments`
`{ amount, method, reference, paidAt }`.

1. Treasury books it first: S2S `POST /api/v1/s2s/{tenant}/accounts/{receipt reference}/manual-payments`
   (a succeeded `account_payment` intent with source `codevertex-website`, in the course
   currency). Treasury refuses the same method and reference twice, which catches a slip
   entered twice. If treasury is down nothing is recorded.
2. `src/lib/enrollment-payments.ts applyEnrollmentPayment` applies it, the same allocator the
   treasury subscriber uses for online payments: the payment becomes the next unpaid
   installment at the amount received, and the balance is spread over the remaining
   installments, keeping their due dates. A shortfall moves onto later installments (or a new
   one on the same due date); an overpayment shrinks them and removes the ones no longer owed.
   A part-paid upfront enrollment gets a schedule (the payment, then the balance due in 28 days).
3. The student gets the usual receipt event, and portal accounts if it was the first payment.

Payment status follows the money and is never typed in. Only the allocator (a payment) and a
free course set `succeeded`; `PATCH /api/admin/enrollments/{id}` refuses `succeeded` and
`refunded` (refunds are made in treasury) and refuses any status change once money has been
received, so an enrollment can neither be marked paid with nothing in the books nor have real
payments hidden. With nothing received, an admin can still flip pending and failed (an
abandoned checkout). "Payment already collected" when enrolling a student goes through the same
treasury-first path and needs the method and a reference.

The old student-callable `POST /api/enrollments/{id}/sync` is gone: it marked installments paid
without treasury knowing.

### Payer, discount codes and CRM contacts (Dec 2026)

- **Who paid.** Every treasury receipt shows "Received from". A manual payment takes `payerName`
  from the Record payment dialog or the enrollment form; blank means the guardian on record, else
  the learner (`defaultPayerName`). Online checkout sends `customer_name` and `customer_phone` on
  the intent (the guardian for a child, else the learner). Treasury's receipt reads
  `customer_name`, then `payer_name`, so older manual intents show the payer too.
- **Discount codes.** Public checkout and the staff enrollment form share one code box
  (`src/components/digitika/DiscountCodeField.tsx`) and one server check
  (`src/lib/discount-codes.ts resolveDiscount`). The price always comes from the course row, never
  from the browser, and the enrollment stores the rule, code and shillings taken off. A code's use
  count is the enrollments linked to it.
- **Installment amounts.** A scaled plan rounds each payment but the last to the nearest 1,000
  (the nearest 100 below 1,000), and the last takes the remainder, so KES 5,000 on a two-payment
  plan is 3,000 then 2,000.
- **Methods.** One list of manual methods (`src/lib/manual-payment-methods.ts`) feeds both forms
  and the server routes.
- **CRM.** Each enrollment adds the learner and the paying guardian to MarketFlow contacts when
  they are new (`src/lib/crm-contacts.ts`, `POST /internal/contacts/bulk-import`). MarketFlow
  matches on email or phone, so an existing contact is kept as it is. A child's placeholder
  email is never sent. A failed sync is logged and never blocks the enrollment.

## 2. Vera Chatbot (marketflow-ai widget)

**Superseded architecture note:** this section previously described a direct Anthropic API call
from a `/api/chat/route.ts` handler in this repo. That route no longer exists — Vera has since
moved to a standalone, embeddable widget backed by its own service (`marketflow-ai`), shared
across every Codevertex property, not something this repo calls directly. Documenting the
current shape below.

### Embedding

```tsx
// src/app/layout.tsx
<script
  async
  src="https://marketflow.codevertexafrica.com/widget/chat.js"
  data-tenant="codevertex"
  data-mode="platform"
  data-business-type="codevertex"
  data-api-url="https://marketflowai.codevertexafrica.com"
  data-primary-color="#9100B0"
  data-accent-color="#b800e0"
  data-widget-title="Vera"
  data-whatsapp="254743793901"
  data-phone="+254743793901"
/>
```

The widget script (served by `marketflow-ui`) renders the chat bubble/panel client-side and talks
directly to `marketflowai.codevertexafrica.com` (the `marketflow-ai` backend) — this website never
proxies or calls an LLM API itself.

### Backend (marketflow-ai)

A Go service, not a Next.js API route. LLM calls are Groq-primary (OpenAI-compatible endpoint),
with Claude and a local Ollama model as configured fallbacks:

| Role | Model | Provider |
|---|---|---|
| Main response generation | `llama-3.3-70b-versatile` | Groq |
| Intent routing / classification | `llama-3.1-8b-instant` | Groq |
| Fallback | `claude-haiku-4-5-20251001` | Anthropic |

It runs a tool-calling agent loop (not a single system-prompt completion) — tools include, among
others, requesting a platform integration (eTIMS and beyond) on the visitor's behalf, which files
an `IntegrationRequest` in auth-api and notifies the platform team via the same Slack/email
pipeline used elsewhere in the fleet. See `marketflow-ai/internal/agent/tools/` and
`marketflow-ai/internal/ai/router.go` for the current tool/intent set — this doc intentionally
doesn't duplicate that list since it changes independently of this website.

### Escalation

When a visitor wants a human, the agent directs them to WhatsApp — `data-whatsapp`/`data-phone`
above are exactly the contact details it escalates to.

---

## 3. Auth Service (SSO) Integration

### Current State

The marketing website does **not** enforce authentication. It links to the SSO portal for existing clients.

```typescript
// lib/constants.ts
export const SSO_URL = 'https://accounts.codevertexafrica.com';
```

```tsx
// Navbar.tsx
<Link href={SSO_URL} target="_blank">Client portal →</Link>
```

### Student and parent accounts (Oct 2026)

Students and parents have SSO accounts in auth-api under the platform tenant (`codevertex`),
with roles kept apart from staff:

| Role | Who | How the account is made | Where they go |
|------|-----|-------------------------|---------------|
| `student` | the learner | `src/lib/portal-accounts.ts` once the enrollment is confirmed | `/student` |
| `parent` | guardian of a learner under 18 | same run, from the guardian on the student record | `/digitika/parent`, picks a child (see section 8) |
| `digitika_admin`, `digitika_staff`, `digitika_instructor` | Digitika team | admin Users page only | `/admin`, by permission |

Staff access (Dec 2026):

- A `digitika_*` SSO role held in the codevertex tenant maps to the local Digitika role on every
  sign-in (`resolveDigitikaSession`, `ssoDigitikaRoleCode`); the same role name in a customer
  tenant grants nothing. A role set on the admin Users page also stays.
- `/admin` is a role-based dashboard (`RoleDashboard`) open to every staff member. Its sections
  follow the permissions, each backed by its own guarded API: Teaching (`classroom.view`,
  `/api/admin/dashboard/teaching`: courses with learners, progress, unanswered Q&A, recent badges,
  links into Classroom and Course Content) and Business (`dashboard.view`, `/api/admin/stats`).
  It used to require `dashboard.view`, so instructors were sent to Access Denied straight after
  sign-in. Every other admin page keeps its own permission.
- Every refused API call is logged: `[rbac] 403 <method> <path> user=<email> role=<code>
  needs=<permission>`, so a "no access" report can be traced from the pod logs.
- Course scope (`src/lib/auth/course-scope.ts`): anyone holding `courses.manage` (Digitika Admin,
  Digitika Staff) or the platform bypass works on every course. Anyone else, an instructor in
  practice, works only on the courses they are assigned to (`course_instructors`) or created
  (`courses.created_by`). This covers the course list and editor, modules, lessons, quizzes,
  Q&A, announcements, grades, achievements, cohorts, certificates, enrollments, students and the
  Teaching dashboard. A course outside the scope answers 403 and is logged with `not assigned`.
- Admins assign instructors on the course editor's Instructors tab
  (`PUT /api/admin/courses/{id}/instructors`, `courses.manage`).
- An instructor can create a course. It starts hidden, unfeatured and without installments, the
  creator is assigned to it, and a Digitika admin sets the price and publishes it. On an
  instructor's save the server drops price, currency, publishing, featured, installments, sort
  order, category and the series link (`stripManagerOnlyFields`).
- No escalation (`src/lib/auth/escalation.ts`): a Digitika admin can assign a role, or put a
  permission on a role, only when they hold every permission involved, and cannot change,
  remove or edit someone or something wider than themselves, or change their own role. The
  platform super admin is never limited.

Course series (`src/lib/course-series.ts`, `src/lib/series-enrollment.ts`):

- Levels of one programme share `Course.metadata.series {key, name, level, bundleDiscountPct}`,
  set on the course editor's Pricing tab. ICDL Levels 1 to 5 and Scratch Levels 1 to 3 group by
  default (`SERIES_DEFAULTS`) until metadata says otherwise; `series: null` takes a course out.
- The catalog card and the course page name the series and the level; the page links every level.
- Level 1's checkout offers "this level" or "all levels". All levels is one payment or one plan
  at the bundle price: the sum of the level prices less the discount set on Level 1. Discount
  codes apply to single levels only. The Level 1 enrollment carries the payment and the
  schedule (`bundle_id` = its own id); every later level gets its own enrollment with amount 0,
  plan `bundle` and the same `bundle_id`, and follows Level 1's payment status
  (`applyEnrollmentPayment`, admin status changes through `syncBundleStatus`).
- Level N opens in the classroom when the learner holds a live certificate for level N-1, or an
  admin opens it (Classroom, Grades, "Open level now", `level_unlocks`, `enrollments.manage`).
  Content, lesson completion and quiz attempts all check this; free previews stay open.

"Confirmed" means the first payment cleared (treasury subscriber), a free course, an admin
marking the enrollment paid, or an admin recording a deposit. Abandoned checkouts never create
accounts.

Provisioning calls auth-api `POST /api/v1/s2s/tenants/{platform tenant id}/members` with
`roles`, `merge_roles: true` (a learner who is also staff keeps their staff roles) and
`skip_welcome: true`. auth-api returns the real auth user id, stored on
`StudentUser.ssoUserId` (or `guardianSsoUserId` for the parent), and a temporary password only
when the account is new. The website publishes `digitika.account.created`; notifications-api sends `digitika/portal_account`
with the login link and that password by email, and a WhatsApp notice (no password) when the
account owner has a phone. auth-ui makes the person choose their own password on
first sign-in, even when they arrive through the website's redirect.

Resend access: the Students admin page has a key button on any student with a portal account,
or with a paid enrollment and a real email address. In the second case the account is created first.
It calls `POST /api/admin/students/{id}/resend-access` with `{who: "student" | "parent"}`, which
asks auth-api `POST /api/v1/s2s/tenants/{tenant}/members/{user}/portal-password` for a new
temporary password and republishes `digitika.account.created`, so the person gets the credentials
by email and the account notice on WhatsApp again. auth-api only allows it while the person is
still on the temporary password and holds only student or parent roles; a person who already
chose their own password gets a clear message and should use the password reset email.

Claims on `ssoUserId` and `guardianSsoUserId` are conditional updates, so repeated payment
events never send credentials twice. A new guardian email on a later enrollment clears
`guardianSsoUserId`, and the new guardian gets their own account.

Students are matched to their SSO account by email. Student emails are stored lowercased;
`findStudentByEmail` also finds older rows that kept capitals. A signed-in account with no
student record goes to the parent portal when it is someone's guardian, else sees "No
enrollment on this account".

## 4. PostgreSQL Database

### Connection

```typescript
// lib/db.ts
import { Pool } from 'pg';

let pool: Pool;

export function getDB(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}
```

### Usage in Route Handlers

```typescript
import { getDB } from '@/lib/db';

const db = getDB();
const { rows } = await db.query(
  'INSERT INTO enrollments (...) VALUES ($1, $2, ...) RETURNING id',
  [courseId, courseName, ...]
);
```

### Production Database

- **Engine:** PostgreSQL 17
- **Host:** PostgreSQL service in Kubernetes `infra` namespace
- **Connection:** Via `DATABASE_URL` secret (pgBouncer connection pooling in cluster)
- **Schema migration:** Apply `scripts/schema.sql` on first deploy; manual for now
- **Planned:** Migrate to Prisma with Atlas migrations in Sprint 8

---

## 5. Shared UI Lib (Future)

The `@bengo-hub/shared-ui-lib` package provides `TreasuryPaymentModal` — an iframe-embedded payment modal used in ordering-frontend and pos-ui.

**Current decision:** Not used in codevertex-website. Reasons:
1. Marketing site uses simple treasury redirect, not embedded modal
2. Avoids npm package auth complexity for public marketing site
3. Simpler UX: opens new tab, keeps main page unaffected

**If embedded payment is needed in future:**
```typescript
import { TreasuryPaymentModal } from '@bengo-hub/shared-ui-lib/payments';

<TreasuryPaymentModal
  open={modalOpen}
  onOpenChange={setModalOpen}
  paymentIntentId={intentId}
  tenantSlug="codevertex"
  amount={course.price}
  currency="KES"
  allowedMethods="paystack,mpesa"
  onPaymentConfirmed={(result) => { /* update enrollment */ }}
/>
```

Registry: `https://npm.pkg.github.com` (requires `NPM_TOKEN` / `GH_PAT`)

---

## 6. Notifications (email and WhatsApp)

`src/lib/events.ts` publishes platform-standard envelope events to NATS subject `digitika.{event_type}`.
notifications-api's `digitika_consumer` is the only sender (no HTTP fallback, so nothing is sent twice
or worded differently). Events: `enrollment.confirmed`, `payment.succeeded`, `installment.reminder`,
`account.created`, `access_code.requested`, `contact.received`, `certificate.issued`, `badge.awarded`,
`project.marked`. Learner events
carry the learner's and the guardian's contacts (`src/lib/notice-contacts.ts`; a child's placeholder
email is never sent), and the consumer tells each person on the email and WhatsApp contacts they have,
so for a minor both the child and the parent are reached. SMS is not used.

Reminders (`src/lib/installment-reminders.ts`, run daily at 08:00 by the `digitika-installment-reminder`
CronJob and by the admin's manual Send reminder): an installment is reminded when it is unpaid and due
within 3 days or overdue, at most once a day before the due date and every 3 days once overdue. The
installment row decides whether it is owed: the enrollment's own status is already `succeeded` after the
first payment, so it never does (the old check skipped every part-paid enrollment, so no installment
reminder was ever sent). A row is marked reminded only after the event was published, so a NATS outage
retries on the next run. Batches of 100 by id, at most 2,000 per run, served by the `(status, due_date)`
index.

Trigger for the payment receipt: `treasury.payment.succeeded` (NATS) -> `treasury-subscriber.ts` ->
`publishInstallmentPaid`.

### Contact form (Oct 2026)

The contact page and the attachment application both post to `/api/contact`. Phone is required on
both: `normalisePhone` (`src/lib/phone-countries.ts`) stores it as `+254...` and rejects anything that
is not a real number for its country. The route saves the `contact_submissions` row, publishes
`digitika.contact.received` and waits for the publish; when it reaches NATS the row's `notice_sent_at`
is set. A row without it shows "Not sent" in `/admin/contacts`, where Resend
(`POST /api/admin/contacts/{id}/resend`, `contacts.manage`) publishes it again.

The payload carries `serviceLabel`, the readable topic name from `ENQUIRY_TOPICS` in
`src/config/services.ts`, and `source` (`contact` or `attachment`). notifications-api then sends:

- the visitor: email `digitika/contact_form_reply` and WhatsApp `codevertex_enquiry_received_v1_btn`
  (name and topic, "Visit our website" button to `codevertexafrica.com/services`);
- the team: email `platform/website_enquiry` to `PLATFORM_ALERT_EMAILS` on notifications-api (the
  same inbox as the new-tenant alert), with the phone, topic, message and a link to `/admin/contacts`.

Until Meta approves `codevertex_enquiry_received_v1_btn`, WhatsApp is skipped and both emails still go.

---

## 7. Course Catalog Data Model (DB single source of truth)

- Every section of `/digitika/[courseId]` comes from the `courses` row. Page-only content lives in `Course.metadata` (JSON, shape `CourseMetadata` in `src/types/course.ts`): `curriculum`, `mindMap` (a centre and its branches, drawn by `CourseMindMap`; null hides it), `testimonials`, `showAlumni`, `enrollmentMode`, `brochure`, `location`, `cohortSize`, `ageRange`, `schedule`, `requirements`, `highlights`. Keys starting with `_` are system-owned (`_seedVersion`, `_alumniDefaultOn`).
- Categories live in the `course_categories` table (name, tagline, description, colour, fallback cover, sort order, visible). The seed creates the six defaults from `src/config/course-categories.ts` once and never overwrites them; the same list is the fallback when the DB cannot be read. Server code reads them with `getCourseCategories()` / `getCourseCategory()` in `src/lib/course-categories.ts`. A hidden category hides its courses from the catalog, hero and home teaser, but the course pages stay reachable. A category with courses cannot be deleted (409), only hidden.
- `enrollmentMode`: `cohort` (default) means learners pick an open cohort of that course and the course needs a duration; `continuous` means no cohort and an optional duration (shown as "Start anytime" when empty). `POST /api/enrollments` enforces it: a cohort course without a cohort is refused, a cohort from another course is refused, and a continuous course drops any cohort sent. The Cohorts admin page does not offer continuous courses.
- `showAlumni` is on unless an admin sets it to false. The seed turned it on once for every course that had `false` from the old form default (marker `_alumniDefaultOn`).
- Merging courses: add `old: 'new'` to `COURSE_MERGES` in `prisma/seed/courses.ts`, a redirect in `next.config.ts`, and take the old id out of the seed and the default career paths. At the next start the seed moves enrollments, cohorts and discount rules, updates the career paths and deletes the old row (`prisma/seed/course-merges.ts`). Move the lessons first: the old ones go with the row. A course that holds learner progress, marks, badges, certificates or questions is kept, and the log says so.
- A module whose title starts with `Extra: ` is optional. It counts towards neither progress nor the certificate (`isExtraModule` in `src/lib/learner-rules.ts`).
- Cover image fallback (`courseCover()`): the course's own image, then the built-in cover for its id, then its category's fallback cover. The admin cover field suggests the known covers and previews the image, flagging a broken path.
- `src/config/courses.ts` holds shared helpers only (`courseCover`, `planKey`, `findInstallmentPlan`, `computeDueDates`, cover map and credits). No per-course data.
- Staff preview: "View as learner" in `/admin/content` opens `/digitika/[courseId]/learn?view=staff` (add `&lesson=<id>` for one lesson). It reads `GET /api/admin/courses/[id]/preview`, which needs the content view permission within the staff member's course scope, works for hidden courses, returns quiz answers, and never writes learner progress.
- Admin: `/admin/courses` has a Courses view and a Categories view (create, edit, hide, delete categories; `GET/POST /api/admin/course-categories`, `PATCH/DELETE /api/admin/course-categories/[id]`, same `courses` view/manage permissions). The course editor has four tabs (Details, Page content, Curriculum, Pricing); Details holds the "How learners join" choice (Cohorts or Continuous). "Import from LMS modules" builds the curriculum from the course's LMS modules and lessons so the website outline matches what is delivered.
- API: `POST /api/admin/courses`, `PATCH /api/admin/courses/[id]` share one Zod schema (`src/lib/course-schema.ts`). Metadata patches are merged, so system keys survive.
- Page cache (Dec 2026): public pages still render per request, but their reads go through `cached()` in `src/lib/server-cache.ts`, an in-process stale while revalidate cache. Courses, counts and categories are kept for 2 to 5 minutes (`courses:*`), projects and the blog for 5 minutes (`projects:*`, `blog:*`) and the customer logo wall for 15 minutes (`home:tenants`). A stale value is served at once while one refresh runs; a failed load is never cached and a failed refresh keeps the old value and waits 30 seconds. Every admin write to courses, categories, content imports, projects and blog posts drops its prefix, so the change shows at once on that pod and within the TTL on the others.
- Kids & Teens category (`kids`): Tech Explorers (6-10, KES 8,000), Young Innovators: Game Development & Python (10-16, KES 15,000), Young Innovators: Robotics, IoT & AI (10-16, KES 15,000). Module mix benchmarked against Kenyan providers and the KICD coding / digital literacy strands.

---

## 8. Parent Portal (account or one-time code)

Route: `/digitika/parent`. Parents track progress and pay fee arrears either with their parent account (signed in, they pick a child) or with the Student ID plus a one-time code. Both ways end in the same `cv_parent` session for one child, so overview and pay have one code path.

| Step | Endpoint | Notes |
|------|----------|-------|
| Request code | `POST /api/parent/request-code` `{ studentId }` | 6-digit code sent to the parent or guardian on file (the learner when there is none), by email and WhatsApp (`auth_otp`, platform number) through the `digitika.access_code.requested` event. Returns masked destinations only. |
| Verify | `POST /api/parent/verify` `{ studentId, code }` | Sets `cv_parent` cookie (httpOnly, SameSite=Strict, 30 min, purpose-scoped HMAC). |
| Overview | `GET /api/parent/overview` | Per-course progress (one grouped SQL query, `src/lib/student-progress.ts`), badges, offline test marks, quiz results, certificates, announcements, balances and arrears. No email, phone or DOB returned. |
| Pay | `POST /api/parent/pay` `{ enrollmentId, installmentNo? }` | Server builds the treasury pay link; amount comes from the DB; only the session student's enrollments. |
| Sign out | `POST /api/parent/logout` | Clears the cookie. |
| Account children | `GET /api/parent/account` | Signed-in parent account: children whose `guardianEmail` is the account email (indexed), names and Student IDs only. |
| Open a child | `POST /api/parent/account` `{ studentId }` | Same session as Verify, only for a child that named this account; "not yours" and "no such student" both answer 404. |

Security and data protection (Kenya Data Protection Act 2019 principles): codes are random, single-use, expire in 5 minutes, stored only as a keyed HMAC, max 5 guesses per code; rate limits of 3 codes per student per hour and 10 requests per IP per hour, DB-backed (`parent_access_codes`, IP stored as a keyed hash) so they hold across pods; every request is an audit row, pruned after 30 days. Requires `SESSION_SECRET`, `INTERNAL_SERVICE_KEY` and `NOTIFICATIONS_API_URL`. `SESSION_SECRET` lives in the `codevertex-website-secrets` cluster secret and is generated once (then preserved) by devops-k8s `scripts/infrastructure/create-service-secrets.sh` during the website deploy; without it every code request and every website SSO session fails with a 500 ("SESSION_SECRET must be set in production" in the pod log, 2026-10-20 incident).

Account emails: the portal account email (`digitika/portal_account`, temporary password) is exempt from notifications-api's unverified-account email gate, because a new learner or guardian account is unverified by definition. Resending access reissues the password, so only the newest email works; the older email's password stops working at once.

Related hardening: `GET /api/enrollments/[id]/summary` now requires `?reference=DGT-{id}-DGT-{studentId}` (the receipt reference); previously any sequential id exposed another student's details.

---

## 8a. Badges, assessments and certificates (Dec 2026)

Badges follow the Open Badges 3.0 model (1EdTech): an achievement with criteria, evidence, the issuer and a public verify link. This matches what kids' coding schools do (Code Ninjas belts, Tynker activity badges with level certificates, Code Club path certificates): a small badge per session, a milestone badge per level and a certificate per level.

| Piece | Where |
|------|------|
| Definitions | `Course.metadata.badges` (`src/lib/badge-rules.ts`): `definitions` (session and project badges; a session badge names the quiz lesson that earns it), `levelBadge`, `notifyKinds` (default level, project, recognition) and `autoCertificate` (default on). |
| Awards | `badge_awards` table (`src/lib/badges.ts`): one live award per learner, course and badge key, with name, criteria and evidence snapshotted. A revoked award can be restored. |
| Automatic | Passing a quiz awards its session badge. Finishing every lesson awards the level badge and issues the certificate. Triggered from the quiz, lesson complete and instructor override routes. A failure there never fails the learner's request. |
| Instructor | `GET/POST /api/admin/students/[studentId]/achievements`: `record-assessment` (paper tests, practicals, project marks into `learner_assessments`), `award-badge` (course badge or a one-off recognition), `revoke-badge`, `complete-lessons` (credit work done in class) and `issue-certificate` (needs `certificates.manage`). Everything else needs `classroom.manage`. The UI is Classroom, Grades, Achievements on each learner row: notices go out only when the instructor saves an action there (or the learner passes a quiz online), so everything can be reviewed first. |
| Public | `/badges/<token>` is laid out like a Credly badge page: who it was issued to and when, Verify, Add to LinkedIn profile, Share, the badge image, issuer, chips (kind, level, duration, audience), description, Learn more, earning criteria, evidence and skills. `/api/badges/<token>` is the OB 3.0 shaped JSON credential. |
| Badge image | `/api/badges/<token>/image` draws a medallion (`src/lib/badge-art.ts`) coloured by kind: plum for a session, gold for a level, teal for a project, blue for a recognition. SVG by default, `?format=png` for a 600 px PNG used as the link preview and the OB image. A designed image set as `imageUrl` on a badge takes its place. |
| LinkedIn | Both the badge and the certificate page link to LinkedIn's add to profile form with the name, issuer, month, credential id and verify URL filled in. |
| Notices | Milestones publish `digitika.badge.awarded` (with `badgeIssuedOn`); notifications-api sends `digitika/badge_awarded` by email and WhatsApp to the learner and guardian. Session badges are silent and show in the portals. |
| WhatsApp template | Meta moved `digitika_badge_awarded_v1_btn` to Marketing. `digitika_badge_awarded_v2_btn` states the record plainly ("The X badge for Y was added to the learner record of Z on DATE") with a "View badge record" button, to stay Utility. v1 remains the fallback until v2 is approved. |
| Certificates | `src/lib/certificates.ts` is the one issuer. Numbers continue from the highest one issued that year, so a deleted row never repeats a number. The PDF (`src/lib/certificate-pdf.ts`) follows the Udacity layout: logo at the top, a verified seal at the top right, course title, "Certificate of completion", "Awarded to" and the name, the signatory at the bottom left and the date and certificate number at the bottom right. The signatory (name, title and signature image) is set on the admin Certificates page and stored in `site_settings` (`src/lib/certificate-signatory.ts`). Each value falls back to the deploy settings (`DIGITIKA_CERT_SIGNATORY_NAME`, `DIGITIKA_CERT_SIGNATORY_TITLE`, `DIGITIKA_CERT_SIGNATURE_PNG_B64` from the sealed secret) and then to the defaults, Bill Robinson, Director, Codevertex Africa Limited. The signature image is never committed to this public repo; its source is in the private docs repo. The card has a sample PDF preview. The verify link always uses the public site URL. |
| Grades | Classroom, Grades shows each quiz as a score, "in class" (the lesson was credited without an online attempt) or "not yet". |
| External providers | A course certified on the provider's own LMS (ICDL, Cisco Networking Academy) carries `Course.metadata.externalProvider` `{ name, lmsUrl? }`, set under Pricing on the course editor (`src/lib/external-provider.ts`). Digitika then issues no certificate of its own: finishing the lessons still awards badges, but `issue-certificate` and the learner's "Get certificate" are refused. When the learner earns the certificate on the provider's LMS, staff paste its link in Classroom, Grades, Achievements (`record-external-certificate`, `certificates.manage`), with an optional credential id and date. That creates the certificate row with `externalUrl`, opens the next series level and sends `digitika.certificate.issued` with the provider link as `certificateLink`, `certificateProvider`, and the Digitika verify page as `certificateVerifyLink` (every certificate carries it; the WhatsApp button uses it, since its domain is fixed to codevertexafrica.com, and before 22 December 2026 a provider certificate got no WhatsApp at all). The email names the provider in its subject and text. Saving a new link updates the row and sends it again. Every existing download link (`/api/certificates/<token>/pdf`) redirects to the provider's certificate, and the verify page names the awarding body. The seed sets ICDL levels 1 to 5 (awarded by ICDL, studied on the Skillsbox LMS at core.skillsbox.com) and CCNA parts 1 to 3 (Cisco Networking Academy) as external. It only fills the key when the course has none, so the provider and link stay editable on the course editor, and clearing them keeps them cleared. |

Credly: I checked whether to issue through Credly as well. Its issuer API (`POST /v1/organizations/{org}/badges` with a badge template and the earner's email) needs a paid Credly organisation, and every earner needs a Credly account, which the children in the Scratch courses cannot hold. Our own pages already give the same verify link, OB 3.0 JSON and LinkedIn button. Credly is worth adding later for adult certificate courses (ICDL, CCNA) if I take up an organisation plan; the badge definitions would then carry a Credly template id in metadata.

Content import: `POST /api/admin/courses/[id]/content-import[?replace=true]` (`content.manage`) loads modules, lessons, quizzes and badges from one JSON document in one transaction. Replacing content that learners have started is refused, as deleting lessons would delete their progress. With `?update=true` the import changes lessons in place, matched by their `key` (`lessons.source_key`) and otherwise by module and title, so learners keep their progress; lessons missing from the new document are reported and never deleted. `?dryRun=true` only reports. Course content is kept in a private repository and is never committed here, because this repository is public.

Levels are separate courses with their own fee, like ICDL: `kids-scratch` (Level 1, Scratch Explorer), `kids-scratch-l2` (Scratch Creator) and `kids-scratch-l3` (Scratch Game Designer). A family discount is a single-use discount code locked to the course.

#### Lessons, labs and projects

| Part | How it works |
|---|---|
| Who may open lessons | `requireLearner` (`src/lib/digitika-access.ts`): the learner's own account, their guardian (account or one-time code), or staff who teach the course (read only). A Student ID alone is refused. `/api/students/learners` lists who the signed-in account may learn as. Free previews come from `/api/courses/[id]/preview` without an account. |
| Lesson types | Video, reading, quiz, LAB and PRACTICE. `lessons.metadata` (`src/lib/lesson-metadata.ts`) holds the format, minutes, lab steps, marking guide, tools and sources. |
| Lab tools | A course's tools are a "kit": files stored in `lms_assets` and served by content hash at `/api/lms-assets/<hash>/<name>`. Loaded with `PUT /api/admin/lms-assets` by staff who manage all courses. |
| Sandbox | Labs run in `/lms-runtime/frame.html` inside a frame without same-origin access, so code a learner runs cannot reach their session. Never add `allow-same-origin`. Saved work passes to the page by message and is stored through `PUT .../lessons/[lessonId]/work` (120 KB a lesson). Third-party libraries and their licences are in `public/lms-runtime/`. |
| Finishing a lesson | `completionProblem` decides on the server: every lab step ticked, a quiz passed, a required link sent, or a project passed by an instructor. |
| Marking projects | Classroom, Projects (`GET/POST /api/admin/courses/[id]/submissions`, `classroom.manage` to mark). Points follow the marking guide. A pass finishes the lesson, records a `project` row in `learner_assessments`, awards the project badge with the link and mark as evidence, and runs the completion check. Below the pass mark the learner is asked for changes. The teaching dashboard counts projects waiting. Every mark, a pass or not, publishes `digitika.project.marked` (`src/lib/project-marked.ts`) with the mark, the result, the instructor's notes and the lesson link (`/digitika/<course>/learn?lesson=<lesson>`); notifications-api emails `digitika/project_marked` to the learner and guardian, and sends WhatsApp `digitika_project_marked_v1_btn` (button to the lesson; notes by email only) once Meta approves it. |
| Shared lessons | The same lesson in two courses has the same `source_key`. Finishing it in one counts in the other when that course is opened. |

#### Career paths

| Part | How it works |
|---|---|
| Data | `career_paths`: stages in order, each with tracks and a rule (`all`, `one`, `optional`). A track can be several courses taken in order. Rules are pure functions in `src/lib/career-paths.ts`; queries and awards in `src/lib/path-progress.ts`. |
| Seeding | `src/config/career-paths.ts` creates missing rows only. Admins own a path afterwards (Courses, Career paths; `/api/admin/career-paths`, `courses` permissions). A path starts hidden when one of its required courses is not on sale. |
| Public pages | `/digitika/paths` and `/digitika/paths/[slug]`, in the sitemap, linked from the catalogue and each course page. |
| Learner | `/student`, My Career Path, and "Next in your path" on a finished course. |
| Awards | After any course certificate, `checkPathCompletion` gives the `path-<id>` badge and a certificate with `path_id` set. Both are given once. Code that looks for a course certificate must filter `pathId: null`. |

Learner evidence (photos and video of children) is never committed: `docs/scratchjr/clara progress/` and zips there are git-ignored.


---

## 9. Public Catalog (/digitika)

The catalog sits directly under the hero (`#courses`) and follows the patterns of the large course platforms (Coursera, Codecademy, DataCamp): keyword search plus facets, category tabs, sort, visible active filters and result counts.

- **Tabs:** "All courses" plus one tab per category that has active courses, each with a live count. Under "All" with the recommended sort, courses are grouped by category with an "Only <category>" shortcut.
- **Search:** name, short name, description, stack, audience and outcomes; all terms must match.
- **Filters:** level, format (in-person, online, hybrid, parsed from `mode`), duration (up to 4, 5 to 8, 9+ weeks), price (under 10k, 10k to 25k, over 25k), and age group (from `metadata.ageRange`). Facets are derived from course fields, so admins never maintain tags. Options no course in the current tab can match are hidden, and counts reflect the other active filters.
- **Sort:** recommended (category order, featured, sortOrder), price either way, shortest first, name.
- **Shareable URLs:** `?category=&q=&level=&format=&duration=&price=&age=&sort=`. These are updated with `history.replaceState`, so filtering is instant and never re-renders the page on the server. Legacy `#<categoryId>` links open the matching tab.
- Logic lives in `src/lib/course-catalog-filters.ts` (unit tested); UI lives in `src/components/digitika/CourseCatalogClient.tsx`.
