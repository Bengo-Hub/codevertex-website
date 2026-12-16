import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editedExplanations, completionProblem, lessonMetadata, lessonWorkSchema, MAX_STORE_BYTES, reviewState, projectMark } from '../src/lib/lesson-metadata';

const lab = (l: object) => lessonMetadata({ lab: { steps: 3, ...l } });

test('malformed metadata falls back to an empty value', () => {
  assert.deepEqual(lessonMetadata({ lab: { steps: 'many' } }), {});
  assert.deepEqual(lessonMetadata(null), {});
});

test('quizzes and reviewed projects cannot be ticked off', () => {
  assert.match(completionProblem('QUIZ', true, {}, {}), /Pass the quiz/);
  assert.match(completionProblem('LAB', false, lab({ reviewed: true }), { stepsDone: 3 }), /instructor/);
});

test('a lab needs every step and, where asked, the link', () => {
  assert.match(completionProblem('LAB', false, lab({}), { stepsDone: 2 }), /2 of 3/);
  assert.equal(completionProblem('LAB', false, lab({}), { stepsDone: 3 }), '');
  assert.match(completionProblem('LAB', false, lab({ submission: 'required' }), { stepsDone: 3 }), /link/);
  assert.equal(completionProblem('LAB', false, lab({ submission: 'required' }), { stepsDone: 3, submissionUrl: 'https://a.ke' }), '');
  assert.equal(completionProblem('TEXT', false, {}, {}), '');
});

test('a project goes from sending to marking, and back into the queue when sent again', () => {
  const meta = lab({ reviewed: true });
  const review = { score: 4, maxScore: 10, passed: false, by: 'i', at: '2026-12-02T00:00:00Z' };
  assert.equal(reviewState(lab({}), {}), 'none');
  assert.equal(reviewState(meta, {}), 'to-submit');
  assert.equal(reviewState(meta, { submittedAt: '2026-12-01T00:00:00Z' }), 'waiting');
  assert.equal(reviewState(meta, { submittedAt: '2026-12-01T00:00:00Z', review }), 'changes');
  assert.equal(reviewState(meta, { submittedAt: '2026-12-03T00:00:00Z', review }), 'waiting');
  assert.equal(reviewState(meta, { submittedAt: '2026-12-03T00:00:00Z', review: { ...review, passed: true } }), 'passed');
});

test('saved work is bounded and links must be https', () => {
  assert.equal(lessonWorkSchema.safeParse({ store: { a: 'x' }, stepsDone: 2 }).success, true);
  const big = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`k${i}`, 'x'.repeat(MAX_STORE_BYTES / 4)]));
  assert.equal(lessonWorkSchema.safeParse({ store: big }).success, false);
  assert.equal(lessonWorkSchema.safeParse({ submissionUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(lessonWorkSchema.safeParse({ submissionUrl: 'http://a.ke' }).success, false);
  assert.equal(lessonWorkSchema.safeParse({ submissionUrl: 'https://github.com/a/b' }).success, true);
});

test('a project mark adds up the rubric and passes at the set share', () => {
  const lab = { steps: 0, reviewed: true, passPct: 70, rubric: [{ criterion: 'Works', points: 40 }, { criterion: 'Clear', points: 20 }] };
  assert.deepEqual(projectMark(lab, [32, 10]), { score: 42, maxScore: 60, scorePct: 70, passed: true });
  assert.equal((projectMark(lab, [31, 10]) as { passed: boolean }).passed, false);
  assert.ok('error' in projectMark(lab, [41, 0]));
  assert.ok('error' in projectMark(lab, [40]));
  assert.equal((projectMark({ steps: 0 }, [60]) as { passed: boolean }).passed, true);
});

test('explanations follow their question when a quiz is edited', () => {
  const before = { prompts: ['A?', 'B?', 'C?'], explanations: ['why a', 'why b', 'why c'] };
  assert.deepEqual(editedExplanations([{ prompt: 'C?' }, { prompt: 'A? ' }, { prompt: 'New?' }], before), ['why c', 'why a', '']);
  assert.deepEqual(editedExplanations([{ prompt: 'A?', explanation: '' }, { prompt: 'B?', explanation: ' better ' }], before), ['', 'better']);
  assert.deepEqual(editedExplanations([{ prompt: 'A?' }], { prompts: ['A?'], explanations: [] }), ['']);
});
