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
  in `docs/scratchjr/content`.
- [x] notifications-api `badge.awarded` notice by email and WhatsApp (`digitika_badge_awarded_v1_btn`).
- [x] Achievements panel in Classroom, Grades: record tests, award badges, complete a level.
- [x] Quiz questions reach the learner in the order they are graded (they were unordered).
- [x] Lessons render as Markdown.

## Open items
- [ ] Complete Clara's Level 1 from Classroom, Grades, Achievements once the owner has reviewed it.
  That awards the ten session badges, the Scratch Explorer level badge and the certificate, and
  notifies Clara and her mother. Her two paper tests and the Showcase Star badge are already recorded
  without a notice.
- [ ] Meta approval of `digitika_badge_awarded_v1_btn` (submitted 11 Dec 2026). Until it is
  approved the badge notice reaches families by email only.
- [ ] Check the CBC wording in the Scratch content against the current KICD Grade 4 to 6 designs; the
  KICD PDFs could not be opened, so only topic areas are named.
- [ ] Turn Level 3 on when its first cohort is ready (Courses, edit, Active).
- [ ] Badge images: badges show an emoji today; designed images can be set per badge (`imageUrl`).
