import React from 'react';
import {AbsoluteFill} from 'remotion';
import {z} from 'zod';
import {clip, font} from '../../assets';
import {Clip} from '../../assets/Clip';
import {clipPlaybackSchema} from '../../assets/clipPlayback';
import {useBeat} from '../../beat/BeatContext';
import {bump, pulse, step, stepRandom} from '../../beat/envelopes';
import {Type} from '../../type/Type';
import {typeSettingsSchema} from '../../type/model';
import {useCanvas} from '../canvas';
import {defineSketch, useAsset, useSketch, type SketchBaseProps} from '../define';

const collage = clip('la-priest', 'clips/movie-2026-11-29-20-08.1.mp4');
const display = font('la-priest', 'Alien Block');
const michroma = font('la-priest', 'Michroma');
const schema = z.object({
  initials: typeSettingsSchema,
  priest: typeSettingsSchema,
  footage: clipPlaybackSchema,
  motion: z.number().min(0).max(1).describe('Amount of type and print displacement'),
});

const paper = '#e0dddc';
const charcoal = '#28272e';
const magenta = '#af2675';
const green = '#68b345';
const paleGreen = '#b5d18e';
const ticks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const crosshatch = (spacing: number) =>
  `repeating-linear-gradient(135deg, ${charcoal} 0 ${spacing * 0.25}px, transparent ${spacing * 0.25}px ${spacing}px)`;

const Poster: React.FC<z.output<typeof schema> & Partial<Pick<SketchBaseProps, 'transparent'>>> = ({
  initials, priest, footage, motion, transparent,
}) => {
  const {width, height, vmin, aspect} = useCanvas();
  const {beat, totalBeats, beatsPerBar, loopPhase} = useBeat();
  const {seed} = useSketch();
  const clipSource = useAsset(collage);
  const {fontFamily} = useAsset(michroma);
  const wide = aspect > 1.12;
  const tall = aspect < 0.79;
  const u = (value: number) => value * vmin;
  const bar = step(beat, beatsPerBar, totalBeats);
  const offbeat = step(beat, 1, totalBeats, 0.5);
  const strike = motion * pulse(bar.phase, {attack: 0.055, decay: 0.23});
  const reply = motion * (offbeat.index % 2 === 0 ? 1 : 0.45)
    * pulse(offbeat.phase, {attack: 0.18, decay: 0.73, curve: 1.3});
  const orbit = motion * Math.sin(2 * Math.PI * loopPhase);
  const sweep = motion * bump(2 * loopPhase);
  const registration = stepRandom(seed('ink-registration'), 0) - 0.5;

  const disc = u(wide ? 84 : tall ? 82 : 69);
  const core = disc * 0.76;
  const discX = width * (wide ? 0.718 : 0.555) + u(3.3 * orbit);
  const discY = height * (wide ? 0.49 : tall ? 0.493 : 0.51) + u(2.4 * sweep);
  const bannerX = wide ? 0.044 : 0.051;
  const bannerY = wide ? 0.532 : tall ? 0.648 : 0.632;
  const bannerWidth = wide ? 0.64 : 0.899;
  const bannerHeight = wide ? 0.302 : tall ? 0.218 : 0.252;
  const bannerAngle = -10 + 9 * reply + 4 * orbit;

  return <AbsoluteFill style={{backgroundColor: transparent ? undefined : paper, overflow: 'hidden', color: charcoal}}>
    <div style={{position: 'absolute', inset: u(2.6), border: `${u(0.2)}px solid ${charcoal}`}} />
    <div style={{position: 'absolute', left: wide ? '60%' : '48%', top: wide ? '-34%' : '9%',
      width: u(wide ? 59 : 83), height: u(wide ? 164 : 147), backgroundColor: paleGreen,
      rotate: `${28 + 9 * orbit}deg`, clipPath: 'polygon(52% 0, 100% 0, 60% 100%, 0 89%)'}} />
    <div style={{position: 'absolute', left: wide ? '6%' : '9%', top: wide ? '49%' : '29%',
      width: u(26), height: u(21), background: crosshatch(u(1.6)), rotate: '-12deg',
      translate: `${u(9 * strike)}px ${u(-3 * reply)}px`}} />

    <div style={{position: 'absolute', left: discX - disc / 2, top: discY - disc / 2,
      width: disc, height: disc, borderRadius: '50%',
      background: `conic-gradient(${magenta} 0 27%, ${green} 27% 72%, ${charcoal} 72% 80%, ${paleGreen} 80%)`,
      rotate: `${360 * loopPhase + 17 * strike}deg`, scale: 1 + 0.06 * strike,
      boxShadow: `${u(1.8)}px ${u(1.3)}px 0 ${charcoal}`}}>
      <div style={{position: 'absolute', inset: '5%', border: `${u(0.3)}px solid ${paper}`, borderRadius: '50%'}} />
      {ticks.map((tick) => <div key={tick} style={{position: 'absolute', inset: '3.5%',
        rotate: `${tick * 30}deg`}}>
        <div style={{margin: 'auto', width: u(tick % 3 === 0 ? 1.4 : 0.55),
          height: u(tick % 3 === 0 ? 3.2 : 1.5), backgroundColor: paper}} />
      </div>)}
    </div>
    <Clip clip={clipSource} playback={footage} channel="collage-disc" fit="cover"
      x={(discX - core / 2) / width} y={(discY - core / 2) / height} width={core / width} height={core / height}
      style={{overflow: 'hidden', borderRadius: '50%', backgroundColor: paper,
        rotate: `${-9 + 21 * orbit - 12 * reply}deg`, scale: 1 + 0.04 * strike,
        outline: `${u(0.55)}px solid ${charcoal}`}} />

    <div style={{position: 'absolute', left: wide ? '82%' : '72%', top: wide ? '67%' : '25%',
      width: u(25), height: u(24), backgroundColor: green, clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
      rotate: `${-19 + 32 * reply}deg`, translate: `${u(-5 * reply)}px ${u(3 * orbit)}px`}} />
    <div style={{position: 'absolute', left: wide ? '51%' : '8%', top: wide ? '8%' : '59%',
      width: u(13), height: u(13), borderRadius: '50%', backgroundColor: charcoal,
      backgroundImage: `repeating-linear-gradient(0deg, transparent 0 ${u(1.35)}px, ${paper} ${u(1.35)}px ${u(1.7)}px)`,
      rotate: `${31 - 40 * sweep}deg`, scale: 1 + 0.19 * reply}} />

    <Type font={michroma} settings={initials} channel="initials" color={charcoal} align={wide ? 'left' : 'center'}
      x={wide ? 0.091 : 0.02} y={wide ? 0.059 : tall ? 0.040 : 0.047}
      width={wide ? 0.51 : 0.96} height={wide ? 0.506 : tall ? 0.291 : 0.345} fontSize={wide ? 55 : 58}
      unitStyle={({energy, index}) => ({
        rotate: `${(index % 2 === 0 ? -1 : 1) * (2 + 11 * energy * motion)}deg`,
        translate: `${u((1.4 + registration) * orbit)}px ${u(-4.6 * energy * motion)}px`,
        scale: `1 ${1.12 + 0.22 * energy * motion}`,
        stroke: 'currentColor', strokeWidth: 5.4,
        strokeLinejoin: 'round',
        filter: `drop-shadow(${u(0.65 + 1.35 * energy * motion)}px ${u(0.55 + 0.9 * energy * motion)}px 0 ${green})`,
      })} />

    <AbsoluteFill style={{rotate: `${bannerAngle}deg`,
      transformOrigin: `${(bannerX + bannerWidth / 2) * 100}% ${(bannerY + bannerHeight / 2) * 100}%`,
      translate: `${u(2 * orbit)}px ${u(-5 * reply)}px`}}>
      <div style={{position: 'absolute', left: `${100 * bannerX}%`, top: `${100 * bannerY}%`,
        width: `${100 * bannerWidth}%`, height: `${100 * bannerHeight}%`, backgroundColor: magenta,
        boxShadow: `${u(1.1)}px ${u(1.58)}px 0 ${charcoal}`}} />
      <Type font={display} settings={priest} channel="priest" color={paper}
        x={bannerX + 0.01} y={bannerY + 0.014} width={bannerWidth - 0.02} height={bannerHeight - 0.033}
        fontSize={wide ? 33 : 30} unitStyle={({energy}) => ({
          translate: `0 ${u(-2.3 * energy * motion)}px`,
          scale: `1 ${1 + 0.16 * energy * motion}`,
          filter: `drop-shadow(${u(0.44 + 0.8 * energy * motion)}px ${u(0.52)}px 0 ${charcoal})`,
        })} />
    </AbsoluteFill>

    <div style={{position: 'absolute', left: '6%', right: '6%', bottom: tall ? '5.5%' : '6%',
      borderTop: `${u(0.25)}px solid ${charcoal}`, paddingTop: u(1.4),
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: u(2.4), overflow: 'hidden'}}>
      <span style={{fontFamily, fontSize: u(2.9), letterSpacing: '0.14em', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden'}}>
        {`${initials.text} ${priest.text}`}
      </span>
      <div style={{flex: 1, height: u(1.2), background: crosshatch(u(1.05))}} />
      <div style={{display: 'flex', flexShrink: 0, width: u(15), height: u(3.2)}}>
        <div style={{flex: 1, backgroundColor: green}} />
        <div style={{flex: 1, backgroundColor: paleGreen}} />
        <div style={{flex: 1, backgroundColor: magenta}} />
      </div>
    </div>
  </AbsoluteFill>;
};

export default defineSketch({
  id: 'la-priest',
  title: 'LA Priest',
  description: 'A kinetic concert poster with two staggered type rhythms and a spinning print collage.',
  timing: {bpm: 128, bars: 4, beatsPerBar: 4, fps: 30},
  schema,
  defaults: {
    initials: {text: 'LA', split: 'letter', mode: 'stagger', division: '1 bar',
      staggerBeats: 0.14, attack: 0.055, decay: 0.26},
    priest: {text: 'Priest', split: 'letter', mode: 'stagger', division: '1/4',
      offsetBeats: 0.36, staggerBeats: 0.095, attack: 0.23, decay: 0.69},
    footage: {mode: 'scrub', division: '1/4', signal: {type: 'lfo', shape: 'sine', cycles: 1, phaseOffset: -0.25}},
    motion: 1,
  },
  Component: Poster,
  assets: [collage, display, michroma],
  clips: (p) => [{clip: collage, playback: p.footage, field: 'footage'}],
  types: (p) => [
    {font: michroma, settings: p.initials, field: 'initials'},
    {font: display, settings: p.priest, field: 'priest'},
  ],
});
