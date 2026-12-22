# Sprint 10: course categories, Scratch levels, badges and certificates

**Status:** Done, with open items (Dec 2026)

## Delivered
- [x] Course category CRUD (`course_categories`, Courses, Categories tab). Continuous courses with no
  cohort and no enforced duration. Alumni strip on by default. Covers for every course (`616b9f3`).
- [x] Course editor modal layout fixed, then moved to full pages: `/admin/courses/new` and
  `/admin/courses/[id]/edit`.
- [x] Continuous courses no longer show cohort notices (`ecdc45b`).
- [x] Instructors signing in through SSO get their Digitika role. Any `digitika_*` SSO role held in
  the codevertex tenant maps to the local role; a customer tenant's role of the same name does not
  count (`dbc6d12`).
- [x] Digital badges (Open Badges 3.0 model), offline assessments, the one certificate issuer and the
  content import API. See integrations.md section 8a.
- [x] Scratch as three level courses like ICDL: Level 1 Scratch Explorer (`kids-scratch`), Level 2
  Scratch Creator (`kids-scratch-l2`, KES 8,000) and Level 3 Scratch Game Designer
  (`kids-scratch-l3`, KES 8,000, hidden for now). 30 sessions in all, each with a badge quiz; content
  in the private `digitika-lms-content` repository.
- [x] notifications-api `badge.awarded` notice by email and WhatsApp (`digitika_badge_awarded_v1_btn`).
- [x] Achievements panel in Classroom, Grades: record tests, award badges, complete a level.
- [x] Quiz questions reach the learner in the order they are graded (they were unordered).
- [x] Lessons render as Markdown.

- [x] Clara's Level 1 completed from Classroom, Grades, Achievements: session badges, the Scratch
  Explorer level badge and her certificate issued, family notified.
- [x] Certificate PDF redesigned on the Udacity layout (logo, verified seal, title, awarded to, signatory,
  date and number). Its verify link showed the pod address (`0.0.0.0:3000`); it now uses the public
  site URL.
- [x] Badge pages redesigned on the Credly layout with a generated medallion image (SVG and PNG), Add
  to LinkedIn profile and Share. The certificate page has the LinkedIn button too.
- [x] Classroom Grades showed a dash for quizzes done in class; each quiz now shows a score, "in class"
  or "not yet".
- [x] Meta moved `digitika_badge_awarded_v1_btn` to Marketing. `digitika_badge_awarded_v2_btn`
  rewritten to Utility rules (plain record of the award, "View badge record" button), with v1 as the
  fallback while v2 is reviewed (notifications-api `b837f89`).
- [x] Site speed: public pages read through an in-process cache (integrations.md section 7). The home
  page was waiting 4 to 5 seconds on the customer logo listing and logo resizing on every visit.
- [x] Credly reviewed: not used for the kids' courses (earners need their own Credly account and the
  issuer needs a paid organisation). Our pages give the same verify link, OB 3.0 JSON and LinkedIn
  button. Worth revisiting for ICDL and CCNA.

- [x] Online payments stopped reaching enrollments (11 Dec 2026). The treasury
  subscriber could not reattach to its NATS consumer ("consumer already exists" after the consumer
  gained an inactive_threshold), so events queued unprocessed. Fixed by reusing the consumer as it
  stands; the backlog drained on deploy and Brendah Chebet's KES 12,000 (M-Pesa ULB025LSFG) was
  applied. Also fixed a latent bug: the idempotency claim was committed before the payment, so a
  failed payment would have been acked as a duplicate. It is now keyed on the treasury intent inside
  the payment transaction. New "Apply online payment" action on Installments for any payment that
  never arrives.
- [x] Certificate signature: Bill Robinson's signature sealed into the website secret
  (`DIGITIKA_CERT_SIGNATURE_PNG_B64`, devops-k8s 3aefb4723); it can still be replaced on Certificates.

- [x] Instructors could not open the admin area: sign-in lands on /admin, which needed
  dashboard.view, so Olek Joseph Omondi (Digitika Instructor) always saw Access Denied. /admin is now a
  role-based dashboard open to all staff (Teaching for classroom.view, Business for dashboard.view),
  Classroom and Course Content open a course from ?course=, and refused API calls are logged.
  The first deploy failed on a Docker Hub 500 while tagging the image; the re-run deployed it (12 Dec).
- [x] Instructors work only on the courses they are assigned to or created. Admins assign them on
  the course editor's new Instructors tab. Instructors can draft a course, which stays hidden until
  an admin sets the price and publishes it. Admins can no longer hand out a role or permission they
  do not hold, change someone wider than themselves, or change their own role.
- [x] Levelled courses are grouped as series (ICDL 1 to 5, Scratch 1 to 3). Level 1 sells one level
  or all levels in one checkout at the bundle price; each level stays its own enrollment, and a
  level opens only when the certificate for the one before is issued (or an admin opens it).
- [x] Olek Joseph Omondi is instructor on all three Scratch levels (12 Dec).
- [x] Staff enrollment takes a discount code through the same box and server check as checkout.
  Installment splits round to the nearest 1,000. The enrollment's first payment shows what was
  actually paid, and receipts name the payer (the guardian for a child). The Scratch Level 2
  enrollment from 12 Dec was corrected in place (first payment, method M-Pesa, family discount
  linked), and its receipt plus the 11 Dec ICDL receipt now carry the payer's name (13 Dec).
- [x] Enrollment learners and guardians are added to MarketFlow contacts when new. Treasury
  now does the same for every payer of every tenant: after a payment succeeds it finds or creates
  the payer's MarketFlow contact in the intent's own tenant and keeps the contact id on the intent.
- [x] Courses certified on a provider's LMS (ICDL levels, CCNA parts 1 to 3) are marked external.
  Staff record the provider's certificate link in Classroom, Grades; the learner and guardian get
  the link, the next level opens, and every certificate link opens the provider's certificate.

## Open items
- [x] CCNA Exam Prep Bootcamp and Certified Data Analyst Programme stay Digitika courses, not
  external (decided 22 Dec 2026). External means the provider's LMS holds the course and Digitika
  issues no certificate of its own. The Data Analyst listing promises "Digitika certificate plus
  ICDL certification", with the ICDL Data Analytics exam fee included, so it keeps its Digitika
  certificate. The bootcamp is taught here; the Cisco CCNA is the learner's own exam result at
  Pearson VUE, not a course on Cisco's LMS, so there is no provider certificate to link.
- [x] notifications-api's certificate email names the provider (subject, text and an "Issued by"
  line) from `certificateProvider` (22 Dec 2026). Found on the way: a provider certificate got no
  WhatsApp at all, because the button only takes a codevertexafrica.com path; the event now carries
  `certificateVerifyLink` and the button uses it. The WhatsApp text itself ("a certificate has been
  issued") stays, as new wording would need a new template approved by Meta, and the verify page it
  opens names the provider.
- [x] MarketFlow bulk-import fills in a missing name or phone on an existing contact (22 Dec 2026).
  marketflow-api already had `update_existing` (names, email, birthday, alt phone, never replacing
  a value); it now fills a missing phone too, and the enrolment sync turns it on.
- [ ] Set a whole-series discount on Scratch Level 1 and ICDL Level 1 if I want the bundle to cost
  less than the levels bought one by one (it is 0% now).
- [x] No log aggregation in the cluster (closed 22 Dec 2026, no change). Loki, Prometheus and Grafana
  were retired on purpose (devops-k8s aa18b5ca, 13 Jul 2026, and again 16 Aug), so I am not adding
  them back. A missed payment is traced in treasury, which owns payments: its payment record keeps
  the status, and the failed event carries the gateway's reason (`result_desc`).
- [ ] Meta approval of `digitika_badge_awarded_v2_btn` as Utility (submitted 11 Dec 2026, pending). Once it shows APPROVED, drop its
  entry in notifications-api `superseded.go`.
- [x] Certificate signatory configurable on the admin Certificates page (name, title, signature, sample
  preview), defaulting to Bill Robinson, Director, Codevertex Africa Limited.
- [ ] Clara's certificate PDF was first downloaded with the wrong verify link; downloading it again
  gives the corrected one.
- [x] CBC wording checked against the KICD 2024 rationalised Science & Technology designs (Grades 4
  and 6) and the Grade 7 Computer Science design (2021). Upper Primary Science & Technology has no
  coding sub-strand, so the Scratch content now tags those sessions as computational thinking and the
  CBC core competencies (digital literacy, critical thinking, creativity); Level 2 and 3 tags cite
  Grade 7 Computer Science Strand 4.0 Computer Programming, which does name Scratch. The live Level 1
  description and Kids category no longer claim a "KICD coding strand".
- [x] Level 3, Scratch Game Designer, switched on (11 Dec 2026): continuous enrolment, KES 8,000.
- [ ] Badge images: every badge now gets a generated medallion; a designed image can still be set per
  badge (`imageUrl`) if I want artwork for the level badges.
