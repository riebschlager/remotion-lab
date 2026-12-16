import React from 'react';
import {stepRandom} from '../../beat/envelopes';
import {useCanvas} from '../canvas';
import {useSketch} from '../define';
import {between} from './motion';

type Props = {
  phase: number; centerX: number; centerY: number; topX: number; topY: number;
  rimColor: string; echoColor: string; direction: number; shards: boolean;
};

export const Filaments: React.FC<Props> = ({
  phase, centerX, centerY, topX, topY, rimColor, echoColor, direction, shards,
}) => {
  const {width, height, vmin} = useCanvas();
  const {seed} = useSketch();
  const x = centerX * width, y = centerY * height;
  const tension = between(phase, 0.26, 0.34) * (1 - between(phase, 0.38, 0.54));
  return <svg width={width} height={height} style={{position: 'absolute', mixBlendMode: 'screen'}}>
    <g opacity={tension} fill="none">
      {[-1, -0.55, 0.5, 1].map((side, i) => {
        const dx = side * vmin;
        const color = i % 2 ? echoColor : rimColor;
        const bow = (6 + 6 * Math.sin(phase * 32 + i)) * dx;
        const d = `M${x + 3 * dx} ${y} C${x + bow} ${y - 10 * vmin}
          ${topX - bow} ${topY + 10 * vmin} ${topX + 3 * dx} ${topY}`;
        return <g key={i} stroke={color}>
          <path d={d} strokeWidth={1.1 * vmin} opacity={0.22} />
          <path d={d} strokeWidth={0.28 * vmin} />
        </g>;
      })}
    </g>
    {shards && Array.from({length: 22}, (_, i) => {
      const t = between(phase, 0.36 + stepRandom(seed('release'), i) * 0.22, 0.79);
      const a = i * 2.4 + direction * 4 * t;
      const r = (1 - t) * (38 + 48 * stepRandom(seed('orbit'), i)) * vmin;
      const size = (0.6 + stepRandom(seed('length'), i)) * vmin;
      return <path key={i} d="M0 0 Q-6 -2 -9 1 Q-6 2 0 0" fill={i % 2 ? rimColor : echoColor}
        opacity={0.78 * Math.sin(Math.PI * t)}
        transform={`translate(${x + r * Math.cos(a)} ${y + r * Math.sin(a)}) rotate(${a * 180 / Math.PI + 180 - direction * 58}) scale(${size})`} />;
    })}
  </svg>;
};
