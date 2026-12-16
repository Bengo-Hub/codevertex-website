import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentImportSchema, planImport, type StoredModule } from '../src/lib/course-content-import';

const quiz = { title: 'Quiz', questions: [{ prompt: 'Q', options: ['a', 'b'], correctIndex: 1 }] };
const doc = (modules: unknown) => contentImportSchema.parse({ modules });
const stored: StoredModule[] = [
  {
    id: 'm1', title: 'Week 1: Start', sourceKey: null,
    lessons: [
      { id: 'l1', title: 'Welcome', type: 'TEXT', sourceKey: null },
      { id: 'l2', title: 'Week 1 quiz', type: 'QUIZ', sourceKey: null },
      { id: 'l3', title: 'Old page', type: 'TEXT', sourceKey: null },
    ],
  },
  { id: 'm2', title: 'Second', sourceKey: 'u:w2', lessons: [{ id: 'l4', title: 'Loops', type: 'TEXT', sourceKey: 'u:loops' }] },
];

test('first import of keyed content adopts old rows by title and reports the rest', () => {
  const plan = planImport(stored, doc([
    { key: 'u:w1', title: 'week 1 - start', lessons: [{ key: 'u:hi', title: 'WELCOME' }, { key: 'u:q1', title: 'Week 1 quiz', type: 'QUIZ', quiz }, { key: 'u:new', title: 'New' }] },
  ]));
  assert.deepEqual(plan.modules, [{ id: 'm1', lessons: ['l1', 'l2', null] }]);
  assert.deepEqual(plan.unmatched.map((l) => l.id), ['l3', 'l4']);
  assert.equal(plan.created, 1);
  assert.equal(plan.updated, 2);
});

test('a keyed lesson keeps its row when it is renamed or moved to another module', () => {
  const plan = planImport(stored, doc([{ key: 'u:w9', title: 'Brand new', lessons: [{ key: 'u:loops', title: 'For loops' }] }]));
  assert.deepEqual(plan.modules, [{ id: null, lessons: ['l4'] }]);
});

test('a title match never turns a page into a quiz or takes a row twice', () => {
  const plan = planImport(stored, doc([
    { title: 'Week 1: Start', lessons: [{ title: 'Week 1 quiz' }, { title: 'Welcome' }, { title: 'Welcome' }] },
  ]));
  assert.deepEqual(plan.modules[0].lessons, [null, 'l1', null]);
});

test('documents with repeated keys, missing quizzes or uneven explanations are refused', () => {
  const bad = (lessons: unknown) => contentImportSchema.safeParse({ modules: [{ title: 'M', lessons }] }).success;
  assert.equal(bad([{ key: 'a', title: 'A' }, { key: 'a', title: 'B' }]), false);
  assert.equal(bad([{ title: 'A', type: 'QUIZ' }]), false);
  assert.equal(bad([{ title: 'A', type: 'QUIZ', quiz, metadata: { explanations: ['one', 'two'] } }]), false);
  assert.equal(bad([{ title: 'A', type: 'LAB', content: '<p>x</p>', metadata: { format: 'html', lab: { steps: 2 } } }]), true);
});
