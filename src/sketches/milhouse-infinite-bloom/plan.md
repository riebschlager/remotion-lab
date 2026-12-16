# Milhouse Infinite Bloom · Revision plan

**Status** — All three passes implemented. Both formats and all eight crossings reviewed in rendered sequences. Studio playback inspection remains unavailable.

## Creative brief

> i really want to play up milhouse splitting in half and do what we can do make it play through more of the fbx so it's not the same 20 frames of milhouse animation that we see on each iteration. i feel like the dive into the milhouse could be a bit more fun and disorienting. like if we get sucked into milhouse like a the whole universe is swirling into the next milhouse.

**The split breaks the physics of the room.** Milhouse keeps dancing, utterly unbothered. The two halves spring apart, the flower gets dragged into the opening, and the camera loses its balance and follows. The small dancer in the middle is the viewer's anchor. He is already moving when we find him and continues the same gesture as we arrive.

Keep the satin figure, original FBX and palette, horizontal cut, cyan and magenta rims, animated GIF flower groups, 120 BPM, 4/4, one crossing per bar, no text. Preserve the real window through the cut. The incoming room must be visible while the old room still surrounds it. No full-screen dissolve, flash masking the handoff or frozen landing pose.

**Working assumption** — Try eight bars (16 seconds) for the longer performance. The existing default is four. Compare both before settling the default. Keep four bars usable and retain the original tempo and cadence. Angles, effects and beat subdivisions below are starting points for review.

## Before implementation

- [x] Read the root README, AGENTS.md, local brief-to-sketch, beat-loop and Remotion best-practices skills. Read [the brief](brief.md), especially “Cross the threshold” and “GIF groups in each room”. Append this revision request and implementation assumptions to the brief before changing code. Preserve its earlier reviews.
- [x] Inspect the [portrait](../../../out/preview/bloom-groups-portrait/sheet.png) and [landscape](../../../out/preview/bloom-groups-landscape/sheet.png) baselines. If absent, generate both before editing. Keep comparison frames of the intact pose, open split, approach, rim crossing and arrival.
- [x] Check the working tree and preserve unrelated edits. Work in this sketch directory. No new composition, registry, Root, preset or shared schema changes. Keep the standalone Portal Dive and Infinite Bloom sketches visually unchanged.

### Where the current behavior lives

| Read | What to follow |
| --- | --- |
| [Local sketch](sketch.tsx) | `roomTextures` assigns seeded groups. `paint` draws the current and next bloom. Only the outgoing bloom gets a small `innerCurl`. Timing and performance defaults come from Portal Dive. |
| [Portal Dive](../milhouse-portal-dive/sketch.tsx) | `Studio` samples the same bar phase every time. The offscreen draw swaps in `performance.first`. The upper half moves, the lower stays put. Follow `portalTransition`, the camera, `projectCut`, the shader and the DOM aperture together. |
| [FBX sampling](../milhouse-portal-dive/animation.ts) and [slicing](../milhouse-portal-dive/sliceGeometry.ts) | The 17.233 s take currently repeats 11.8–14.35 s. The mixer seeks absolute time. Normalization currently uses three poses. Slices have local centers. |
| [Portal geometry](../milhouse-portal-dive/portalGeometry.ts) and [projection](../milhouse-portal-dive/projectCut.ts) | The entry point and safe clearance come from the actual cut. Projection currently assumes a vertical offset. Revisit that assumption before moving the lower half. |
| [Infinite Bloom](../infinite-bloom/sketch.tsx) | Ring identity, outward progress, petal shape and GIF playback are separate. Preserve the continuous texture clock while changing spatial motion. |

Reuse exported helpers where possible. Put new timing math in a pure local module and the custom scene in a local component. Where sibling internals are private, adapt only the necessary rendering code locally. Avoid maintaining a second copy of unrelated controls or asset logic. Keep the local room selector and declarations as the source of truth.

## One bar of choreography

| Beat | What the viewer should see |
| --- | --- |
| 1 | Arrive upright on a distinct moving pose. Leave enough time to read the intact silhouette. A slight compression and hairline of cyan anticipate the split late in the beat. |
| 2 | Snap apart on the hit. The upper half springs up and tilts away. The lower half kicks down more subtly. Both overshoot, counter-rotate and settle. A ripple travels outward through the petals. |
| 3 | Hold a generous, unmistakable gap while both halves dance. See a smaller moving Milhouse inside. The inner rings start to spiral inward. The camera drifts off-axis. |
| 4 | Accelerate into the lower cut. Pass close to one rim. Peak roll and radial stretch in the last half-beat, then let the incoming dancer and flower take over. |

Keep the split readable before the camera takes over. Separate the start of the approach from peak acceleration. The existing `diveStart` tops out at 0.68 of a bar, so shape the acceleration curve independently. Use wrapped beat math throughout, including at other tempos and frame rates.

## Pass 1 · Make the performance and split work on their own

- [x] **Survey the take.** Make a low-resolution pose sheet across the supplied `milhouse-01/milhouse-2.fbx`. Check extreme head, hand and hip positions, cut area, disconnected arm sections and lens clearance. Pick the broadest usable range. Do not assume every pose supports a clean portal. Keep one scale and floor reference across the take. Check the existing three-sample normalization against the extremes.
- [x] **Give each room a source start.** Override the inherited excerpt and timing locally. Map room index and fractional beat to source seconds. Keep the outgoing rig playing through the plunge. Avoid stretching the entire take into each bar. For short loops, favor distinct excerpts at a natural rate over speeding up the dance. Retain valid `sourceIn` and `sourceOut` controls and validate any new cross-field constraints in the sketch definition.
- [x] **Animate the preview independently.** Sample the next room at its scheduled start minus the time remaining until arrival. Continue through the exact same pose and velocity on the downbeat. A practical eight-bar trial reserves roughly 1.2 s of pre-roll at the head of the take, then uses starts at 1.2, 3.2, …, 15.2 s. With this schedule, first reveal the dancer no earlier than 1.2 s before arrival. For earlier reveals or shorter excerpts, adjust the schedule or playback rate to provide enough lead-in. Never wrap a non-looping FBX while visible. On the last dive preview room zero using its pre-roll, even while the outgoing figure finishes the take.
- [x] **Keep the offscreen draw isolated.** Use the incoming pose's own geometry and section centers, with intact transforms and no gates. Restore all outgoing transforms, geometry, visibility and render target in `finally`, or use a separate intact rig. Keep the incoming sample advancing after `arrived` becomes true. Dispose replaced geometry and targets. Verify seeking backward and rendering frames out of order.
- [x] **Stage the split.** Try a short squash, a sharp release, one overshoot and a slower settle. Preserve `lift` and `slide`. Give the lower half a smaller opposing movement. Transform its mesh, cap, entry point and projected aperture together using the same world transform. Start with vertical recoil if tilt compromises the opening. Keep the upper half clear of the lens.
- [ ] **Review before effects.** Compare all arrivals side by side and play at speed. Can you identify different gestures? Can you see both cut faces and follow the little dancer across the downbeat? If the two figures look synchronized throughout the preview, try staggered source windows while retaining continuous arrivals.

## Pass 2 · Pull the departing universe into the cut

- [x] **Establish one screen-space center.** Derive it from the animated lower cap after camera position, roll, zoom and projection are final. Feed that same frame's result to the outgoing flower, portal shader and DOM clip path. Compute it in their common render path without React state or previous-frame feedback. Check vertical coordinate conventions and aspect ratio.
- [x] **Reverse the flower spatially.** Start with the inner rings. Bend petal tips toward the moving center, rotate inner radii faster than outer radii, then stretch the textures into trailing ribbons. Keep some outer petals recognizable until late. Use continuous weights so rings do not pop when their slots recycle. Keep GIFs playing forward and preserve the existing seeded groups, folder picker, variant and transparent behavior.
- [x] **Move the camera.** Try a small orbit, an off-axis approach, then a rapidly accelerating roll about the view axis. Test a brief wider field of view before the existing clearance-based zoom. Preserve the safe crossing distance. Apply the strongest spin to the departing world. Keep the incoming view legible and upright. Let the rim hide any outgoing reset. Carry residual motion across the bar only if both sides of the handoff match.
- [x] **Protect the window.** Keep the incoming flower and dancer aligned as the aperture expands. The same incoming group, GIF times, framing and dancer must become the landing shot. Verify coverage of all four corners before dropping the outgoing geometry, especially in landscape. Inspect consecutive frames for shirt flashes, stray triangles, exposed background and sudden changes of scale.

**Review gate** — At phone size, the flower should visibly fall into the moving waist opening before the camera follows. If it reads as a spinning flat image, reduce camera roll and improve the difference in motion between inner and outer rings first.

## Pass 3 · Give the dives distinct personalities

Start with four authored variations. Repeat the arc with different performance samples in bars 5–8. Preserve the four recognizable lead GIFs and check how the companion groups repeat. Use `useSketch().seed()` for any new variation. Keep the default sequence intentional.

| Dive | Split and crossing |
| --- | --- |
| Discovery | Clean lift, gentle clockwise bank, first inward curl. |
| Undertow | More sideways travel, counterclockwise corkscrew, long petal ribbons. |
| Rupture | Sharp recoil, near-inversion, brief prismatic fragmentation at the edges. |
| Singularity | Widest readable gap, strongest inward collapse, test a full roll only if readable. |

- [x] Try a few receding cyan and magenta contour echoes inside the aperture. Rush them past the lens for a fraction of a beat. Keep the center clear.
- [x] Audition elastic light strands between the halves and a few drifting petal fragments separately. Remove effects that obscure the split or compete with the face.
- [x] Expose only useful, bounded Studio controls after tuning. Prioritize split impulse, inward pull and roll amount. Make zero intensity useful for comparisons. Keep diagnostics off. Check moderate and extreme settings on both canvases.

## Verification and handoff

- [x] Add pure tests for source bounds, moving pre-roll, continuity at each arrival including last-to-first, stable variation, and finite transforms. Cover four and eight bars, changed tempo, narrow source ranges and invalid settings. Check metadata validation and existing controls.
- [ ] Run the project checks below. Preserve each preview directory under a unique pass-and-canvas name before the next preview overwrites it. Open both sheets and inspect Studio playback. For docs-only changes run `npm run check`.

```sh
npm run check
npm run test:visual
npm run preview -- milhouse-infinite-bloom
# Preserve the portrait output before continuing.
npm run preview -- milhouse-infinite-bloom --props='{"canvas":"landscape"}'
```

- [x] Inspect every crossing, including the seam. Sample the anticipation, maximum separation, moving preview, fastest roll and successive frames around arrival. Derive frames from actual preview timing. Repeat a difficult mid-dive frame after later rooms and compare pixels. Fix determinism failures and unintended seam warnings. A passing sheet alone cannot establish that the motion works.
- [ ] Compare the original and revised loops at normal speed. Preserve the deadpan dance, readable gap, sharp destination and sense of being pulled through a physical opening. If the frame gets busy, remove embellishments first.
- [x] Update [brief.md](brief.md) with chosen timing, actual source range, tradeoffs, review evidence and links to preserved previews. Tick completed items here and leave the next unfinished step and any blockers below. Report checks accurately. No export, commit or publishing unless requested.

**Next step** — Review at normal speed in Studio when browser access is available. F48 repeated exactly on each canvas in separate browsers. See brief.md for the shared-browser color variation, visual decisions and preserved review sheets. No export or commit.

### Review record

- All three passes and both orientations have rendered studies linked in the brief.
- The standard strict previews passed. The project suite passed 116 unit tests and four visual tests. Software WebGL and isolated browser repeats were exact.
- The unchecked portions of review items 51, 80 and 91 concern live Studio playback. The CLI opened Studio but the computer-use browser host was unavailable. Frame sequences cover all landings, the original comparison, four and eight bars, and minimum and maximum control studies.

One rerun overlapping other checks failed landscape F0 equality (71 channel
values differed by at most 2 of 255). The [diagnostic](../../../out/preview/gravity-gpu-diagnostic/frames/00000.png)
and its repeat are preserved. The final standalone npm run test:visual passed
all four checks including exact F0 reproduction. Use a quiet GPU for review.
