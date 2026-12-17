# Milestone 7A.4 · Final visual assessment and rendering roadmap

**Fix light leaking through terrain before changing meteor glare.** A smaller halo improves the fast crossing, but it barely affects the brightest spot from a fully hidden meteor. Correct the source visibility first. Then compare the current and proposed optics on the same corrected scene.

This document records the assessment at the end of 7A. **7B through 7G are complete.** The observations of leaked light below describe the original renderer. See the [visibility correction](terrain-visibility.md), [separate head and train glare defaults](meteor-glare.md) and [fireball, breakup and train study](exceptional-meteors.md).

## Decisions from the review

| Decision                                                                                              | Evidence                                                                                                                                                               | Consequence                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Advance 1% broad glare for Refined heads and prompt wakes                                             | V02's +10 footprint fell from 627 to 291 pixels while its +50 core fell from 77 to 73. V04 fell from 962 to 589 and its core became more elongated.                    | Try 89% core, 10% envelope, 1% broad glare at the current widths. V02's core became slightly rounder. Judge direction in motion before adopting.                            |
| Keep the 50 ms tapered shutter, 12% wake and 32 ms decay                                              | V02 retains 47 pixels at +138 ms with either glare share and none without the wake. A 16 ms box makes V02 and V04 nearly round at peak.                                | Leave Instant, shorter shutters and motion tracking available for diagnosis. Do not lengthen faint events.                                                                  |
| Preserve train appearance separately                                                                  | At fixed 40× gain, reducing shared glare shrank V10's one-minute footprint from 11,776 to 9,688 pixels.                                                                | Keep the original 3.5% train default. Protect user edits and test a frame containing both kinds of light.                                                                   |
| Reject wider scatter as a default. Defer the tested highlight curve.                                  | Wider scatter grew V08's bright area from 1,393 to 2,638 pixels. The soft curve reduced pure white from 319 to 101, yet 989 pixels still clipped at least one channel. | Keep the current color response. Revisit bright highlights in 7C only if direction or color still fails after the head adjustment.                                          |
| Retain WebGL 2, the linear half-float meteor sum, byte fallback and separate sky and terrain lighting | Clamping the sum after accumulation produced identical V02, V04 and V08 peak images. V15 already differentiates the ridge, sky and forest without the head in view.    | No new full-screen bloom pass, backend migration or scene-wide HDR conversion. The clamp tested one stage. It cannot establish the cost or benefit of a different pipeline. |

Evidence comes from the [7A.1 scenes](visual-baselines.md), [7A.2 visual direction](visual-direction.md) and [7A.3 experiments](visual-experiments.md). The [desktop data](visual-7a3.csv) cover 44 controls and 185 alternatives. Counts labeled +10 and +50 measure screen levels above a matched background. The V08 core uses +150. The clips were recorded independently. Use exact stills for quantitative comparisons and the [observational references](visual-references.md) for context. No blinded observer study has established a preferred setting.

## Why visibility comes first

At **08:03:48.871 UTC on 14 December 2026**, V07 shows the same southern Geminid in two landscapes. The [scientific comparison](landscapes.md) gives the reference observer a 96.92% chance of seeing it in Open Prairie and 0% in Mountain Valley. The difference is intentional. The following result concerns direct light reaching the renderer.

| Single V07 flight at the current shutter               |  Prairie |     Valley |
| ------------------------------------------------------ | -------: | ---------: |
| Historical midpoint rays blocked by the canonical mask | 0 of 115 | 115 of 115 |
| Visible exposure weight in the scientific diagnostic   |  2.30523 |          0 |
| Untracked weight passed to the rendering callback      |  2.30523 |    2.30523 |
| Selected, motion-tracked weight passed to the callback |  2.30523 |          0 |

[Frame integration](../src/simulation/flights/exposure.ts) tests historical terrain directions for the tracked selection. Ordinary background and untracked selected light can reach [optical spreading](../src/renderer/flights.ts) before the [filtered foreground](../src/renderer/shaders/terrain.frag.glsl) covers the result. This explains how light from a blocked source can reach an adjacent opening.

In the 844 × 390 landscape viewport at DPR 2, **23 of the 25 pixels at +50** project onto open neighboring rays. The brightest is at drawing-buffer pixel (836, 388), bearing 179.869° and elevation 12.520°, across the valley join from the head at 180.284°. At 1% glare, 22 of 24 still project onto open rays and the peak drops only from 85.47 to 83.19 levels above the background. A sharper final alpha edge would still leave light in those openings. Making the tree wider would misrepresent the observation.

<details>
<summary>Reproduce the V07 diagnosis</summary>

Use the [V07 recipe](../tools/visual/scenes.ts), seed 837294, entry `GEM.1.v1.837294.stream.2z03km.2.7.1`, extinction 0.20 and the [original lens](../src/simulation/appearance/index.ts). Query the preceding 180 ms with [createFlightQuery](../src/simulation/flights/region.ts) and isolate the entry by ID. At this instant the closest sampled ray of another emitting flight above the mass cutoff was more than 76° away.

For each [mask fixture](../src/landscapes/maskFixture.ts), compare [visibleExposureWeight](../src/simulation/emission/diagnostics.ts) for its Empirical solution with the sum of head and wake weights emitted by `integrateFrame`. Count blocked physical midpoints before any tracking rotation. Both untracked endpoints of every sampled V07 interval also tested blocked in the valley. Repeat with the solution selected and with motion tracking enabled. The sample count describes this quadrature, so future subdivisions can legitimately change it.

Run `npm run study:visual -- --profile landscape --scenes V07 --stills`. Use the obscured image and its matching background in the manifest. For each qualifying pixel in the measurement region, project the pixel center back through the recorded full-frame camera. For width W, height H, vertical field F, camera elevation e and azimuth a, use radians and zero-based coordinates from the upper left.

```text
f = H / (2 tan(F / 2))
u = (x + 0.5 − W / 2) / f
v = (H / 2 − y − 0.5) / f
w = cos(e) − v sin(e)
bearing   = a + atan2(u, w)
elevation = atan2(sin(e) + v cos(e), hypot(w, u))
```

Convert back to degrees and query [the canonical obstruction](../src/landscapes/obstruction.ts). This counts open directions at pixel centers. It cannot measure partial alpha coverage within a pixel.

</details>

## Implementation order and acceptance

### 7B · Ordinary meteor rendering

#### 7B.1 · Preserve the reference and fix direct visibility

High priority · Medium effort

1. Freeze the historical 7A lens and label it separately from the current build. The [capture stage](../tools/visual/stage.ts) reads the live lens and [Less glare](../tools/visual/variants.ts) assigns 1%. Changing the default first would silently compare 1% with itself. Keep both historical CSVs, recipe identifiers and mask revisions. Record a new 3.5% control after the visibility fix.
2. Apply the canonical obstruction to each contributing physical direction before spreading direct head and wake light. Cover ordinary, selected, tracked and background paths. Resolve partial crossings, including narrow gaps between blocked endpoints. Preserve the final landscape pass. A blocked head at the cursor must not erase earlier light from an open direction.
3. **Pass when** the isolated, fully hidden V07 event contributes zero direct light and matches its no-event control in the valley across all four profiles. The open prairie must retain its unobstructed energy. Test partial crossings against a fine time reference, including visible history after the head disappears. Preserve sky scattering and illumination of exposed distant terrain. A probabilistic missed sighting must never cull a meteor.

#### 7B.2 · Separate the defaults and evaluate the 1% lens

High priority · Medium effort

Use one Refined head and wake recipe for ordinary playback, inspected flights and simultaneous neighbors. Avoid brightness cutoffs that switch profiles during a flare. Give [train light](../src/renderer/trains.ts) its own default, including its fallback when heads use Reference. Distinguish inherited settings from deliberate edits. Keep explicit optical choices consistent through [A/B copy and reset](../src/observer/useAppearance.ts), [restoration](../src/observer/experimentHistory.ts) and the profile readout. The [glare slider](../src/components/AppearancePanel.vue) currently steps by one percentage point. Make 3.5% exactly selectable for comparison.

**Pass when** both V02 and V04 have less outer glow at matched exposure, their direction remains readable, V03 can stay faint, V05 can stay nearly point-like and Moonlight still suppresses V06 contrast. Verify the V02 wake at +138 and +258 ms. V10 train-only frames at 30, 60 and 120 s must retain their original appearance at the default gain for that example. In mixed frames compare the train contribution separately. Keep Reference heads, Enhanced gain, Recovery and explicit edits working.

For the default decision, show unlabeled A/B clips in varied order at 1× without announcing onset. Ask what moved, which way and what remained. Include a no-flight control. Record misses separately from wrong directions. Check the faint pair and the fireball before replaying at 4× detail. **If the only gain is in a magnified still, keep 3.5%.** The visibility correction can ship independently.

### 7C · Exceptional meteors, fragmentation and trains

The [matched 7C study](exceptional-meteors.md) retains the current highlight curve. At the fireball peak the soft response traded white pixels for clipped color channels. Explore now offers fixed and tracked views of both the coincident split and the separated erosion grains. The train sequence checks differential drift, widening and fading at 30, 60 and 120 seconds.

### 7D · Mountain Valley and Open Prairie

The [full-turn landscapes](panorama-production.md) use the same 4K and 8K selection, seam checks and mask alignment rules. Mountain Valley has a new skyline, with the original obstruction preserved for tests. Open Prairie keeps the original sky coverage and quieter groups of grasses. The [desktop reference](visual-7d.csv) includes both revisions.

### 7E · Contrast and environmental illumination

The [matched lighting study](environmental-contrast.md) verifies sky-only, combined and disabled illumination on both landscapes at the 1% lens setting. The flash clears when the shutter closes. The direct wake and unrelated meteors remain independent. The guided fireball now compares two matching shutters and lets the observer turn away or restore the original view at the same instant. Retain the existing display response. Delayed sensitivity remains in Recovery.

### 7F · Environmental motion and final polish

[Grass motion](prairie-motion.md) is an optional Open Prairie effect. Movement starts below −8° elevation and uses the existing simulation clock. Across [four capture profiles](visual-7f.csv), no pixel at or above the cutoff changed. Mountain Valley and the complete V07 image remained identical. The [paired timings](visual-7f-timing.csv) remained within the desktop review budgets. Keep the landscape still by default so the viewer can decide whether the breeze helps or distracts from faint crossings.

Keep the stationary observer, deterministic physical stream and two existing environments. Additional sites, 3D foreground production, ambient audio, new showers and creator features remain outside this roadmap.

### 7G · Landscape art direction

**Both [7G.1 studies](landscape-art-direction.md) were approved and integrated in 7G.2.** The [new desktop baseline](visual-7g2.csv) uses appearance revision 4 for both landscapes. The valley uses obstruction revision 3, and the prairie retains its original mask. The original art brief follows.

Use the pre-7D compositions as the starting point. Preserve the full 360° turn and let the sky have the strongest contrast. Aim for the depth of a painted night landscape, with sharp silhouettes close by and progressively softer, cooler shapes in the distance.

1. **Review two stills before replacing any artwork.** Use [V13](visual-baselines.md) at dawn facing 120° and V11 at night facing 180°. Compare the earlier view, the current view and one proposed refinement of each at the same time, field of view and exposure. Keep grass motion off.
   - **Mountain Valley.** Start from the [original ridgeline](../src/landscapes/fixtures/ridgeline-v1.png). Give the warm dawn glow room between overlapping blue ridges. Group irregular pines toward the sides of the opening. Carry the rhythm around the turn with different silhouettes at other bearings.
   - **Open Prairie.** Keep the low horizon, lone oak and distant folds. Recover the earlier continuous field of fine grasses. Let broad shifts in tone suggest depth, with a few individual seed heads visible close by.
2. **Finish the approved direction.** Fit the two landscapes to the existing panorama system. Verify the silhouettes at night, at dawn and in a fireball flash. Keep the prairie mask. If the valley skyline changes, rebuild and version its mask and recheck the southern Geminid. Preserve the original sky, playback, quality options and optional grass motion.

## Performance and release checks

Six fresh runs of the [existing timing probe](../tools/visual/performance.ts) alternated DPR 1 and 2 on the production build at 1280 × 800 CSS pixels, Apple M5, Chromium 160.0.8195.19, ANGLE Metal. The [raw readings](visual-7a4-timing.csv) count catalog submissions during the quiet +1–5 s and crossing +7–8 s windows. These short checks measure the **current** renderer. They do not establish GPU completion time, candidate performance, thermal stability or real phone performance.

| DPR | Median submissions/s, quiet / crossing | Median p95 interval, quiet / crossing | Longest single interval |
| --- | -------------------------------------: | ------------------------------------: | ----------------------: |
| 1   |                            60.0 / 60.1 |                        18.1 / 19.1 ms |                 23.1 ms |
| 2   |                            60.0 / 60.2 |                        18.3 / 18.4 ms |                 21.0 ms |

**Proposed review budgets.** Aim for 60 fps on this 60 Hz setup. Compare three candidate and three control runs per density under equivalent load, with recording disabled. Investigate either window below 58 median submissions/s, above 20 ms median p95 or with recurring gaps over 33.3 ms. Inspect the worst crossing even if the average passes. All six runs submitted zero catalog and meteor draws over 20 settled paused callbacks. Preserve that behavior. Target at least 30 fps on a physical mobile device and check sustained viewing on the fanless laptop before claiming support. Browser viewport emulation only covers layout and rendering scale.

Keep the current DPR 2 and five-million-pixel caps. Budget zero extra full-screen targets or passes for 7B. One additional RGBA16F buffer at the pixel cap alone would cost about 38 MiB. Keep the [panorama checks](../tools/panoramas.mjs) of 1.5 MiB transfer and 25 MiB estimated mipmapped texture per display image up to 4096 px wide, or 5 MiB and 100 MiB above that. Measure peak overlap during swaps. Retire the legacy valley seam exemption with its replacement.

### Checks before promotion

1. Run `npm run check`, `npm run bench:appearance` and the relevant [browser tests](../e2e). Check the byte fallback separately because the shader probes require floating-point attachments.
2. Repeat the [visual study](visual-experiments.md#run-and-review) at desktop, Retina, portrait and short landscape sizes. Compare exact same-build paused replay, event IDs, physical histories and unaffected layers. Review intentional image changes explicitly.
3. For the short timing pass, run `npm run baseline -- --scenes V01` and repeat with `--profile retina`. Each command also measures V02 on a fresh page. Leave off `--stills` and run other benchmarks separately.
4. Use [landscape validation](panorama-production.md#validation-and-performance) for 7D and `npm run bench:illumination`, `npm run bench:surfaces` and `npm run bench:perception` for 7E. Keep the existing treatment whenever a proposed visual improvement fails its controls.
