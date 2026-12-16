export function between(value: number, from: number, to: number) {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

// Reserve three quarters of a bar before the first entrance. No visible wrap,
// even if the user selects a very short excerpt or changes the meter.
export function performanceTimes(room: number, phase: number, bars: number,
  secondsPerBar: number, start: number, end: number) {
  const span = end - start;
  const rate = Math.min(secondsPerBar, span / (bars + 0.75));
  const spacing = (span - 1.75 * rate) / Math.max(1, bars - 1);
  const cue = (index: number) => {
    const slot = bars === 8 ? ((index + 1) * 3) % bars : index;
    return start + 0.75 * rate + slot * spacing;
  };
  return {
    outgoing: cue(room) + phase * rate,
    incoming: Math.max(start, cue((room + 1) % bars) + (phase - 1) * rate),
  };
}

export function choreography(phase: number, diveStart: number, impulse: number) {
  const squash = impulse * between(phase, 0.16, 0.225) * (1 - between(phase, 0.225, 0.25));
  const snap = between(phase, 0.25, 0.34);
  const kick = impulse * snap * (1 - between(phase, 0.34, 0.49));
  const open = snap + 0.24 * kick;
  const plunge = between(phase, diveStart, 0.99);
  return {open, kick, squash, plunge, recoil: -0.43 * open * impulse,
    approach: between(phase, 0.26, diveStart), handoff: between(plunge, 0.69, 0.96)};
}

export function gravity(phase: number, plunge: number, pull: number, roll: number, angle: number) {
  const wave = pull > 0 ? between(phase, 0.25, 0.56) : 0;
  const force = pull * (0.42 * between(phase, 0.35, 0.64) + 0.58 * between(plunge, 0, 0.72));
  const orbit = Math.sin(Math.PI * between(phase, 0.34, 0.87));
  const bank = roll * (Math.sign(angle) * 0.17 * orbit + angle * between(plunge, 0, 0.9));
  return {force, bank, wave, orbit};
}

// Bank angles are radians. Sign drives the orbit, the vortex and the roll.
const dives = [
  {name: 'Discovery', angle: 1.35, pull: 0.83, travel: 0.92, lift: 1, impact: 0.88},
  {name: 'Undertow', angle: -2.55, pull: 1.12, travel: 1.38, lift: 0.96, impact: 1},
  {name: 'Rupture', angle: 3.16, pull: 1, travel: 1, lift: 1.04, impact: 1.32},
  {name: 'Singularity', angle: -Math.PI * 2, pull: 1.24, travel: 1.08, lift: 1.2, impact: 1.08},
] as const;

export const diveFor = (bar: number) => dives[bar % dives.length];
