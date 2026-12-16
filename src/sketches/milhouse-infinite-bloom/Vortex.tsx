import React, {useId} from 'react';
import {AbsoluteFill} from 'remotion';
import {useCanvas} from '../canvas';
import {between} from './motion';

type Field = {centerX: number; centerY: number; direction: number; force: number; wave: number};

// Inverse polar mapping moves the painted rings, veins and GIF pixels together.
// The source time never runs backwards. Distances are in short canvas sides.
function displacement(width: number, height: number, {centerX, centerY, force, wave, direction}: Field) {
  const side = Math.min(width, height);
  const map = document.createElement('canvas');
  map.width = Math.round(196 * width / Math.max(width, height));
  map.height = Math.round(196 * height / Math.max(width, height));
  const ctx = map.getContext('2d')!;
  const pixels = ctx.createImageData(map.width, map.height);
  const pull = between(force, 0, 0.38);
  const scale = 0.01 + 2.4 * force + 0.09 * Math.sin(Math.PI * wave);
  for (let j = 0; j < map.height; j++) for (let i = 0; i < map.width; i++) {
    const u = (i + 0.5) / map.width, v = (j + 0.5) / map.height;
    const x = (u - centerX) * width / side, y = (v - centerY) * height / side;
    const r = Math.hypot(x, y);
    const front = (r - wave * 1.1) / 0.095;
    const ripple = Math.sin(Math.PI * wave) * Math.exp(-front * front);
    const angle = -direction * force * 6.4 / (1 + 10 * r * r);
    const stretch = 1 + 0.34 * force / (r + 0.085) - 0.035 * ripple / (r + 0.04);
    const c = Math.cos(angle) * stretch, s = Math.sin(angle) * stretch;
    // Reflect the image outside its original rectangle to keep the corners painted.
    const mirror = (z: number) => 1 - Math.abs(1 - ((z % 2 + 2) % 2));
    const a = mirror(centerX + (0.5 - centerX) * pull + (x * c - y * s) * side / width);
    const b = mirror(centerY + (0.5 - centerY) * pull + (x * s + y * c) * side / height);
    const k = 4 * (j * map.width + i);
    pixels.data[k] = 255 * (0.5 + (a - u) * width / side / scale);
    pixels.data[k + 1] = 255 * (0.5 + (b - v) * height / side / scale);
    pixels.data[k + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return {url: map.toDataURL(), scale: scale * side};
}

export const Vortex: React.FC<React.PropsWithChildren<Field>> = ({children, ...field}) => {
  const {width, height, vmin} = useCanvas();
  const id = useId();
  const map = field.force || (field.wave > 0 && field.wave < 1)
    ? displacement(width, height, field) : null;
  return <>
    {map && <svg width={0} height={0} style={{position: 'absolute'}}>
      <filter id={id} x="0" y="0" width={width} height={height} filterUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB">
        <feImage href={map.url} width={width} height={height} preserveAspectRatio="none" result="flow" />
        <feDisplacementMap in="SourceGraphic" in2="flow" scale={map.scale}
          xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>}
    <AbsoluteFill style={{filter: map ? `url("#${id}") blur(${vmin * 0.21 * field.force}px)` : undefined}}>{children}</AbsoluteFill>
  </>;
};
