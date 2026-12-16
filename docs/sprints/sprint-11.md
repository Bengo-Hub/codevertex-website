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
- [x] 46 courses have their full lessons, labs and quizzes on the website. 27 new courses are on sale.
- [x] Career path pages show the route as a map, with course pictures, and a phone layout of their own.
- [x] The admin Course Content page shows labs and practice lessons. It used to crash on them.
- [x] "View as learner" on the Course Content page: staff read any course, hidden ones included, the way a learner sees it. Labs run, quiz answers can be shown, nothing is saved.
- [x] Lesson text, blog posts and the legal pages show headings, lists and tables properly. The typography plugin was installed but never loaded.
- [x] 18 course covers redrawn, because their photos did not show the subject. The old photos are deleted. Each one now shows what the learner makes or works with.
- [x] A course page can show a mind map of its subject. Cloud & DevOps has a CI/CD one.
- [x] Cybersecurity (42 lessons, 17 labs), Cloud & DevOps (67 lessons, 32 labs) and Machine Learning with Python (79 lessons, 38 labs) written in full and back on sale at their old prices. Every browser lab was played to the end.
- [x] Android Level 2 (KES 45,000) and Data Protection (KES 35,000) are priced and on sale.
- [x] Course pages say the certificate carries a link that proves it is genuine, instead of claiming recognition across East Africa.
- [x] Every quiz question explains its answer: 4,081 on the website, of which 1,956 were missing.
- [x] The admin quiz editor has a field for the explanation. Moving or removing a question keeps each explanation with its own question; before, learners could see the wrong one.
- [x] The AI lessons give the current state of Kenya's AI Bill 2026 (not law; checked 16 Dec 2026) and name the Data Commissioner's AI guidance note.
- [x] A SQL query that never ends is stopped after 5 seconds with a message that says what to check.
- [x] The Scratch lesson files moved to the private content repository. Git history here still holds the old copies.

## Known limits
- A SQL query that never ends and never gives a row, such as COUNT(*) over an endless recursion, still freezes the lab.
- pandas, R and Tailwind load from their own CDNs, so those labs need a working connection.

## Open
- [ ] Capstones with marking guides for the merged courses, and a check of the older courses against current sources.
- [ ] Data Science: replace the workbooks that came from another school, then upload it.
- [ ] Price for Data Science, once it is rewritten.
- [ ] Give portal access to paid learners who have no account yet. Checked before release: one
  learner, on a course that has no lessons yet, so requiring sign-in locks nobody out.
- [ ] Message the learner when a project is marked (needs a new approved template).
