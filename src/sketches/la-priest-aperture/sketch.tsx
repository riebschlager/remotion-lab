import React, {useId} from 'react';
import {AbsoluteFill} from 'remotion';
import {z} from 'zod';
import {clip, font} from '../../assets';
import {Clip} from '../../assets/Clip';
import {clipPlaybackSchema} from '../../assets/clipPlayback';
import {useBeat} from '../../beat/BeatContext';
import {bump, easeInOutSine, pulse, step, stepRandom} from '../../beat/envelopes';
import {mapColor} from '../../beat/modulation';
import {Type} from '../../type/Type';
import {typeSettingsSchema} from '../../type/model';
import {useCanvas} from '../canvas';
import {defineSketch, useAsset, useSketch, type SketchBaseProps} from '../define';

const collage = clip('la-priest', 'clips/movie-2026-11-29-20-08.1.mp4');
const alien = font('la-priest', 'Alien Block');
const nosifer = font('la-priest', 'Nosifer');
const michroma = font('la-priest', 'Michroma');

const schema = z.object({
  title: typeSettingsSchema,
  initials: typeSettingsSchema,
  rail: typeSettingsSchema,
  footage: clipPlaybackSchema,
});

const ink = '#160e1a';
const paper = '#f2e1ea';
const palettes = [
  {field: '#251225', slab: '#ad1d71', accent: '#c4ed88'},
  {field: '#b5d18e', slab: '#60234b', accent: '#f8d4e9'},
  {field: '#ad1d71', slab: '#47112e', accent: '#deefb1'},
  {field: '#e2d0de', slab: '#438139', accent: '#f33f9f'},
] as const;

type ApertureProps = {
  kind: number;
  width: number;
  height: number;
  phase: number;
  alienFamily: string;
  nosiferFamily: string;
};

const Aperture: React.FC<ApertureProps> = ({kind, width, height, phase, alienFamily, nosiferFamily}) => {
  const open = easeInOutSine((phase - 0.035) / 0.23) * easeInOutSine((0.95 - phase) / 0.22);
  const drift = Math.sin(phase * Math.PI * 2);
  const x = (n: number) => n * width;
  const y = (n: number) => n * height;

  switch (kind) {
    case 0:
      return <g transform={`translate(${x(0.036 * drift)} 0) skewX(-13)`}>
        {[0, 1, 2, 3, 4, 5, 6].map((slit) => {
          const center = (slit + 0.8) / 7;
          const shutter = easeInOutSine((phase - slit * 0.021) / 0.23)
            * easeInOutSine((0.95 - phase) / 0.23);
          return <rect key={slit} x={x(center - 0.068 * shutter)} y={y(0.05)}
            width={x(0.136 * shutter)} height={y(0.9)} />;
        })}
      </g>;
    case 1:
      return <g transform={`translate(${x(0.5)} ${y(0.51)}) scale(1 ${open}) rotate(${-10 + 11 * drift})`}>
        <text x={x(-0.43)} y={y(0.24)} fontFamily={nosiferFamily}
          fontSize={y(0.63)} textLength={x(0.86)} lengthAdjust="spacingAndGlyphs">LA</text>
      </g>;
    case 2: {
      const left = 0.08 + 0.32 * (1 - open);
      const right = 0.92 - 0.32 * (1 - open);
      const split = 0.07 + 0.045 * drift;
      return <g transform={`translate(0 ${y(0.5)}) scale(1 ${open})`}>
        <polygon points={`${x(left)},${y(-0.015)} ${x(0.45)},${y(-0.49)} ${x(0.52 - split)},${y(0.03)} ${x(0.24)},${y(0.45)}`} />
        <polygon points={`${x(0.50 + split)},${y(-0.05)} ${x(0.72)},${y(-0.42)} ${x(right)},${y(0.03)} ${x(0.58)},${y(0.48)}`} />
      </g>;
    }
    default:
      return <g transform={`translate(${x(0.5)} ${y(0.5)}) scale(1 ${open}) rotate(${8 - 10 * drift})`}>
        <text x={x(-0.455)} y={y(0.18)} fontFamily={alienFamily}
          fontSize={y(0.55)} textLength={x(0.91)} lengthAdjust="spacingAndGlyphs">Priest</text>
      </g>;
  }
};

const Poster: React.FC<z.output<typeof schema> & Partial<Pick<SketchBaseProps, 'transparent'>>> = ({
  title, initials, rail, footage, transparent,
}) => {
  const {width, height, vmin, aspect} = useCanvas();
  const {beat, beatsPerBar, totalBeats, loopPhase} = useBeat();
  const {seed} = useSketch();
  const video = useAsset(collage);
  const {fontFamily: alienFamily} = useAsset(alien);
  const {fontFamily: nosiferFamily} = useAsset(nosifer);
  const maskId = `aperture-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const bar = step(beat, beatsPerBar, totalBeats);
  const halfBar = step(beat, beatsPerBar / 2, totalBeats);
  const offbeat = step(beat, 1, totalBeats, 0.5);
  const kick = pulse(bar.phase, {attack: 0.065, decay: 0.32, curve: 1.5});
  const reply = pulse(offbeat.phase, {attack: 0.18, decay: 0.64});
  const swing = Math.sin(loopPhase * Math.PI * 2);
  const sweep = bump(loopPhase * 2);
  const current = palettes[bar.index % palettes.length];
  const previous = palettes[((bar.index || bar.stepsPerLoop) - 1) % palettes.length];
  const change = easeInOutSine(bar.phase / 0.19);
  const field = mapColor(change, [previous.field, current.field]);
  const slab = mapColor(change, [previous.slab, current.slab]);
  const accent = mapColor(change, [previous.accent, current.accent]);

  const wide = aspect > 1.15;
  const u = (value: number) => value * vmin;
  const windowX = wide ? 0.338 : 0.073;
  const windowY = wide ? 0.105 : 0.234;
  const windowW = wide ? 0.608 : 0.855;
  const windowH = wide ? 0.661 : 0.514;
  const windowWidth = width * windowW;
  const windowHeight = height * windowH;
  const railShift = (stepRandom(seed('rail-offset'), 0) - 0.5) * 3;

  return <AbsoluteFill style={{overflow: 'hidden', backgroundColor: transparent ? undefined : field}}>
    <AbsoluteFill style={{background: slab,
      clipPath: `polygon(0 ${19 + 11 * kick}%, 100% ${5 + 11 * sweep}%, 100% ${68 + 8 * reply}%, 0 94%)`}} />
    <AbsoluteFill style={{background: accent,
      clipPath: `polygon(${58 + 8 * swing}% 0, ${79 + 12 * kick}% 0, ${33 + 10 * reply}% 100%, ${14 + 7 * swing}% 100%)`}} />
    <div style={{position: 'absolute', inset: u(3.7), border: `${u(0.18)}px solid ${paper}`, opacity: 0.52}} />

    <div style={{position: 'absolute', left: width * windowX, top: height * windowY,
      width: windowWidth, height: windowHeight,
      backgroundColor: ink,
      boxShadow: `${u(1.7 * swing)}px ${u(1.4 + 1.2 * kick)}px 0 ${accent}`}}>
      <AbsoluteFill style={{background: `repeating-linear-gradient(165deg, transparent 0 ${u(1.8)}px, ${accent} ${u(1.8)}px ${u(1.98)}px)`,
        opacity: 0.32, clipPath: 'polygon(0 0, 60% 0, 100% 100%, 56% 100%)'}} />
      <svg width={0} height={0} aria-hidden style={{position: 'absolute'}}>
        <defs>
          <mask id={maskId} x={0} y={0} width={windowWidth} height={windowHeight}
            maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
            <g fill="white">
              <Aperture kind={halfBar.index % 4} phase={halfBar.phase}
                width={windowWidth} height={windowHeight} alienFamily={alienFamily} nosiferFamily={nosiferFamily} />
            </g>
          </mask>
        </defs>
      </svg>
      <AbsoluteFill style={{overflow: 'hidden', maskImage: `url(#${maskId})`}}>
        <Clip clip={video} playback={footage} channel="transmission"
          width={windowW} height={windowH} fit="cover"
          style={{scale: 1.12 + 0.08 * sweep, translate: `${u(2.8 * swing)}px 0`}} />
      </AbsoluteFill>
    </div>

    <Type font={alien} settings={initials} channel="alien-mark" color={accent}
      x={wide ? 0.046 : 0.06} y={wide ? 0.122 : 0.017}
      width={wide ? 0.38 : 0.82} height={wide ? 0.457 : 0.253} fontSize={wide ? 54 : 70}
      unitStyle={({energy, index}) => ({
        translate: `${u((index % 2 ? 3 : -3) * energy)}px ${u((-4.4 + index * 1.5) * energy)}px`,
        rotate: `${(index % 2 ? 1 : -1) * (8 + 21 * energy)}deg`,
        scale: `${1 + 0.12 * energy} ${0.84 + 0.22 * energy}`,
        stroke: ink, strokeWidth: 1.4,
        filter: `drop-shadow(${u(1.5 + 1.2 * energy)}px ${u(1 + 1.75 * energy)}px 0 ${ink})`,
      })} />

    <AbsoluteFill style={{rotate: `${(wide ? -11 : -7) + 5 * reply}deg`,
      transformOrigin: wide ? '27% 65%' : '50% 76%',
      translate: `${u(railShift + 5 * sweep)}px 0`}}>
      <Type font={nosifer} settings={rail} channel="drip-rail" color={accent}
        x={wide ? 0.034 : 0.076} y={wide ? 0.523 : 0.647}
        width={wide ? 0.34 : 0.77} height={wide ? 0.194 : 0.156} fontSize={wide ? 13 : 16}
        align="left" unitStyle={({energy, index}) => ({
          color: 'transparent', stroke: accent, strokeWidth: 2.6 + 2.6 * energy,
          scale: `1 ${0.8 + 0.24 * energy}`,
          translate: `0 ${u((index % 2 ? 1 : -1) * energy * 3.4)}px`,
          filter: `drop-shadow(${u(0.27)}px ${u(0.44)}px 0 ${ink})`,
        })} />
    </AbsoluteFill>

    <AbsoluteFill style={{background: ink,
      clipPath: wide ? 'polygon(0 79%, 100% 73%, 100% 100%, 0 100%)'
        : 'polygon(0 82%, 100% 76%, 100% 100%, 0 100%)'}} />
    <Type font={michroma} settings={title} channel="full-name" color={paper} align="center"
      x={0.04} y={wide ? 0.798 : 0.821}
      width={0.92} height={wide ? 0.157 : 0.14} fontSize={wide ? 21 : 18}
      unitStyle={({energy, index}) => ({
        stroke: 'currentColor', strokeWidth: 2.7,
        rotate: `${(index % 2 ? 1 : -1) * 9 * energy}deg`,
        translate: `0 ${u(-2.15 * energy)}px`,
        scale: `1 ${1.15 + 0.2 * energy}`,
        filter: `drop-shadow(${u(0.45 + 0.8 * energy)}px ${u(0.65)}px 0 ${accent})`,
      })} />
  </AbsoluteFill>;
};

export default defineSketch({
  id: 'la-priest-aperture',
  title: 'LA Priest — Aperture',
  description: 'Beat-locked shutters and letter-shaped holes uncover a moving print collage.',
  timing: {bpm: 128, bars: 4, beatsPerBar: 4, fps: 30},
  schema,
  defaults: {
    title: {text: 'LA Priest', split: 'letter', mode: 'stagger', division: '1/4',
      attack: 0.12, decay: 0.56, staggerBeats: 0.08},
    initials: {text: 'LA', split: 'letter', mode: 'stagger', division: '1 bar',
      attack: 0.075, decay: 0.29, staggerBeats: 0.23},
    rail: {text: 'Priest', split: 'letter', mode: 'stagger', division: '1/2',
      offsetBeats: 0.5, attack: 0.11, decay: 0.54, staggerBeats: 0.14},
    footage: {mode: 'scrub', division: '1/4', signal: {type: 'lfo', shape: 'sine', cycles: 1, phaseOffset: -0.21}},
  },
  Component: Poster,
  assets: [collage, alien, nosifer, michroma],
  clips: (p) => [{clip: collage, playback: p.footage, field: 'footage'}],
  types: (p) => [
    {font: michroma, settings: p.title, field: 'title'},
    {font: alien, settings: p.initials, field: 'initials'},
    {font: nosifer, settings: p.rail, field: 'rail'},
  ],
});
