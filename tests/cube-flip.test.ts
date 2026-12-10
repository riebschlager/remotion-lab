import assert from 'node:assert/strict';
import {test} from 'node:test';
import sketch, {buildSchedule, SETTLE_LOOPS} from '../src/sketches/cube-flip/sketch';

const seed = (channel: string) => `cube-flip-test-${channel}`;
const base = {
  patterns: ['center-out', 'diagonal', 'random', 'diagonal'] as const,
  spreadBeats: 1.25, spreadCurve: 1, quantizeBeats: 0.25, flipBeats: 0.5,
  waveLen: 2, waves: 8, totalBeats: 16, columns: 10, rows: 15, visCols: 6, visRows: 11, seed,
};

const cases = [
  base,
  {...base, spreadBeats: 6},
  {...base, spreadBeats: 15.5, quantizeBeats: 0},
  {...base, spreadBeats: 9, flipBeats: 2, spreadCurve: 0.3},
  {...base, spreadBeats: 40, flipBeats: 1.5, spreadCurve: 3},
];

test('cube-flip roll timetable repeats exactly in the shown loop, even when slow reveals queue', () => {
  for (const options of cases) {
    const schedule = buildSchedule({...options, patterns: [...options.patterns]});
    for (const rolls of schedule) {
      for (let j = 1; j < rolls.length; j++) {
        assert.ok(rolls[j].start >= rolls[j - 1].start + options.flipBeats - 1e-9, 'a cube never starts a roll mid-roll');
      }
      const shown = rolls.slice(SETTLE_LOOPS * options.waves);
      const before = rolls.slice((SETTLE_LOOPS - 1) * options.waves, SETTLE_LOOPS * options.waves);
      shown.forEach((roll, k) => {
        assert.ok(Math.abs(roll.start - before[k].start - options.totalBeats) < 1e-9,
          `spread ${options.spreadBeats}: wave ${k} must start one loop after the previous loop's`);
      });
    }
  }
});

test('cube-flip accepts any reveal length and rejects only rolls longer than a wave', () => {
  for (const spreadBeats of [0, 1, 1.5, 2, 3.75, 8, 32]) {
    assert.doesNotThrow(() => sketch.resolve({...sketch.defaultProps, spreadBeats}));
  }
  assert.throws(() => sketch.resolve({...sketch.defaultProps, flipBeats: 2.5}), /flipBeats/);
});
