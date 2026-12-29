# Comets · Phase C.2.2 — Historical dust dynamics and refined Hybrid rendering

**December 28, 2026 · Dust cohesion and visual character refined locally.** The shape of each dust tail now depends on where the comet was when it released the material. [C.1](comet-catalog.md) still places the head. [C.2.1](comet-activity.md) still estimates the coma magnitude and sets the gas activity. A modeled tail can persist after the head sets. Its color, fine structure and visible extent remain estimates.

## Review the sky

Run `npm run study:comets:live`, then open `http://127.0.0.1:5197/?phase=c22r`. The root opens [Phase D](comet-visibility.md). This is a separate, local WebGL 2 build. It starts paused on McNaught at The Entrance, January 19, 2007 at 10:20 UTC, 32° vertical. A narrow opening keeps the head in frame above the controls. Subsequent resizing leaves the camera alone. The ordinary application, saved skies and public tester site are unchanged.

- **Split** or **S** compares Refined Hybrid II on the left with the original Refined Hybrid on the right. Use `?phase=c22` to recover the previous Refined Hybrid and Evolving pair. Drag the divider across the head, or use its slider. **X** swaps sides. **Compare** lets you choose either model and its comparison partner. **H** hides the controls while preserving the split.
- **Compare → Hold sky** fixes the sky, head direction, orientation and camera. Change the appearance date in **Activity** or on the clock. **Hold appearance** instead freezes the dust distribution, coma and plasma at the selected date while the sky advances. A site change still projects from the new site. These comparisons can combine different dates. **Linked** restores the normal clock.
- A date jump shows the new sky, head and plasma while the worker prepares any missing dust maps. **Preparing dust** means the new dust is absent. An error offers **Retry**. Neither case reuses an obsolete tail. Camera movement and zoom do not trigger reconstruction.
- The historical **Jump** menu changes the time only. For a matched location and framing, use a scene link below. Legacy `?scene=M3` without a phase continues to open Phase B.

| Key | Method            | What to look for                                                                                         |
| --- | ----------------- | -------------------------------------------------------------------------------------------------------- |
| 2   | Refined Hybrid II | Continuous dust ridges, a shared envelope for the two NEOWISE bands and individually fading ion strands  |
| V   | Refined Hybrid    | Dated grains with local contrast, a soft envelope, branching plasma and closer Hale-Bopp shell detail    |
| D   | Historical dust   | Same grains and display exposure, with minimal shaping and the C.2.1 head and plasma                     |
| E   | Evolving          | The earlier scaled dust template. `?phase=c2` opens Hale-Bopp with Fixed Hybrid as the comparison        |
| C   | Fixed Hybrid      | The original illustration at a constant source appearance. `?phase=c1` restores this opening             |
| O   | Sky only          | A background check. Press S to recover the pair or choose Sky only in Compare to include it in the split |

### Dust cohesion and visual character

Refined Hybrid II is the adopted visual baseline for Phase D. The [display weights](../tools/visual/comets/historicalDust.ts) act on the same projected releases as the original. Neither the trajectories, the dated grain populations nor the coma photometry change. Switch methods without advancing time to isolate the differences.

- **McNaught.** Light from the two primary populations builds a continuous arc. The brighter ridge follows grains near β 1.31. The narrower contributions from modeled fragmentation remain separate. **Compare → Dust diagnostic → Primary dust only** removes just those contributions from II. The opposite side stays unchanged. The option clears when leaving McNaught or removing II from view.
- **Hale-Bopp.** A stronger inner ivory ridge and a soft transverse falloff preserve the gap beside the gas tail. The two secondary plasma strands fade over different distances and vary independently along their length. The central strand and the shell clock continue through these changes.
- **NEOWISE.** Both bands contribute to a diffuse envelope. Older material and weak signals fade more strongly. The response is independent of the selected date’s maximum and imposes no angular length limit. The transition from coma to dust follows the coma width and pixel footprint in all three comets.

The worker deposits original light and its age moment alongside the two candidate contributions in one pass. The cached RGBA fields carry original radiance, mean release age, weighted primary radiance and weighted fragment radiance respectively. The last channel stays zero for Hale-Bopp and NEOWISE. When a trajectory guide is selected, the viewer rasterizes that family on demand into the age channel of an upload copy. The four cached maps remain unchanged. Two extra floating-point scratch planes use 2 MiB during reconstruction. Guide copies and GPU textures are separate from the 4 MiB map cache.

### Suggested comparisons

1. **McNaught** · `?phase=c22r&scene=M2`. Compare the curved rim and changing gaps between streaks. Try January 17–28 with the sky held, then link the clocks and view several evenings close to 10:05 UTC. At `?phase=c22r&scene=M3` jump to M4 to check the setting fan from Paranal. The dates and sites correspond to the [original reference study](comets.md#historical-geometry).
2. **Hale-Bopp** · `?phase=c22r&scene=H1`. Compare the ivory dust with the much thinner blue plasma. At 2° look for faint arcs around the core. The local structure can change while the magnitude reading stays the same. Try March through April with Hold sky.
3. **NEOWISE** · `?phase=c22r&scene=N4`. Inspect the two overlapping dust bands and subdued ion branch. With Hold sky, compare July 7, July 15 and the end of September. No automatic exposure rescues a faint tail. Use **Sky → Locate head** to check the direction.

### Diagnostics

**Compare → Dust diagnostic** applies to the reconstructed methods. Both Refined versions share the same release-age field before artistic weighting. Release age shows the mean time since the original emission, weighted by scattered light. The logarithmic key runs from cyan to gold at one eighth of the history, then to pink. Old and new grains can overlap in a single pixel.

**Synchrones** join equal-age grains with different radiation response, at 1, 3, 7, 14, 28 and 56 days. **Syndynes** join different ages at a common β, the ratio of radiation pressure to solar gravity. The six values are 0.1, 0.42, 0.7, 1, 1.3 and 1.63. Both sets assume zero launch speed relative to the nucleus. Realizations include dispersion and may depart from the guides. **Reference axes** compare the projected anti-solar direction in cyan with the geocentric negative velocity position angle in orange. These describe the sky instant under a hold. Grain maps use the appearance instant.

**Reconstruction details** gives the local grid interval, nearest map's sample count, angular radius and modeled light with centers outside that radius. The time is the most recently built map, which can be a prefetch. Cache bytes count returned pixel buffers only. **Activity** still plots the original model curves for comparison. Dust index and dust scale describe Evolving. Neither drives release rates or measures a detected tail.

## From the orbit to light

[Sun-centered vectors](comet-orbits.md) give position and velocity in geometric ICRF at release. The [projection](../tools/visual/comets/dustDynamics.ts) subtracts the nucleus light travel time from reception UTC. The grain offset from that nucleus is added to the apparent observer-to-head vector, then projected onto the anti-solar tangent frame using the full angular separation. This uses a common light time and apparent direction correction for the swarm. Differential light travel, aberration and planetary perturbations on individual grains are omitted. The additional orbital history never extends the supported observing dates.

The [propagator](../src/astronomy/comets/grain.ts) evolves a three-dimensional release under solar gravity scaled by 1 − β using a universal-variable solve. At β = 1 the grain travels in a straight line. Larger β allows net outward acceleration. Ejection has radial and out-of-plane components. A projected Gaussian approximates unresolved velocity dispersion. Release times are fixed relative to each perihelion. Staggering the β samples by release avoids regular artificial bands without reseeding on seek.

| Comet     | History | Release step | Samples per primary row | Artistic constraints                                                                          |
| --------- | ------: | -----------: | ----------------------: | --------------------------------------------------------------------------------------------- |
| McNaught  |    60 d |          3 h |                     112 | Broad response around β 0.7 and 1.3. Selected parent populations disperse after 1.15–2.8 days |
| NEOWISE   |    60 d |          6 h |                     112 | Two populations around β 0.42 and 1.63 with a depleted interval between                       |
| Hale-Bopp |   120 d |         12 h |                      64 | Longer-lived dust, slower fading and a broader range of ages                                  |

[Afghan et al.](https://doi.org/10.3847/PSJ/ad856b) inform the two NEOWISE populations. The inferred lower band differs between observing sets. [Price et al.](https://doi.org/10.1016/j.icarus.2018.09.013) motivate irregular McNaught structures and distinct dust responses. A delayed fragmentation component preserves the position and velocity of each modeled parent as β changes. This is an illustrative hypothesis. The bright lanes do not identify measured outbursts. The study does not model magnetic forces, a sodium tail or a solar wind history.

Each release contributes a weighted scattering cross section based on solar distance at emission, a β distribution and survival with age. Contributions include a forward-scattering lobe and inverse-square illumination and observer dilution. The [map](../tools/visual/comets/historicalDust.ts) divides scattered flux by the solid angle of each texel before fixed log encoding. Display gain is fixed per comet. Absolute dust radiance, production rate and naked-eye detection have no calibration here. The [photometry](comet-photometry.md) remains independent.

The [shader](../tools/visual/comets/refined.glsl) samples signed square-root angular coordinates in two 512² RGBA maps. It decodes the signal before interpolating between instants. The head and anti-solar axis move continuously. Interpolating in this frame can soften individual streaks between samples. A trial that also moved every grain by the drift of one β 0.7 guide increased error against direct reconstruction at all seven tested midpoints. At M2, the relative absolute error in square-root brightness over the 0.5°–30° annulus rose from 1.03% to 2.77%. The study retains simple interpolation in the aligned frame. Refined Hybrid derives contrast from the difference between local and broader density in the same field. It keeps the ion tail independent. Hale-Bopp's sunward arc modulation has zero angular mean before display compression. The existing foreground still attenuates the result.

[Grid spacing](../tools/visual/comets/dustGrid.ts) ranges from one to twelve hours. McNaught gets hourly maps from four days before through twelve days after perihelion. Larger angular fields retain dispersed older material later. The [cache](../tools/visual/comets/dustCache.ts) accepts results for the current comet, revision, observer and interval. One worker builds the visible pair first, then adjacent maps. Scrubbing replaces queued dates. Four returned maps occupy 4 MiB. GPU textures, worker scratch space and the orbit tables are separate.

## Refinement verification

With the study running, the focused browser command checks both C.2.2 versions, the split, primary isolation, date changes, replay and the after-setting fan.

```sh
npm run review:comets -- --dust-only
npm test -- tools/visual/comets/historicalDust.test.ts tools/visual/comets/dustCache.test.ts tools/visual/comets/dustGrid.test.ts tools/visual/comets/activity.test.ts
```

The 32 focused tests passed. The Chromium M4 check deliberately delays reconstruction at Paranal with the head already set. It compares identical times, framing, plasma and coma. Dust must lift the average RGB value by at least five code levels across more than half of a fixed 320 × 100 pixel patch above the horizon. The local candidate covered 99.93%. This measures the renderer's output only. [Phase D](comet-visibility.md) evaluates the environmental response independently.

The matched six-hour sequences use 90 samples per comet, about four minutes apart, holding the sky at M2, H1 and N4. The slower sampling resolves the illustrative filament cycles that the earlier multi-week recording skipped. Additional held-sky checks covered the NEOWISE decline through September. WebKit touch checks covered the comparison and primary isolation at 390 × 844 and 568 × 320. The latter opening now clears the lens controls. Captures and recordings stay outside Git. Physical phone testing remains pending.

## Original C.2.2 verification and limits

- `npm test -- tools/visual/comets src/astronomy/comets` originally covered 127 cases. The trajectory checks include the [withheld orbit samples](comet-orbits.md#interpolation-checks) and an independent [RK4 comparison](../src/astronomy/comets/grain.test.ts). The propagator stayed within 1 m of that numerical reference in five 120-day cases. This tests the same idealized force law.
- [Reconstruction tests](../tools/visual/comets/historicalDust.test.ts) cover boundary dates, signed angular area, reproducible releases, observer changes, late coverage and extending the history by 25%. Total modeled light beyond 1° at H1, M2 and N4 differed from the longer histories by about 1.0%, 0.002% and 0.05% respectively. Other dates can be more sensitive.
- One map per supported day at 12:00 UTC at the three reference sites gave 424 maps. An initial fixed radius omitted up to 5.86% of the modeled flux at grain centers. With the expanded fields the sampled worst case fell to 0.0026% or less. This excludes the edge fade, display threshold and local visibility. Median local Node reconstruction times were roughly 18 ms for Hale-Bopp, 37 ms for McNaught and 17 ms for NEOWISE. These are worker workload estimates, separate from interactive latency.
- `npm run review:comets` with the viewer running covers [C.2.2](../tools/visual/comets/reviewDust.ts) and the earlier phases. Two deliberately delayed seeks to M1 matched before the fan arrived. The completed image matched a direct return. A 3,600× replay across a grid boundary reproduced the direct frame. M4 retained visible light after setting. All 40 original Phase B PNGs and five selected earlier historical controls matched the stored images byte for byte.
- Chromium and WebKit touch emulation checked Split, swapping, diagnostics, retry and openings from 320 × 440 to 1280 × 800, including 390 × 844 and 568 × 320. An 18-second synchronized recording holds the sky while the appearance evolves. The recording, matched evening stills and raw data stay outside Git. Physical device performance, scientific visibility qualification and integration into the main application remain open.
