import assert from 'node:assert/strict';
import {test} from 'node:test';
import sketch from '../src/sketches/milhouse-infinite-bloom/sketch';
import {choreography, diveFor, gravity, performanceTimes} from '../src/sketches/milhouse-infinite-bloom/motion';

test('moving portal pre-roll stays inside the take and matches position and velocity on every landing', () => {
  for (const bars of [1, 4, 8]) for (const bpm of [72, 120, 157]) {
    for (const [start, end] of [[0, 15.6], [11.8, 14.35], [4, 4.01]]) {
      const at = (room: number, phase: number) =>
        performanceTimes(room, phase, bars, 240 / bpm, start, end);
      const cues = new Set<number>();
      for (let room = 0; room < bars; room++) {
        const next = (room + 1) % bars;
        cues.add(at(room, 0).outgoing);
        const landing = at(room, 1).incoming;
        assert.equal(landing, at(next, 0).outgoing);
        const before = landing - at(room, 0.99).incoming;
        const after = at(next, 0.01).outgoing - landing;
        assert.ok(before > 0 && Math.abs(before - after) < 1e-10);
        for (let i = 0; i <= 120; i++) {
          const sample = at(room, i / 120);
          for (const time of Object.values(sample)) assert.ok(time >= start - 1e-10 && time <= end + 1e-10);
          if (i > 30) assert.ok(sample.incoming > at(room, (i - 1) / 120).incoming);
        }
      }
      assert.equal(cues.size, bars);
    }
  }
});

test('split stays finite, with squash released before the cap opens', () => {
  for (const impulse of [0, 1, 1.5]) for (const diveStart of [0.45, 0.68]) {
    for (let f = 0; f <= 240; f++) {
      const motion = choreography(f / 240, diveStart, impulse);
      assert.ok(Object.values(motion).every(Number.isFinite));
      assert.equal(motion.squash * motion.open, 0);
    }
  }
});

test('Bloom validates inherited source and camera controls', () => {
  for (const props of [{sourceIn: 5, sourceOut: 4}, {sourceOut: 18}, {diveStart: 0.8}, {splitImpulse: -1},
    {rollAmount: 1.5}, {inwardPull: -1}]) {
    for (const validate of [sketch.resolve, sketch.metadata, sketch.seamMetadata]) {
      assert.throws(() => validate({...sketch.defaultProps, ...props}));
    }
  }
});

test('four banks repeat independently of the performance, with neutral and finite extremes', () => {
  assert.equal(new Set([0, 1, 2, 3].map(i => diveFor(i).angle)).size, 4);
  for (let i = 0; i < 4; i++) {
    const dive = diveFor(i);
    assert.deepEqual(dive, diveFor(i + 4));
    for (let f = 0; f <= 120; f++) {
      const phase = f / 120;
      const {plunge} = choreography(phase, 0.55, dive.impact * 1.5);
      const still = gravity(phase, plunge, 0, 0, dive.angle);
      assert.ok(still.force === 0 && still.bank === 0);
      const peak = gravity(phase, plunge, 1.35 * dive.pull, 1.25, dive.angle);
      assert.ok(Object.values(peak).every(Number.isFinite));
    }
  }
});
