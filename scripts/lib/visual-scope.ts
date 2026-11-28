/**
 * Which rendered tests a change needs. Pure: the caller supplies the changed
 * paths (from git) and what each sketch depends on.
 *
 * A change confined to one sketch's folder, or to a collection only some
 * sketches use, renders just those sketches. Anything else that could alter
 * rendering (the engine, shared helpers, dependencies, the render harness)
 * runs everything. Unknown paths count as shared, so the scope errs wide.
 */

export const SKETCH_TESTS = 'tests/visual/sketches.test.ts';

/** Visual test files that exist to test one sketch, keyed by file. */
export const SKETCH_SPECIFIC_TESTS: Record<string, string> = {
  'tests/visual/milhouse-portal.test.ts': 'milhouse-slices',
};

/** Paths that cannot change what a rendered test sees. */
const IGNORED = [
  /\.md$/,
  /^\.agents\//, /^\.claude\//, /^\.github\//, /^\.vscode\//, /^out\//, /^graphify-out\//,
  /^skills-lock\.json$/,
  // Unit tests run in `npm test`; export has its own suite.
  /^tests\/[^/]+\.test\.ts$/, /^tests\/export\//,
  /^scripts\/(export|preview|new-sketch|list-presets|list-sketches|test-visual)\.ts$/,
  /^scripts\/check-skills\.mjs$/, /^scripts\/lib\/(export|export-render|visual-scope)\.ts$/,
  // Registration lists: a new or changed entry is caught through its own folder.
  /^src\/sketches\/index\.ts$/, /^collections\/index\.ts$/,
];

export type SketchDeps = {id: string; collections: string[]};

export type VisualPlan = {
  files: string[];
  /** Sketch ids for sketches.test.ts, or 'all'. */
  sketches: string[] | 'all';
  reasons: string[];
};

const ALL_FILES = 'all';

export const allPlan = (reason: string, files: string[]): VisualPlan =>
  ({files, sketches: 'all', reasons: [reason]});

export const planFromChanges = (changed: string[], deps: SketchDeps[], allFiles: string[]): VisualPlan => {
  const ids = new Set(deps.map((sketch) => sketch.id));
  const sketches = new Set<string>();
  const files = new Set<string>();
  const reasons: string[] = [];

  for (const file of changed) {
    if (IGNORED.some((pattern) => pattern.test(file))) continue;

    const own = /^src\/sketches\/([^/]+)\//.exec(file);
    if (own) {
      // A deleted or unregistered folder has nothing left to render.
      if (ids.has(own[1])) {
        sketches.add(own[1]);
        reasons.push(`${file} → ${own[1]}`);
      }
      continue;
    }

    const media = /^(?:collections|public\/assets)\/([^/]+)\//.exec(file);
    if (media) {
      const users = deps.filter((sketch) => sketch.collections.includes(media[1])).map((sketch) => sketch.id);
      users.forEach((id) => sketches.add(id));
      reasons.push(`${file} → ${users.length ? users.join(', ') : 'no sketch uses this collection'}`);
      continue;
    }

    if (file === SKETCH_TESTS) {
      return {...allPlan(`${file} changed: every sketch`, [SKETCH_TESTS, ...files]), reasons: [...reasons, `${file} → every sketch`]};
    }
    if (/^tests\/visual\/[^/]+\.test\.ts$/.test(file)) {
      files.add(file);
      reasons.push(`${file} → that file`);
      continue;
    }

    return allPlan(`${file} is shared code: everything`, allFiles);
  }

  for (const [file, id] of Object.entries(SKETCH_SPECIFIC_TESTS)) {
    if (sketches.has(id) && allFiles.includes(file)) files.add(file);
  }
  if (sketches.size) files.add(SKETCH_TESTS);
  return {files: [...files].sort(), sketches: [...sketches].sort(), reasons};
};

/** Explicitly named sketches, plus any test file dedicated to one of them. */
export const planForSketches = (requested: string[], deps: SketchDeps[], allFiles: string[]): VisualPlan => {
  const ids = new Set(deps.map((sketch) => sketch.id));
  const unknown = requested.filter((id) => !ids.has(id));
  if (unknown.length) {
    throw new Error(`Unknown sketch ${unknown.join(', ')}. Registered: ${[...ids].sort().join(', ')}`);
  }
  const files = new Set([SKETCH_TESTS]);
  for (const [file, id] of Object.entries(SKETCH_SPECIFIC_TESTS)) {
    if (requested.includes(id) && allFiles.includes(file)) files.add(file);
  }
  return {files: [...files].sort(), sketches: [...new Set(requested)].sort(), reasons: ['named on the command line']};
};

/** Sketch filter as an environment variable for sketches.test.ts. */
export const sketchFilterEnv = (plan: VisualPlan) => (plan.sketches === 'all' ? ALL_FILES : plan.sketches.join(','));

/** Parse the filter back; undefined or 'all' selects every sketch. */
export const parseSketchFilter = (value: string | undefined) =>
  (!value || value === ALL_FILES ? null : new Set(value.split(',').filter(Boolean)));
