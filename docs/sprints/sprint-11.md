# Sprint 11: learning platform, labs and career paths

**Status:** In progress (Dec 2026)

Learners get working labs inside the website, progress saved to their account, projects marked by an
instructor, and career paths that show what to take next. Details are in integrations.md section 8a.

## Delivered
- [x] Lessons need sign-in (learner, guardian or teaching staff). A Student ID alone no longer opens them.
- [x] LAB and PRACTICE lessons, with tools running in a sandboxed frame. Saved steps, code and answers.
- [x] Import that updates a course in place and keeps learners' progress, with a dry run.
- [x] New lesson player: resume, next and previous, quiz review with explanations, project links, phone layout.
- [x] Project marking in Classroom with a marking guide, feedback and a count on the teaching dashboard.
- [x] Career paths: public pages, admin editor, learner view, path badge and certificate.
- [x] The student dashboard lists every course a learner is on. It used to show only the newest.
- [x] Learner code that never ends is stopped with a clear message. It used to freeze the whole page.
- [x] 44 courses have their full lessons, labs and quizzes on the website. 27 new courses are on sale.
- [x] Career path pages show the route as a map, with course pictures, and a phone layout of their own.
- [x] The admin Course Content page shows labs and practice lessons. It used to crash on them.

## Known limits
- A SQL query that never ends (a recursive query without a stop) still freezes the lab.
- pandas, R and Tailwind load from their own CDNs, so those labs need a working connection.

## Open
- [ ] Write the content for DevOps, Cybersecurity, AI for Business, Machine Learning and CCNA Exam Prep. They are on sale with no lessons yet.
- [ ] Explanations for about 1,750 quiz questions, capstones with marking guides, and a check of every course against current sources.
- [ ] Data Science: replace the workbooks that came from another school, then upload it.
- [ ] Prices for Android Level 2, Data Science and Data Protection.
- [ ] Give portal access to paid learners who have no account yet. Checked before release: one
  learner, on a course that has no lessons yet, so requiring sign-in locks nobody out.
- [ ] Message the learner when a project is marked (needs a new approved template).
- [ ] Remove the Scratch lesson files from `docs/scratchjr` once the private content repository holds them.
