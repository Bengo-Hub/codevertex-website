import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectLessonLink, projectMarkedEvent } from '../src/lib/project-marked';

const student = {
  id: 'DGT-ABCD2345',
  fullName: 'Clara Jessica Otieno',
  email: 'dgt-abcd2345@no-email.invalid',
  phone: null,
  guardianName: 'Sarah Digo',
  guardianEmail: 'Sarah@Example.com',
  guardianPhone: '+254708244385',
};

test('a marked project reaches the family with the mark, the notes and the lesson link', () => {
  const e = projectMarkedEvent({
    student,
    course: { id: 'course-1', name: 'Scratch Programming Level 1' },
    lesson: { id: 'lesson-9', title: 'My Scratch Game' },
    mark: { score: 78, maxScore: 100, passed: true },
    remarks: '  Good use of loops.\nAdd a score next time.  ',
    assessmentId: 'asmt-1',
    markedAt: new Date('2026-12-23T09:30:00Z'),
  });
  assert.equal(e.studentEmail, '', 'a placeholder email is never put on the event');
  assert.equal(e.guardianEmail, 'sarah@example.com');
  assert.equal(e.projectTitle, 'My Scratch Game');
  assert.equal(e.remarks, 'Good use of loops.\nAdd a score next time.');
  assert.equal(e.markedOn, '2026-12-23');
  assert.equal(e.passed, true);
  assert.equal(e.lessonLink, 'https://codevertexafrica.com/digitika/course-1/learn?lesson=lesson-9');
});

test('no notes give an empty string, and the link stays on the site for WhatsApp', () => {
  const e = projectMarkedEvent({
    student,
    course: { id: 'c 1', name: 'Course' },
    lesson: { id: 'l/1', title: 'x'.repeat(300) },
    mark: { score: 40, maxScore: 100, passed: false },
    assessmentId: 'asmt-2',
    markedAt: new Date('2026-12-23T00:00:00Z'),
  });
  assert.equal(e.remarks, '');
  assert.equal(e.projectTitle.length, 200);
  assert.ok(projectLessonLink('c 1', 'l/1').startsWith('https://codevertexafrica.com/digitika/'));
  assert.equal(e.lessonLink, 'https://codevertexafrica.com/digitika/c%201/learn?lesson=l%2F1');
});
