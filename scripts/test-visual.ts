/**
 * Rendered tests, scoped to what changed.
 *
 *   npm run test:visual                    # sketches/files touched since main (or HEAD)
 *   npm run test:visual -- shark-frenzy    # just these sketches
 *   npm run test:visual:all                # everything (CI, engine work)
 *   npm run test:visual -- --dry-run       # print the plan without rendering
 *
 * VISUAL_CONCURRENCY sets how many sketch checks render at once.
 */
import {execFileSync, spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {sketches} from '../src/sketches';
import {allPlan, planForSketches, planFromChanges, sketchFilterEnv, type SketchDeps, type VisualPlan} from './lib/visual-scope';

const args = process.argv.slice(2);
const all = args.includes('--all');
const requested = args.filter((arg) => !arg.startsWith('--'));

const allFiles = readdirSync('tests/visual').filter((name) => name.endsWith('.test.ts'))
  .map((name) => `tests/visual/${name}`).sort();

const deps: SketchDeps[] = sketches.map((sketch) => {
  let collections: string[] = [];
  // Function-form assets are evaluated at defaults; a prop-selected collection may be missed.
  try { collections = sketch.assets(sketch.defaultProps).map((ref) => ref.collection); } catch { /* reported by the tests */ }
  return {id: sketch.id, collections: [...new Set(collections)]};
});

const git = (...command: string[]) => execFileSync('git', command, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})
  .split('\n').map((line) => line.trim()).filter(Boolean);

const changedFiles = () => {
  let base = 'HEAD';
  try { base = git('merge-base', 'HEAD', 'main')[0] ?? 'HEAD'; } catch { /* no main branch: compare with HEAD */ }
  return [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')])].sort();
};

let plan: VisualPlan;
if (all) {
  plan = allPlan('--all', allFiles);
} else if (requested.length) {
  plan = planForSketches(requested, deps, allFiles);
} else {
  try {
    plan = planFromChanges(changedFiles(), deps, allFiles);
  } catch (error) {
    plan = allPlan(`could not read changes from git (${(error as Error).message}): everything`, allFiles);
  }
}

console.log(`Visual tests: ${plan.files.length ? plan.files.join(', ') : 'none'}`);
console.log(`  sketches: ${plan.sketches === 'all' ? 'all' : plan.sketches.join(', ') || 'none'}`);
for (const reason of plan.reasons.slice(0, 12)) console.log(`  ${reason}`);
if (plan.reasons.length > 12) console.log(`  … and ${plan.reasons.length - 12} more`);

if (args.includes('--dry-run')) process.exit(0);
if (!plan.files.length) {
  console.log('Nothing that renders has changed. Run `npm run test:visual:all` for the full suite.');
  process.exit(0);
}

const child = spawn(process.execPath, ['--import', 'tsx', '--test', ...plan.files], {
  stdio: 'inherit',
  env: {...process.env, VISUAL_SKETCHES: sketchFilterEnv(plan)},
});
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
