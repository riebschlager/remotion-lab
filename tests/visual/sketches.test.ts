import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {availableParallelism} from 'node:os';
import path from 'node:path';
import {after, before, describe, test} from 'node:test';
import {difference, inspectLoop, missingSketchAssets, openSession, type Session} from '../../scripts/lib/render';
import {sketches} from '../../src/sketches';
import {seamLead, type Sketch} from '../../src/sketches/define';
import {parseSketchFilter} from '../../scripts/lib/visual-scope';

let session: Session;
const artifacts = path.resolve('out/loop-tests/sketches');

before(async () => { session = await openSession(); }, {timeout: 120_000});
after(async () => { await session?.close(); });

// `npm run test:visual` narrows this to changed sketches; unset means every sketch.
const filter = parseSketchFilter(process.env.VISUAL_SKETCHES);
const unknown = filter ? [...filter].filter((id) => !sketches.some((sketch) => sketch.id === id)) : [];
if (unknown.length) throw new Error(`VISUAL_SKETCHES names unknown sketches: ${unknown.join(', ')}`);
const selected = filter ? sketches.filter((sketch) => filter.has(sketch.id)) : sketches;

/**
 * Two kinds of sketch go wrong when several render at once, so each kind takes turns
 * in its own lane. WebGL pages sharing the GPU differ by a few levels per pixel, which
 * fails the exact determinism check. Video decoding under load can present a
 * neighbouring or unsettled frame.
 */
const usesWebGL = (sketch: Sketch) => {
  const dir = path.resolve('src/sketches', sketch.id);
  return readdirSync(dir).filter((file) => /\.tsx?$/.test(file))
    .some((file) => readFileSync(path.join(dir, file), 'utf8').includes('@remotion/three'));
};

const usesVideo = (sketch: Sketch) => {
  try {
    return sketch.assets(sketch.defaultProps).some((ref) => ref.kind === 'clip' && /\.(mp4|webm|mov|mkv)$/i.test(ref.name));
  } catch {
    return false;
  }
};

// 2D checks share the browser and overlap; each check still renders its own frames in order.
const concurrency = Number(process.env.VISUAL_CONCURRENCY) || Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));

// Every registered sketch gets these checks automatically, on a tall and a wide canvas.
const register = (sketch: Sketch) => {
  // Collection media is not in git. Where it is absent (CI, a fresh clone) the
  // sketch cannot render, so its rendered checks are skipped and say why.
  const missing = missingSketchAssets(sketch);
  const skip = missing.length ? `asset files are not on this machine: ${missing.join('; ')}` : false;

  for (const canvas of ['portrait', 'landscape'] as const) {
    test(`${sketch.id} (${canvas}) renders deterministically and loops`, {skip}, async (t) => {
      const report = await inspectLoop(session, sketch.id, {canvas},
        {dir: path.join(artifacts, `${sketch.id}-${canvas}`)});
      t.diagnostic(`seam=${report.seamJump.toFixed(6)}, beside=${report.neighborMotion.toFixed(6)}, hit=${report.beatAttack.toFixed(6)}`);
      assert.equal(report.width > report.height, canvas === 'landscape');
      assert(report.deterministic, 'Frame 0 changed after out-of-order rendering');
      assert(report.seamOk, 'The loop point jumps more than any sampled motion');
    });
  }

  test(`${sketch.id} seam view shows the loop's own boundary frames`, {skip}, async () => {
    const loop = await session.select(sketch.id);
    const seam = await session.select(`${sketch.id}-seam`);
    const lead = seamLead(loop.durationInFrames, loop.fps);
    assert.equal(seam.durationInFrames, lead * 2);
    const file = (name: string) => path.join(artifacts, `${sketch.id}-${name}.png`);
    assert.equal(difference(await session.still(loop, loop.durationInFrames - 1, file('loop-last'), 0.2),
      await session.still(seam, lead - 1, file('seam-before'), 0.2)), 0);
    assert.equal(difference(await session.still(loop, 0, file('loop-first'), 0.2),
      await session.still(seam, lead, file('seam-after'), 0.2)), 0);
  });

  test(`${sketch.id} rejects invalid props through Remotion`, async () => {
    await assert.rejects(session.select(sketch.id, {bpm: 0}), /bpm/);
    await assert.rejects(session.select(sketch.id, {canvas: 'custom'}), /customSize/);
  });

  if (missing.length) {
    test(`${sketch.id} names its missing asset files instead of rendering`, async () => {
      const namesMissingFiles = (error: Error) =>
        error.message.includes('assets:') && missing.every((message) => error.message.includes(message));
      await assert.rejects(session.select(sketch.id), namesMissingFiles);
      await assert.rejects(session.select(`${sketch.id}-seam`), namesMissingFiles);
    });
  }
};

const webgl = selected.filter(usesWebGL);
const video = selected.filter((sketch) => !webgl.includes(sketch) && usesVideo(sketch));
const flat = selected.filter((sketch) => !webgl.includes(sketch) && !video.includes(sketch));

// The lanes run side by side: 3D and video one check at a time each, other sketches several at once.
describe('sketches', {concurrency: 3}, () => {
  if (webgl.length) describe('3D sketches (one at a time)', {concurrency: 1}, () => webgl.forEach(register));
  if (video.length) describe('video sketches (one at a time)', {concurrency: 1}, () => video.forEach(register));
  if (flat.length) describe('2D sketches', {concurrency}, () => flat.forEach(register));
});
