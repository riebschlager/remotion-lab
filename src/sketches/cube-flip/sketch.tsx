import React, {useEffect, useLayoutEffect, useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import {Quaternion, Vector3, type PerspectiveCamera} from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {zColor} from '@remotion/zod-types';
import {z} from 'zod';
import {useBeat} from '../../beat/BeatContext';
import {divisionBeats, mod, stepRandom} from '../../beat/envelopes';
import {divisionSchema} from '../../beat/divisions';
import {useCanvas} from '../canvas';
import {defineSketch, divisionIssues, useSketch, type SketchBaseProps} from '../define';

const patternNames = ['center-out', 'diagonal', 'random'] as const;
type PatternName = (typeof patternNames)[number];

const schema = z.object({
  /** One colour wave starts on every hit of this division. */
  wave: divisionSchema,
  /**
   * How long a reveal takes to cross the grid: beats between the first and last
   * cube starting to roll. Longer than a wave and several colour fronts travel at
   * once; a cube still busy with one roll queues the next.
   */
  spreadBeats: z.number().min(0).max(64).step(0.125),
  /** Shape of the reveal's speed: 1 is even, below 1 bursts out then slows, above 1 starts slow and accelerates. */
  spreadCurve: z.number().min(0.2).max(5).step(0.05),
  /** Beats one cube takes to roll 90°; at most one wave. */
  flipBeats: z.number().min(0.125).max(4).step(0.125),
  /** Snap each cube's start to this grid (0.25 = sixteenths); 0 for a smooth smear. */
  quantizeBeats: z.number().min(0).max(2).step(0.125),
  /** Overshoot of the roll's ease-out; 0 is a plain ease-out. */
  bounce: z.number().min(0).max(3).step(0.05),
  /** How far a rolling cube lifts toward the camera, in cube sizes. */
  lift: z.number().min(0).max(2).step(0.05),
  /** Cubes across the shorter side of the canvas. */
  density: z.number().int().min(2).max(24),
  /** Space between cubes, as a fraction of a cell. */
  gap: z.number().min(0).max(0.6).step(0.01),
  /** Edge rounding, as a fraction of a cube. */
  bevel: z.number().min(0).max(0.3).step(0.01),
  /** Camera field of view in degrees; wider is a stronger perspective. */
  fov: z.number().min(5).max(90).step(1),
  /** Camera resting angle above (+) or below the grid, degrees. */
  pitch: z.number().min(-45).max(45).step(0.5),
  /** Camera resting angle right (+) or left of the grid, degrees. */
  yaw: z.number().min(-45).max(45).step(0.5),
  /** Radius of the camera's slow circle around its resting angle, degrees. */
  sway: z.number().min(0).max(30).step(0.5),
  /** Whole camera circles per loop. */
  swayCycles: z.number().int().min(0).max(16),
  /** Ambient light level. */
  ambient: z.number().min(0).max(6).step(0.05),
  /** Key light level; the key comes from the upper left and casts shadows. */
  key: z.number().min(0).max(12).step(0.05),
  roughness: z.number().min(0).max(1).step(0.01),
  /** Wave orderings, cycled one per wave. */
  patterns: z.array(z.enum(patternNames)).min(1),
  /** Face colours, cycled one per wave. */
  palette: z.array(zColor()).min(2),
  /** Colour of the cube sides that never carry a palette colour. */
  sideColor: zColor(),
  background: zColor(),
});
type Props = z.output<typeof schema>;

type Vec = {x: number; y: number};
const DIRS: Vec[] = [{x: 1, y: 0}, {x: -1, y: 0}, {x: 0, y: 1}, {x: 0, y: -1}];
/** Rows of cubes beyond the visible grid, so a tilted camera never sees an edge. */
const MARGIN = 2;

/** Ease-out with overshoot; starts fast so the roll's attack lands on its tick. */
const backOut = (t: number, c: number) => {
  const s = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (c + 1) * s * s * s + c * s * s;
};
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: string, b: string, t: number) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

/** Which occurrence of its pattern a wave is, counted through the cycling pattern list. */
const occurrence = (patterns: readonly PatternName[], wave: number) => {
  const name = patterns[wave % patterns.length];
  const perCycle = patterns.filter((p) => p === name).length;
  const before = patterns.slice(0, wave % patterns.length).filter((p) => p === name).length;
  return Math.floor(wave / patterns.length) * perCycle + before;
};

// BoxGeometry material slots: +x, -x, +y, -y, +z (front), -z.
const slotFacing = (x: number, y: number) => (x > 0 ? 0 : x < 0 ? 1 : y > 0 ? 2 : 3);

type Roll = {start: number; wave: number; dir: Vec};
/** Loops of the timetable played before the one that is shown, so queued rolls reach a steady state. */
export const SETTLE_LOOPS = 3;

/**
 * Each cube's rolls, in beats from the start of a timetable SETTLE_LOOPS + 1 loops long.
 * A wave asks a cube to start at its wave start + its delay in the pattern. A cube
 * never starts a roll before its previous one has finished, so a slow reveal that
 * overlaps the next wave queues instead of cutting a roll short. Because a cube
 * spends at most one roll per wave (flipBeats <= wave length), the queue drains and
 * repeats exactly from loop to loop; the shown loop is the settled one.
 */
export const buildSchedule = ({
  patterns, spreadBeats, spreadCurve, quantizeBeats, flipBeats, waveLen, waves, totalBeats,
  columns, rows, visCols, visRows, seed,
}: {
  patterns: readonly PatternName[]; spreadBeats: number; spreadCurve: number; quantizeBeats: number;
  flipBeats: number; waveLen: number; waves: number; totalBeats: number;
  columns: number; rows: number; visCols: number; visRows: number; seed: (channel: string) => string;
}): Roll[][] => {
  const midC = (columns - 1) / 2;
  const midR = (rows - 1) / 2;
  const reach = Math.hypot((visCols - 1) / 2, (visRows - 1) / 2) || 1;
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  const sign = (v: number) => (v < 0 ? -1 : 1);

  // Per wave: delay and roll direction for every cube.
  const plans = Array.from({length: waves}, (_, k) => {
    const pattern = patterns[k % patterns.length];
    // Diagonal waves walk clockwise round the corners, one corner per occurrence.
    const corner = (Math.floor(stepRandom(seed('corner'), 0) * 4) + occurrence(patterns, k)) % 4;
    const fromRight = corner === 1 || corner === 2;
    const fromBottom = corner === 2 || corner === 3;
    const rollAcross = stepRandom(seed('diagonal-axis'), k) < 0.5;
    const pick = (i: number, salt: string) => DIRS[Math.floor(stepRandom(seed(salt), k, i) * 4)];
    const plan: {delay: number; dir: Vec}[] = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = row * columns + column;
        // Grid space: x right, y down. Ordering is measured on the visible grid;
        // the off-screen margin rolls at the extremes.
        let order: number;
        let dir: Vec;
        if (pattern === 'center-out') {
          const dx = column - midC;
          const dy = row - midR;
          order = clamp01(Math.hypot(dx, dy) / reach);
          if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dir = pick(i, 'center-dir');
          else if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 1e-6) {
            dir = stepRandom(seed('tie'), k, i) < 0.5 ? {x: sign(dx), y: 0} : {x: 0, y: sign(dy)};
          } else dir = Math.abs(dx) > Math.abs(dy) ? {x: sign(dx), y: 0} : {x: 0, y: sign(dy)};
        } else if (pattern === 'diagonal') {
          const c = (fromRight ? columns - 1 - column : column) - MARGIN;
          const r = (fromBottom ? rows - 1 - row : row) - MARGIN;
          order = clamp01((c + r) / Math.max(1, visCols + visRows - 2));
          dir = rollAcross ? {x: fromRight ? -1 : 1, y: 0} : {x: 0, y: fromBottom ? -1 : 1};
        } else {
          order = stepRandom(seed('order'), k, i);
          dir = pick(i, 'random-dir');
        }
        const raw = Math.pow(order, spreadCurve) * spreadBeats;
        const delay = quantizeBeats > 0
          ? Math.min(spreadBeats, Math.floor(raw / quantizeBeats + 1e-9) * quantizeBeats) : raw;
        plan.push({delay, dir});
      }
    }
    return plan;
  });

  return Array.from({length: columns * rows}, (_, i) => {
    const rolls: Roll[] = [];
    let free = -Infinity;
    for (let loop = 0; loop <= SETTLE_LOOPS; loop++) {
      for (let k = 0; k < waves; k++) {
        const {delay, dir} = plans[k][i];
        const start = Math.max(loop * totalBeats + k * waveLen + delay, free);
        rolls.push({start, wave: k, dir});
        free = start + flipBeats;
      }
    }
    return rolls;
  });
};

/** Places the camera on its beat-locked circle before the frame renders. */
const CameraRig: React.FC<{position: [number, number, number]; fov: number}> = ({position, fov}) => {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.up.set(0, 1, 0);
    camera.fov = fov;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, position[0], position[1], position[2], fov]);
  return null;
};

const CubeFlip: React.FC<Props & Partial<Pick<SketchBaseProps, 'transparent'>>> = (props) => {
  const {
    wave, spreadBeats, spreadCurve, flipBeats, quantizeBeats, bounce, lift, density, gap, bevel, fov, pitch, yaw, sway, swayCycles,
    ambient, key, roughness, patterns, palette, sideColor, background, transparent,
  } = props;
  const {beat, totalBeats, beatsPerBar, loopPhase} = useBeat();
  const {width, height} = useCanvas();
  const {seed} = useSketch();

  const size = 1 - gap;
  const geometry = useMemo(() => new RoundedBoxGeometry(size, size, size, 4, Math.max(1e-4, bevel * size)), [size, bevel]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const waveLen = divisionBeats(wave, beatsPerBar);
  const waves = Math.round(totalBeats / waveLen);
  // Wave w reveals palette[w] over palette[w - 1], seam included.
  const colorOf = (w: number) => palette[mod(w, waves) % palette.length];

  // One world unit per cell; the visible grid fills the canvas at the resting angle.
  const cellPx = Math.min(width, height) / density;
  const visCols = Math.ceil(width / cellPx - 1e-6);
  const visRows = Math.ceil(height / cellPx - 1e-6);
  const columns = visCols + 2 * MARGIN;
  const rows = visRows + 2 * MARGIN;
  const midC = (columns - 1) / 2;
  const midR = (rows - 1) / 2;
  const distance = (height / cellPx) / 2 / Math.tan((fov * Math.PI) / 360);

  // Every cube's roll timetable depends only on props and canvas, never on the frame.
  const schedule = useMemo(() => buildSchedule({
    patterns, spreadBeats, spreadCurve, quantizeBeats, flipBeats, waveLen, waves, totalBeats,
    columns, rows, visCols, visRows, seed,
  }), [patterns, spreadBeats, spreadCurve, quantizeBeats, flipBeats, waveLen, waves, totalBeats,
    columns, rows, visCols, visRows, seed]);
  // Evaluate inside the settled loop of the timetable, so rolls queued across the seam are included.
  const time = SETTLE_LOOPS * totalBeats + beat;

  const cubes: React.ReactNode[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      const rolls = schedule[i];
      let current = rolls[0];
      for (const roll of rolls) {
        if (roll.start > time) break;
        current = roll;
      }
      const dir = current.dir;
      const newColor = colorOf(current.wave);
      const oldColor = colorOf(current.wave - 1);

      const t = (time - current.start) / flipBeats;
      const rolling = t > 0 && t < 1;
      const theta = rolling ? backOut(t, bounce) * (Math.PI / 2) : 0;
      const r = theta / (Math.PI / 2);
      // World space: y up. The roll turns the front face toward u.
      const u = {x: dir.x, y: -dir.y};
      const quaternion = new Quaternion().setFromAxisAngle(new Vector3(-u.y, u.x, 0), theta);
      // Shrink so the turning cube stays inside its own cell, then lift it clear of the grid.
      const fit = 1 / (Math.abs(Math.cos(theta)) + Math.abs(Math.sin(theta)));
      const z = rolling ? lift * size * Math.sin(Math.PI * Math.min(1, t)) : 0;

      const colors = Array<string>(6).fill(sideColor);
      if (!rolling) colors[4] = t >= 1 ? newColor : oldColor;
      else {
        // The incoming side warms into the new colour as it turns to face us, and
        // the outgoing front cools to the side colour, so every rest state is the same cube.
        colors[4] = mix(oldColor, sideColor, smoothstep(0.6, 1, r));
        colors[slotFacing(-u.x, -u.y)] = mix(sideColor, newColor, smoothstep(0, 0.4, r));
      }
      cubes.push(
        <mesh key={i} geometry={geometry} castShadow receiveShadow
          position={[column - midC, -(row - midR), z]} quaternion={quaternion} scale={fit}>
          {colors.map((color, slot) => (
            <meshStandardMaterial key={slot} attach={`material-${slot}`} color={color} roughness={roughness} metalness={0} />
          ))}
        </mesh>,
      );
    }
  }

  // The camera circles its resting angle a whole number of times per loop.
  const swing = Math.PI * 2 * swayCycles * loopPhase;
  const rad = Math.PI / 180;
  const p = (pitch + sway * Math.sin(swing)) * rad;
  const y = (yaw + sway * Math.cos(swing)) * rad;
  const cameraPosition: [number, number, number] = [
    distance * Math.sin(y) * Math.cos(p), distance * Math.sin(p), distance * Math.cos(y) * Math.cos(p),
  ];
  const extent = Math.max(columns, rows) / 2 + 2;

  return (
    <AbsoluteFill style={{backgroundColor: transparent ? undefined : background}}>
      <ThreeCanvas width={width} height={height} flat shadows="percentage"
        camera={{position: cameraPosition, fov, near: 0.1, far: distance * 4}}
        gl={{alpha: true, antialias: true, preserveDrawingBuffer: true}}
        onCreated={({gl}) => gl.setClearColor(0, 0)}>
        <CameraRig position={cameraPosition} fov={fov} />
        <ambientLight intensity={ambient} />
        <directionalLight position={[-6, 8, 12]} intensity={key} castShadow
          shadow-mapSize={[2048, 2048]} shadow-camera-left={-extent} shadow-camera-right={extent}
          shadow-camera-top={extent} shadow-camera-bottom={-extent} shadow-camera-near={1}
          shadow-camera-far={40} shadow-bias={-0.0004} shadow-normalBias={0.02} />
        {cubes}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

export default defineSketch({
  id: 'cube-flip',
  title: 'Cube Flip',
  description: 'A 3D grid of cubes rolls over in waves (center-out, diagonal, random), each revealing a new colour.',
  schema,
  defaults: {
    wave: '1/2', spreadBeats: 1.25, spreadCurve: 1, flipBeats: 0.5, quantizeBeats: 0.25, bounce: 1.2, lift: 0.35,
    density: 6, gap: 0.06, bevel: 0.06, fov: 30, pitch: 8, yaw: -6, sway: 5, swayCycles: 1,
    ambient: 2.0, key: 2.6, roughness: 0.55,
    patterns: ['center-out', 'diagonal', 'random', 'diagonal', 'random', 'center-out', 'diagonal', 'random'],
    palette: ['#ff4a1c', '#ffcf24', '#2b59ff', '#f2ede3'],
    sideColor: '#2a2630',
    background: '#121014',
  },
  Component: CubeFlip,
  validate: (props, timing) => {
    const issues = divisionIssues('wave', props.wave, timing);
    const waveLen = divisionBeats(props.wave, timing.beatsPerBar);
    if (props.flipBeats > waveLen + 1e-9) {
      issues.push(`flipBeats: a roll (${props.flipBeats} beats) must fit in one wave (${waveLen} beats), or cubes could never keep up with the waves`);
    }
    return issues;
  },
  debugDivisions: (props) => [props.wave],
});
