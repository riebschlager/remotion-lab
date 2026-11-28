import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  parseSketchFilter, planForSketches, planFromChanges, sketchFilterEnv, SKETCH_TESTS, type SketchDeps,
} from '../scripts/lib/visual-scope';

const deps: SketchDeps[] = [
  {id: 'shark-frenzy', collections: ['shark-01']},
  {id: 'milhouse-slices', collections: ['milhouse-01']},
  {id: 'milhouse-chunks', collections: ['milhouse-01']},
  {id: 'pulse-grid', collections: []},
];
const allFiles = ['tests/visual/assets.test.ts', 'tests/visual/loop.test.ts',
  'tests/visual/milhouse-portal.test.ts', SKETCH_TESTS];

test('a change inside one sketch folder renders only that sketch', () => {
  const plan = planFromChanges(['src/sketches/shark-frenzy/Scene.tsx', 'src/sketches/shark-frenzy/brief.md'], deps, allFiles);
  assert.deepEqual(plan.files, [SKETCH_TESTS]);
  assert.deepEqual(plan.sketches, ['shark-frenzy']);
});

test('a sketch with a dedicated visual test also runs that file', () => {
  const plan = planFromChanges(['src/sketches/milhouse-slices/Portal.tsx'], deps, allFiles);
  assert.deepEqual(plan.files, ['tests/visual/milhouse-portal.test.ts', SKETCH_TESTS]);
  assert.deepEqual(plan.sketches, ['milhouse-slices']);
});

test('collection changes render every sketch that uses the collection', () => {
  const plan = planFromChanges(['collections/milhouse-01/manifest.json'], deps, allFiles);
  assert.deepEqual(plan.sketches, ['milhouse-chunks', 'milhouse-slices']);
  assert.deepEqual(planFromChanges(['public/assets/shark-01/guy.glb'], deps, allFiles).sketches, ['shark-frenzy']);
});

test('shared code, dependencies and the render harness run everything', () => {
  for (const file of ['src/beat/envelopes.ts', 'src/sketches/define.tsx', 'package.json',
    'scripts/lib/render.ts', 'tests/fixtures.ts', 'remotion.config.ts', 'tests/visual/assets-entry.tsx']) {
    const plan = planFromChanges(['src/sketches/shark-frenzy/sketch.tsx', file], deps, allFiles);
    assert.equal(plan.sketches, 'all', file);
    assert.deepEqual(plan.files, allFiles, file);
  }
});

test('docs, unit tests, export code and registration lists render nothing', () => {
  const plan = planFromChanges(['README.md', 'AGENTS.md', '.agents/skills/beat-loop/SKILL.md', 'tests/loop.test.ts',
    'scripts/lib/export.ts', 'src/sketches/index.ts', 'collections/index.ts', '.github/workflows/check.yml'], deps, allFiles);
  assert.deepEqual(plan, {files: [], sketches: [], reasons: []});
});

test('a changed visual test file runs that file; the sketch suite file runs every sketch', () => {
  assert.deepEqual(planFromChanges(['tests/visual/loop.test.ts'], deps, allFiles).files, ['tests/visual/loop.test.ts']);
  const suite = planFromChanges([SKETCH_TESTS], deps, allFiles);
  assert.equal(suite.sketches, 'all');
  assert.deepEqual(suite.files, [SKETCH_TESTS]);
});

test('a deleted sketch folder has nothing to render', () => {
  assert.deepEqual(planFromChanges(['src/sketches/gone/sketch.tsx'], deps, allFiles).files, []);
});

test('named sketches are validated and include their dedicated files', () => {
  assert.deepEqual(planForSketches(['milhouse-slices'], deps, allFiles).files,
    ['tests/visual/milhouse-portal.test.ts', SKETCH_TESTS]);
  assert.throws(() => planForSketches(['shark-frenzzy'], deps, allFiles), /Unknown sketch shark-frenzzy/);
});

test('the sketch filter round-trips through the environment', () => {
  const plan = planForSketches(['shark-frenzy', 'pulse-grid'], deps, allFiles);
  assert.deepEqual(parseSketchFilter(sketchFilterEnv(plan)), new Set(['pulse-grid', 'shark-frenzy']));
  assert.equal(parseSketchFilter(undefined), null);
  assert.equal(parseSketchFilter('all'), null);
});
