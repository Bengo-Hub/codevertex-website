import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { courseMetadataSchema } from '../src/lib/course-schema';
import { COURSES } from '../prisma/seed/courses';

test('every picture the course settings name is in public/', () => {
  for (const file of ['src/config/courses.ts', 'src/config/career-paths.ts', 'src/config/course-categories.ts', 'prisma/seed/courses.ts']) {
    for (const [path] of readFileSync(file, 'utf8').matchAll(/\/images\/[\w./-]+\.(?:jpe?g|png|webp|svg)/g)) {
      assert.ok(existsSync(`public${path}`), `${file} names ${path}, which does not exist`);
    }
  }
});

test('seeded mind maps pass the course schema', () => {
  const maps = COURSES.flatMap((c) => (c.metadata?.mindMap ? [c.metadata.mindMap] : []));
  assert.ok(maps.length > 0);
  for (const mindMap of maps) assert.ok(courseMetadataSchema.safeParse({ mindMap }).success);
});
