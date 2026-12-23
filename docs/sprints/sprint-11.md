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
- [x] Every quiz question explains its answer. 1,956 had nothing, and 785 more only repeated the right answer. The content check now refuses both.
- [x] The Data Engineering final exam is marked on the server, like the other final exams. Its answers used to be in the page.
- [x] The admin quiz editor has a field for the explanation. Moving or removing a question keeps each explanation with its own question; before, learners could see the wrong one.
- [x] The AI lessons give the current state of Kenya's AI Bill 2026 (not law; checked 16 Dec 2026) and name the Data Commissioner's AI guidance note.
- [x] A SQL query that never ends is stopped after 5 seconds with a message that says what to check.
- [x] The Scratch lesson files moved to the private content repository. Git history here still holds the old copies.
- [x] 41 adult courses end in a project that an instructor marks against a marking guide. CCNA Exam Prep and the children's courses have none, on purpose.
- [x] Facts corrected in the older courses: Google Play asks for target SDK 36, Django 5.2 LTS instead of 5.1, Windows 10 security updates until October 2027, Node versions.
- [x] Data Science written in full without the other school's workbooks: 128 lessons in 20 weeks. Six weeks on data, samples, uncertainty, experiments and cause are new, twelve weeks are shared with Machine Learning with Python, and two weeks belong to a marked final project. It is on sale at KES 55,000. All 14 new browser labs were played to the end on the website.
- [x] Staff can send portal access to a learner who paid but has no account. The account is created first; before, the button was missing for them.
- [x] Four overlapping courses are merged into the ones that stay, then deleted for good: Data Analytics with Python into Data Analyst, Machine Learning with Python into Data Science, AI Essentials into AI Fundamentals, and Cyber Security for the Workplace into Cybersecurity Fundamentals. Old links lead to the course that stays. The two paid enrollments moved keep their payments and agreed price.
- [x] "Extra" modules are optional. They used to count towards progress and the certificate, so a learner had to finish them all.
- [x] The admin enrollments list opens again. It failed as soon as one enrollment on the page had a discount rule.
- [x] The one paid learner without an account has been sent portal access (17 Dec 2026). None is left.

## Known limits
- A SQL query that never ends and never gives a row, such as COUNT(*) over an endless recursion, still freezes the lab.
- pandas, R and Tailwind load from their own CDNs, so those labs need a working connection.

## Open
- [ ] Facts go out of date: check versions, laws and store rules in every course again in March 2027.
- [x] Message the learner when a project is marked (23 Dec 2026). Each mark sends the learner and the guardian an email with the mark, the result and the instructor's notes, and a link to the lesson (notifications-api bfc25fd, `digitika.project.marked`).
- [ ] Submit `digitika_project_marked_v1_btn` to Meta (Templates, WhatsApp sync in notifications-ui, dry run first). Until it is approved the WhatsApp copy of that notice is skipped and only the email goes.
