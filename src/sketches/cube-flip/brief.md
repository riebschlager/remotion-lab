# Cube Flip

## Original brief

> let's create a new sketch! this one is based on a grid of cubes. on the
> beats, the cubes rotate in sequence, revealing a face with a new color. the
> patterns in which the cubes in the grid rotate include center-out in a
> circular pattern. diagonal, and random.

Commitments: a grid of cubes; rotations start on the beat and travel through
the grid in sequence; each rotation reveals a face in a new colour; three
orderings: circular center-out, diagonal, random.

Assumptions (open choices): tempo, palette, grid density, how long a wave
takes, the roll direction of each cube, and the order the patterns appear in.

## Idea and hierarchy

A flat mosaic of coloured squares that, on each wave, rolls over cube by cube
so a new colour floods the grid along a readable path. The viewer sees the
*shape of the wave* first (rings, a diagonal front, scattered sparks), then the
3D roll of each cube, then the colour change. Between waves the grid holds
still as a flat field of colour: the rests give each wave a clear start.

True 3D (Three.js via `@remotion/three`): rounded-edge cubes in one scene
under a single perspective camera, ambient light plus a shadow-casting key
from the upper left. A rolling cube shrinks just enough to stay inside its
own cell (no intersections with neighbours) and lifts toward the camera, so
it casts a shadow on the resting grid. Palette colours live only on the
front face; the other faces are a dark side colour. The incoming face warms
from side colour to the new colour as it turns, and the outgoing front cools
to side colour, so every resting cube is the same object and nothing pops.

Camera: rests 8° above and 6° left of square-on and circles that angle with
a 5° radius once per loop (`swayCycles` must be whole, so it closes). Two
rings of off-screen cubes keep the tilted view full-bleed.

## Rhythm

Default 120 BPM, 4 bars of 4/4 (16 beats).

- Wave: one every `wave` division (default `1/2` = 2 beats) → 8 waves per loop.
  The first cube moves on the wave's downbeat.
- Cascade: each cube's delay is its position in the pattern (0..1) times
  `spreadBeats` (default 1.25), floored to `quantizeBeats` (default 1/16 note),
  so the grid flips in groups on sixteenths rather than a smear.
- Flip: each cube rolls 90° over `flipBeats` (0.5 beat) with an ease-out and a
  small overshoot, so the attack lands on the tick.
- Rest: at defaults spread + flip = 1.75 of the 2-beat wave, leaving ¼ beat of
  stillness. Spread may be any length: a longer reveal overlaps the next wave and
  several colour fronts cross the grid at once. Each cube queues its rolls (it
  never starts one mid-roll), so the only rule is flipBeats ≤ wave length. The
  queue is computed as a pure timetable over several warm-up loops and the
  settled loop is shown, so it repeats exactly (tests/cube-flip.test.ts).
- `spreadCurve` shapes the reveal's speed: order^curve × spread. Below 1 the
  front bursts out then slows; above 1 it starts slow and accelerates.

Pattern order cycles through `patterns` (default 8 waves: center-out, diagonal,
random, diagonal, random, center-out, diagonal, random). Colour cycles through `palette` (4 colours). Both index from the
wrapped wave number, and each wave's old colour is the previous wave's new
colour, so the seam is just another wave.

- center-out: delay ∝ distance from the grid centre (circular rings); cubes
  roll outward along their dominant axis.
- diagonal: front sweeps corner to opposite corner, stepping clockwise to the
  next starting corner on each diagonal occurrence; all cubes roll along one
  seeded axis of travel.
- random: seeded per-cube delay and roll direction.

## Look and copy

Ink background `#121014`, cube sides `#2a2630`; palette vermilion `#ff4a1c`, yellow `#ffcf24`,
cobalt `#2b59ff`, bone `#f2ede3`. Slightly rounded cubes with a small gap; matte (roughness 0.55). No text,
no media.

## Assets and treatment

None. Procedural Three.js scene: one shared `RoundedBoxGeometry` (its six
material groups survive rounding) with a material per face.

## Canvas and success criteria

Portrait first, landscape second. The grid fills the canvas edge to edge in
both (density counts cubes across the shorter side). Success: at phone size
the wave's path is identifiable in mid-wave frames for each pattern; rolling
cubes visibly read as 3D; resting frames are calm flat colour; the seam row
looks like any other wave.

## Review notes

- First pass paired 4 patterns with 4 colours, so each colour always arrived by
  the same pattern. Lengthened the default pattern cycle to 8 waves so pairings
  vary across the loop.
- Sheets: `out/preview/cube-flip-portrait/sheet.png`,
  `out/preview/cube-flip-landscape/sheet.png`. On-beat row is flat calm colour
  (every cube has settled); half-beat row shows rings, diagonal fronts from
  different corners, and random scatter, all identifiable at small size.
  Rolling cubes bulge toward the viewer and are drawn above resting neighbours.
- Seam: wave 0 starts on beat 0 from a resting grid, so the join is a still
  frame followed by the first cube moving — measured jump 0. Determinism PASS
  on both canvases.
- Rebuilt in Three.js (replacing the SVG version) on request. First 3D pass
  rendered the palette muddy (cream read grey); raised ambient/key to 2.0/2.6
  so resting fronts sit close to the palette. Full-size stills of F8
  (center-out) and F98 (diagonal) show lifted cubes, visible sides and cast
  shadows. Determinism PASS and seam PASS on portrait and landscape; the camera
  circle makes the grid keystone gently across the loop.
- Spread was originally capped by spread + flip ≤ wave, which rejected almost
  every value in Studio. Replaced with per-cube roll queueing and added
  spreadCurve. Preview at spreadBeats 6
  (`out/preview/cube-flip-spread6/sheet.png`): overlapping fronts make a busier
  patchwork with mixed patterns; seam and determinism PASS. For a long reveal
  that stays one clean front, lengthen `wave` too.
