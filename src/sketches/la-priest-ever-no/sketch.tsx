import React from 'react';
import {AbsoluteFill} from 'remotion';
import {z} from 'zod';
import {clip, font} from '../../assets';
import {Clip} from '../../assets/Clip';
import {clipPlaybackSchema} from '../../assets/clipPlayback';
import {useBeat} from '../../beat/BeatContext';
import {pulse, step} from '../../beat/envelopes';
import {Type} from '../../type/Type';
import {typeSettingsSchema} from '../../type/model';
import {useCanvas} from '../canvas';
import {defineSketch, useAsset, type SketchBaseProps} from '../define';

const collage = clip('la-priest', 'clips/movie-2026-11-29-20-08.1.mp4');
const michroma = font('la-priest', 'Michroma');

const schema = z.object({
  ever: typeSettingsSchema,
  name: typeSettingsSchema,
  footage: clipPlaybackSchema,
  strobeBeats: z.number().min(0).max(0.5).describe('Beats the whole footage field stays inverted after each bar downbeat (0 = off)'),
  tickerCycles: z.number().int().min(0).max(8).describe('Ticker items scrolled per loop'),
});

const paper = '#e0dddc';
const charcoal = '#28272e';
const magenta = '#af2675';
const green = '#68b345';
const paleGreen = '#b5d18e';

/**
 * One primitive's pose, in vmin relative to the hero anchor.
 * w/h are rect size; for the circle w is the diameter and ring the band
 * thickness (>= radius means solid); for the triangle w is its length.
 */
type Pose = {x: number; y: number; w: number; h: number; r: number; ring: number};
type Shape = 'circle' | 'stemL' | 'stemR' | 'diag' | 'tri';
type State = Record<Shape, Pose>;
const shapes: Shape[] = ['circle', 'stemL', 'stemR', 'diag', 'tri'];
const P = (x: number, y: number, w: number, h: number, r = 0, ring = 999): Pose => ({x, y, w, h, r, ring});

// "NO": N from two stems and a diagonal, O as a ring, a play-arrow inside it.
const stem = 11;
const nHeight = 58;
const nGap = 28;
const diagAngle = (Math.atan2(nGap, nHeight) * 180) / Math.PI;
const word: State = {
  stemL: P(-38.5, 0, stem, nHeight),
  stemR: P(-38.5 + nGap, 0, stem, nHeight),
  diag: P(-38.5 + nGap / 2, 0, stem, Math.hypot(nGap, nHeight) - 3, -diagAngle),
  circle: P(20, 0, 48, 48, 0, stem),
  tri: P(21.5, 0, 13, 13),
};

const tilt = (state: State, deg: number, scale: number, dx: number, dy: number): State => {
  const a = (deg * Math.PI) / 180;
  return Object.fromEntries(shapes.map((key) => {
    const p = state[key];
    return [key, {...p, x: dx + scale * (p.x * Math.cos(a) - p.y * Math.sin(a)),
      y: dy + scale * (p.x * Math.sin(a) + p.y * Math.cos(a)),
      w: p.w * scale, h: p.h * scale, r: p.r + deg, ring: p.ring * scale}];
  })) as State;
};

const states: State[] = [
  // Bar 1: interference field.
  {circle: P(8, -14, 92, 92), stemL: P(-10, 22, 14, 190, 90), stemR: P(25, -5, 9, 170, 18),
    diag: P(-30, -30, 20, 90, -45), tri: P(-22, 30, 46, 46, 180)},
  // Bar 2: the word.
  word,
  // Bar 3: barcode columns.
  {circle: P(26, -26, 34, 34), stemL: P(-28, 0, 18, 210, 0), stemR: P(2, 0, 6, 210, 0),
    diag: P(0, 6, 12, 160, 62), tri: P(14, 20, 52, 52, -90)},
  // Bar 4: the word, louder.
  tilt(word, -9, 1.08, 2, 1),
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutBack = (t: number) => {
  const c = 1.9;
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};

const Primitive: React.FC<{kind: Shape; pose: Pose; ax: number; ay: number; u: (n: number) => number}> = ({
  kind, pose, ax, ay, u,
}) => {
  const {width, height} = useCanvas();
  const w = u(Math.max(0, pose.w));
  const h = u(Math.max(0, pose.h));
  let body: React.ReactNode;
  if (kind === 'circle') {
    const r = w / 2;
    const inner = Math.max(0, r - u(pose.ring));
    const circle = (rad: number) => `M ${-rad} 0 A ${rad} ${rad} 0 1 0 ${rad} 0 A ${rad} ${rad} 0 1 0 ${-rad} 0 Z`;
    body = <path d={inner > 0.5 ? `${circle(r)} ${circle(inner)}` : circle(r)} fillRule="evenodd" />;
  } else if (kind === 'tri') {
    const half = (w * 0.577);
    body = <polygon points={`${w * 0.6},0 ${-w * 0.4},${-half} ${-w * 0.4},${half}`} />;
  } else {
    body = <rect x={-w / 2} y={-h / 2} width={w} height={h} />;
  }
  return <svg width={width} height={height} style={{position: 'absolute', inset: 0, mixBlendMode: 'difference'}}>
    <g fill="white" transform={`translate(${ax + u(pose.x)} ${ay + u(pose.y)}) rotate(${pose.r})`}>{body}</g>
  </svg>;
};

const EverNo: React.FC<z.output<typeof schema> & Partial<Pick<SketchBaseProps, 'transparent'>>> = ({
  ever, name, footage, strobeBeats, tickerCycles, transparent,
}) => {
  const {width, height, vmin, aspect} = useCanvas();
  const {beat, beatsPerBar, totalBeats, loopPhase} = useBeat();
  const {fontFamily} = useAsset(michroma);
  const video = useAsset(collage);
  const wide = aspect > 1.15;
  const u = (n: number) => n * vmin;

  const bar = step(beat, beatsPerBar, totalBeats);
  const quarter = step(beat, 1, totalBeats);
  const offbeat = step(beat, 1, totalBeats, 0.5);
  const kick = pulse(quarter.phase, {attack: 0.03, decay: 0.42, curve: 1.6});
  // A hard gate, not a fade: a partially transparent difference layer turns grey.
  const strobing = bar.phase * beatsPerBar < strobeBeats;
  const reply = pulse(offbeat.phase, {attack: 0.12, decay: 0.6});
  const swing = Math.sin(loopPhase * Math.PI * 2);

  // Morph from the previous bar's state into this bar's over half a beat.
  const from = states[(bar.index + states.length - 1) % states.length];
  const to = states[bar.index % states.length];
  const t = easeOutBack(bar.phase * beatsPerBar / 0.55);
  const pump = 1 + 0.045 * kick;
  const ax = wide ? width * 0.7 : width * 0.5;
  const ay = wide ? height * 0.47 : height * 0.475;

  // Ribbon / ticker geometry
  const ribbonY = wide ? 0.8 : 0.708;
  const ribbonH = wide ? 0.1 : 0.08;
  const tickerH = wide ? 0.05 : 0.03;
  const ribbonTilt = -3.5 + 2.2 * reply;
  const item = u(wide ? 34 : 44);
  const items = Math.ceil(width / item) + 4;
  // Items alternate, so one cycle moves a whole pair to keep the seam exact.
  const tickerShift = -((loopPhase * tickerCycles) % 1) * 2 * item;

  return <AbsoluteFill style={{overflow: 'hidden', backgroundColor: transparent ? undefined : charcoal}}>
    <Clip clip={video} playback={footage} channel="full-bleed" fit="cover"
      style={{scale: 1.04 + 0.025 * kick + 0.02 * swing}} />

    {shapes.map((kind) => {
      const a = from[kind];
      const b = to[kind];
      const pose: Pose = {
        x: lerp(a.x, b.x, t) + (kind === 'tri' ? 2.5 * reply : 0),
        y: lerp(a.y, b.y, t) + 1.2 * swing,
        w: lerp(a.w, b.w, t) * pump, h: lerp(a.h, b.h, t) * pump,
        r: lerp(a.r, b.r, t) + (kind === 'tri' ? 10 * reply : 0) + 1.5 * swing,
        ring: lerp(Math.min(a.ring, a.w), Math.min(b.ring, b.w), t) * pump,
      };
      return <Primitive key={kind} kind={kind} pose={pose} ax={ax} ay={ay} u={u} />;
    })}

    {strobing && <AbsoluteFill style={{backgroundColor: 'white', mixBlendMode: 'difference'}} />}

    <Type font={michroma} settings={ever} channel="ever" color={paper} align={wide ? 'left' : 'center'}
      x={wide ? 0.04 : 0.04} y={wide ? 0.08 : 0.075} width={wide ? 0.44 : 0.92} height={wide ? 0.5 : 0.19}
      fontSize={wide ? 40 : 30}
      unitStyle={({energy}) => ({
        transformOrigin: '50% 100%',
        scale: `1 ${1.45 + 0.3 * energy}`,
        translate: `0 ${u(-0.8 * energy)}px`,
        stroke: charcoal, strokeWidth: 11, paintOrder: 'stroke', strokeLinejoin: 'round',
        filter: `drop-shadow(${u(0.9 + 0.9 * energy)}px ${u(0.9 + 0.9 * energy)}px 0 ${magenta})`,
      })} />

    <AbsoluteFill style={{rotate: `${ribbonTilt}deg`, transformOrigin: `50% ${100 * (ribbonY + ribbonH / 2)}%`}}>
      <div style={{position: 'absolute', left: '-10%', width: '120%', top: `${100 * ribbonY}%`, height: `${100 * ribbonH}%`,
        backgroundColor: charcoal, boxShadow: `0 ${u(1.1)}px 0 ${green}`}} />
      <div style={{position: 'absolute', left: '-10%', width: '120%', top: `${100 * (ribbonY + ribbonH)}%`,
        height: `${100 * tickerH}%`, marginTop: u(1.1), backgroundColor: paleGreen, overflow: 'hidden'}}>
        <div style={{position: 'absolute', top: 0, bottom: 0, left: '8.333%', display: 'flex',
          translate: `${tickerShift}px 0`}}>
          {Array.from({length: items}, (_, i) => <div key={i} style={{width: item, flexShrink: 0, display: 'flex',
            alignItems: 'center', gap: u(1.6), color: charcoal, fontFamily, fontSize: u(wide ? 2.6 : 2.4),
            letterSpacing: '0.12em', whiteSpace: 'nowrap'}}>
            <div style={{width: u(1.6), height: u(1.6), flexShrink: 0, backgroundColor: i % 2 ? green : magenta,
              borderRadius: i % 2 ? 0 : '50%'}} />
            {i % 2 ? 'Ever No' : 'LA Priest'}
          </div>)}
        </div>
      </div>
      <Type font={michroma} settings={name} channel="name" color={paper} align="center"
        x={0.06} y={ribbonY + ribbonH * 0.14} width={wide ? 0.6 : 0.88} height={ribbonH * 0.72}
        fontSize={wide ? 8 : 10}
        unitStyle={({energy}) => ({
          translate: `0 ${u(-1.1 * energy)}px`,
          stroke: 'currentColor', strokeWidth: 2.5,
          fill: energy > 0.5 ? paleGreen : paper,
        })} />
    </AbsoluteFill>
  </AbsoluteFill>;
};

export default defineSketch({
  id: 'la-priest-ever-no',
  title: 'LA Priest — Ever No',
  description: 'Full-bleed collage with Bauhaus primitives that invert the footage and assemble "NO" every other bar.',
  timing: {bpm: 128, bars: 4, beatsPerBar: 4, fps: 30},
  canvas: 'portrait',
  schema,
  defaults: {
    ever: {text: 'EVER', split: 'letter', mode: 'stagger', division: '1/4',
      staggerBeats: 0.06, attack: 0.06, decay: 0.5},
    name: {text: 'LA Priest', split: 'letter', mode: 'stagger', division: '1/4',
      offsetBeats: 0.5, staggerBeats: 0.04, attack: 0.1, decay: 0.55},
    footage: {mode: 'scrub', division: '1/4', signal: [
      {type: 'lfo', shape: 'sine', cycles: 1, phaseOffset: 0},
      {type: 'lfo', shape: 'sine', cycles: 1, phaseOffset: 0.5, weight: 0.35},
    ]},
    strobeBeats: 0.1,
    tickerCycles: 2,
  },
  Component: EverNo,
  assets: [collage, michroma],
  clips: (p) => [{clip: collage, playback: p.footage, field: 'footage'}],
  types: (p) => [
    {font: michroma, settings: p.ever, field: 'ever'},
    {font: michroma, settings: p.name, field: 'name'},
  ],
});
