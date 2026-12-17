import assert from 'node:assert/strict';
import test from 'node:test';
import { anchorCourse, nextCourses, pathComplete, pathCourseIds, pathCreateSchema, pathProgress, pathStages, type PathStage } from '../src/lib/career-paths';
import { DEFAULT_CAREER_PATHS } from '../src/config/career-paths';
import { mergeStages } from '../prisma/seed/course-merges';
import { COURSE_MERGES, COURSES } from '../prisma/seed/courses';

const stages: PathStage[] = [
  { title: 'Basics', need: 'optional', tracks: [['basics']] },
  { title: 'Core', need: 'all', tracks: [['core']] },
  { title: 'Choose', need: 'one', tracks: [['web'], ['android-1', 'android-2']] },
  { title: 'More', need: 'optional', tracks: [['devops']] },
];
const set = (...ids: string[]) => new Set(ids);
const all = set(...pathCourseIds(stages));
const next = (done: Set<string>, owned = done, onSale = all) => nextCourses(stages, { done, owned, onSale });

test('a path is complete when every required stage is done', () => {
  assert.equal(pathComplete(stages, set('core')), false);
  assert.equal(pathComplete(stages, set('core', 'web')), true);
  assert.equal(pathComplete(stages, set('basics', 'web', 'devops')), false);
});

test('a choice made of two levels needs both', () => {
  assert.equal(pathComplete(stages, set('core', 'android-1')), false);
  assert.equal(pathComplete(stages, set('core', 'android-1', 'android-2')), true);
});

test('a path with no required stage is never completed', () => {
  assert.equal(pathComplete([stages[0]], set('basics')), false);
  assert.equal(pathComplete([], set('basics')), false);
});

test('progress counts required stages only', () => {
  assert.deepEqual(pathProgress(stages, set('basics', 'core')), { complete: false, done: 1, total: 2 });
});

test('the award is filed under the first completed required course, in path order', () => {
  assert.equal(anchorCourse(stages, set('web', 'core', 'basics')), 'core');
  assert.equal(anchorCourse(stages, set('basics')), null);
});

test('next: the started track comes first, then the open stages', () => {
  assert.deepEqual(next(set('core', 'android-1')), ['android-2', 'web', 'devops']);
  assert.deepEqual(next(set('core')), ['web', 'android-1', 'devops']);
});

test('next: once a choice is made the other choices are not pushed', () => {
  assert.deepEqual(next(set('core', 'web')), ['devops']);
  assert.deepEqual(next(set('core'), set('core', 'web')), ['devops']);
});

test('next: a course that is not on sale, or owned, is never suggested', () => {
  assert.deepEqual(next(set('core'), set('core'), set('core', 'android-2')), []);
  assert.ok(!next(set(), set('core')).includes('core'));
});

test('the default paths are valid, with unique ids and links', () => {
  for (const p of DEFAULT_CAREER_PATHS) pathCreateSchema.parse(p);
  assert.equal(new Set(DEFAULT_CAREER_PATHS.map((p) => p.slug)).size, DEFAULT_CAREER_PATHS.length);
  for (const p of DEFAULT_CAREER_PATHS) assert.equal(pathStages(p.stages).length, p.stages.length);
});

test('a merged course leaves no trace in the seed or the default paths', () => {
  const gone = Object.keys(COURSE_MERGES);
  const used = [...COURSES.map((c) => c.id), ...DEFAULT_CAREER_PATHS.flatMap((p) => pathCourseIds(p.stages))];
  for (const id of gone) assert.ok(!used.includes(id), id);
  for (const id of Object.values(COURSE_MERGES)) assert.ok(!gone.includes(id), `${id} is merged away itself`);
});

test('merging replaces ids and lists a track once', () => {
  const merged = mergeStages([{ title: 'A', tracks: [['x'], ['y'], ['x', 'y', 'z']] }], { y: 'x' });
  assert.deepEqual(merged, [{ title: 'A', tracks: [['x'], ['x', 'z']] }]);
});

test('malformed stages read as none', () => {
  assert.deepEqual(pathStages('x'), []);
  assert.deepEqual(pathStages([{ title: 'A' }]), []);
});
