# LA Priest — Ever No

> the open changes are from another agent's attempt at two versions of a poster described in src/sketches/la-priest/brief.md and src/sketches/la-priest-aperture/brief.md. i think they are interesting starts, but i'm looking for something more visually interesting. please read both briefs and use them to produce a new sketch with a brief inspired by the direction you see present in both briefs. additional context that may help inform your direction. the video is meant to be an instagram reel that showcases the LA Priest song "Ever No".

## What carries over, and what changes

Both earlier sketches share a Bauhaus poster grammar: oversized Michroma capitals, hard geometric
primitives, offset ink, the source clip's magenta/green palette, and a 128 BPM four-bar phrase.
Both also keep the footage *inside a box*: the first in a disc, the second behind masks that are
closed for most on-beat frames. The layout of each never changes, so neither reads as a reel.

This version turns that inside out. The collage is already 9:16 at 1080×1920, so it runs
**full-bleed**, always visible. The geometry stops being a container and becomes a lens.

## Focal idea: negation

The song is "Ever No", so the shapes *negate*. Every Bauhaus primitive is white with
`mix-blend-mode: difference`, so it inverts the footage beneath it. Because the clip is
built from complementary inks, inversion swaps them: magenta becomes mint green, lime becomes violet.
Where two primitives overlap they cancel back to the original colours, like an XOR. That produces the
op-art interference patterns typical of Bauhaus construction.

The five primitives (a circle, two stems, a diagonal and a triangle) rebuild the composition on
every bar:

| Bar | State | Reads as |
| --- | --- | --- |
| 1 | Scatter A: giant disc, a full-width band, crossing bars and a big triangle | interference field |
| 2 | **NO**: stems + diagonal assemble an N, the disc opens into a ring O, the triangle becomes a play arrow inside the O | the word |
| 3 | Scatter B: tall barcode columns, small high disc, a steep diagonal and a rising triangle | interference field |
| 4 | **NO**, tilted and enlarged | the word, louder |

The order is call and response, EVER ... NO. "EVER" stays readable at the top for the whole
loop, and the geometry answers "NO" on every other bar, so the full title can be read at least
once per two bars.

## Copy

- **Ever No**: the song title. "EVER" is set in Michroma, and "NO" is built from primitives. Assumption: the reel
  showcases the song, so its title is the hero and the band name is the signature.
- **LA Priest**: the exact band name, in Michroma on a charcoal ribbon.
- Ticker: "LA Priest" and "Ever No" repeat in small Michroma along a pale-green strip.
- Add no venue, date, label or other text.

## Rhythm and motion

Use 128 BPM, four bars of 4/4 at 30 fps (225 frames, about 7.0 s), the same clock as the earlier sketches.
The source is silent, so the beat clock is the only driver.

- **Bar downbeats (lead):** the primitives snap from the previous state to the next with a
  back-eased overshoot over half a beat. A one-frame-scale white difference strobe inverts the
  whole footage field on each downbeat. The strobe sits under the type, so the words never flash.
  The loop's frame 0 is a downbeat, so the seam row starts with a strobe and a launch. That is an
  intended hit.
- **Every beat:** the primitives pump in scale. The "EVER" letters ripple left to right with a short stagger
  and a tall vertical stretch.
- **Offbeats (answer):** the "LA Priest" letters lift, the ribbon rocks, and the triangle kicks.
- **Continuous:** the footage zooms gently on the kick. The ticker scrolls whole item widths per loop,
  and the geometry drifts in whole LFO cycles.

## Assets

- `la-priest/clips/movie-2026-11-29-20-08.1.mp4`: an opaque, silent 1080×1920 collage of 901 frames. It
  does not loop at the source (seam difference 0.13 vs 0.02 neighbour). The filmstrip shows dense magenta and lime
  magazine fragments, faces and print blocks. **Scrub** with a weighted pair of opposite-phase
  sines, which settles to a 0.24-amplitude sine around the middle. It wanders through roughly frames 230–670
  about 4 source frames per output frame instead of the 8 a full-range sweep would need, so faces
  stay recognizable. The smooth signal has no endpoint cut.
- **Michroma Regular** (static, full ASCII) sets "EVER", "LA Priest" and the ticker. It has a heavy charcoal
  stroke painted behind a paper fill, so it holds up over the busy collage.
- Alien Block and Nosifer are not used. Their solid or dripping shapes lost legibility in the
  earlier sheets, and the constructed NO replaces the display-face role.

## Palette

The palette was sampled earlier from the clip: paper `#e0dddc`, charcoal `#28272e`, magenta `#af2675`,
leaf green `#68b345` and pale green `#b5d18e`. The inversion supplies the clip's own negative.

## Canvas

Use portrait 1080×1920 as the Instagram Reel master. Keep critical copy out of the Reels UI.
The top ~7% holds the header, the bottom ~20% holds the caption and audio, and the right ~12% holds the action rail. "EVER" begins
below 7%, the ribbon sits above 80%, and the NO is centred left of the action rail. Landscape
anchors the geometry on the right and the type on the left as a secondary check.

## Success criteria

- At phone size "EVER" and "LA Priest" are readable on every frame, and "NO" is readable in bars 2 and 4.
- The four bar states differ clearly, and the morphs are visible between them.
- The footage reads as moving collage everywhere, in its original and inverted colours.
- The seam row looks like any other downbeat (strobe + launch), and renders are deterministic.

## Review notes

The first portrait sheet showed the downbeat strobe fading through a partially transparent
difference layer, which turned the frame grey (seam F2). The strobe is now a hard gate,
`strobeBeats` (0.1 beat ≈ frames 0–1 of each bar), so it reads as a clean inversion. The
portrait sheet shows EVER readable on every frame and the constructed NO formed in bars 2 and 4 (F85, F197). The
interference fields of bars 1 and 3 are visibly different: diagonal checkerboards versus barcode
columns. The play-arrow sits inside the O. Landscape started with an undersized EVER and was enlarged,
so it now reads EVER → NO left to right. Both canvases passed the determinism and seam checks. The seam row
shows the intended downbeat strobe and launch.
