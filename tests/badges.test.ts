import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  courseBadges,
  badgeForQuizLesson,
  findBadgeDef,
  shouldNotify,
  allBadgeDefs,
} from '../src/lib/badge-rules';
import { certificateLinkOf, nextNumberAfter, verifyLinkOf } from '../src/lib/certificates';
import { contentImportSchema, mergeImportedBadges } from '../src/lib/course-content-import';

const meta = {
  badges: {
    definitions: [
      { key: 'l1-s1', name: 'Scratch Starter', kind: 'session', lessonId: 'quiz-1', emoji: '🚀' },
      { key: 'l1-showcase', name: 'Showcase Star', kind: 'project' },
    ],
    levelBadge: { key: 'l1-explorer', name: 'Scratch Explorer', kind: 'level' },
  },
};

test('badge config reads from course metadata and tolerates junk', () => {
  assert.equal(courseBadges(meta).definitions.length, 2);
  assert.deepEqual(courseBadges(null).definitions, []);
  assert.deepEqual(courseBadges({ badges: 'nope' }).definitions, []);
});

test('a passed quiz lesson maps to its session badge', () => {
  const cfg = courseBadges(meta);
  assert.equal(badgeForQuizLesson(cfg, 'quiz-1')?.key, 'l1-s1');
  assert.equal(badgeForQuizLesson(cfg, 'other'), undefined);
});

test('the level badge is findable by key and always of kind level', () => {
  const cfg = courseBadges(meta);
  assert.equal(findBadgeDef(cfg, 'l1-explorer')?.kind, 'level');
  assert.equal(allBadgeDefs(cfg).length, 3);
});

test('only milestones notify by default; a course can change that', () => {
  const cfg = courseBadges(meta);
  assert.equal(shouldNotify(cfg, 'session'), false);
  assert.equal(shouldNotify(cfg, 'level'), true);
  assert.equal(shouldNotify(cfg, 'project'), true);
  assert.equal(shouldNotify({ ...cfg, notifyKinds: ['session'] }, 'level'), false);
});

test('certificate numbers continue from the highest issued, not a count', () => {
  assert.equal(nextNumberAfter(null, 2026), 'CV-DGT-2026-000001');
  assert.equal(nextNumberAfter('CV-DGT-2026-000041', 2026), 'CV-DGT-2026-000042');
  // A previous year's number never carries over.
  assert.equal(nextNumberAfter('CV-DGT-2025-000900', 2026), 'CV-DGT-2026-000001');
});

test('a provider certificate links to the provider, and its verify link stays on the site', () => {
  const own = { verifyToken: 'abc123' };
  const icdl = { verifyToken: 'def456', externalUrl: 'https://icdl.example/cert/9' };
  assert.equal(certificateLinkOf(own), verifyLinkOf(own));
  assert.equal(certificateLinkOf(icdl), 'https://icdl.example/cert/9');
  // WhatsApp buttons are fixed to the site's domain, so the verify link must never be the provider's.
  assert.match(verifyLinkOf(icdl), /\/certificates\/def456$/);
});

test('imported badges replace same-key ones and keep course settings', () => {
  const stored = { ...courseBadges(meta), notifyKinds: ['level' as const], autoCertificate: false };
  const merged = mergeImportedBadges(stored, [{ key: 'l1-s1', name: 'New name', kind: 'session', description: '', criteria: '' }], null);
  assert.equal(merged.definitions.length, 2);
  assert.equal(merged.definitions.find((d) => d.key === 'l1-s1')?.name, 'New name');
  assert.equal(merged.levelBadge?.key, 'l1-explorer');
  assert.equal(merged.autoCertificate, false);
});

test('a QUIZ lesson without a quiz is rejected', () => {
  const bad = { modules: [{ title: 'M', lessons: [{ title: 'Q', type: 'QUIZ' }] }] };
  assert.equal(contentImportSchema.safeParse(bad).success, false);
});
