# Phase C.5.1 · What limits our clouds?

**Complete in the dedicated viewer.** Keep the Phase C field and Standard renderer as the control. Start C.5.2 with the shape of detached cumulus and the structure of cirrus. The isolated comparisons show why simply increasing quality would leave some of the most conspicuous defects in place. Daylight, twilight and night have equal weight. The Moonlit Geminids crossing is a required check.

## Review it locally

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c5`. Append `?phase=c5` to the printed URL if you chose another port. The study server serves a snapshot, so restart it after edits. The main app, library and scenario files never load the Lab. [Original Phase C](procedural-clouds.md) stays at `?phase=c`, Phase B at `?air` and Phase A at the root.

1. Choose **Daylight** and press **M**. In **Adjust → Lab**, select **Steps**. Close the panel and drag the divider or use its arrow keys. Look above the central bank. The grain recedes but the isolated pillars persist. Press **T** to see them in transmission. Use **S** to leave split view.
2. Choose **Last light**, press **M** and select **Buffer**. Look at the pink layer and the edge of the foreground cloud. Compare with **Steps**. The buffer changes the scale of the noise. More steps smooth out the edge.
3. Choose **Moonlit Geminids**, press **M** and select **Shadows**. The narrow streak sits below and left of the Moon. Compare **Adjust → Readings → Measure meteor** on each side. The measurement evaluates the entire flight through the same weather.
4. For a timing sample, pause on a single cloudy view. Use **B** for the selected quality or **C** for the comparison, then **Measure passes**. Keep the view still. The report clears on changes. Browsers without a GPU timer retain the visual comparisons.

Changing the comparison returns to Standard on the left and the chosen trial on the right. It retains the UTC, camera, play state, weather and regions. The profile follows you across scenes. Changing scenes replaces weather and local edits. **0** restores the camera and **H** hides the controls. **Reference** restores the original denser comparison.

## Visual evidence

The [field photograph guide](cloud-references.md) pairs eight ground-level photographs with simulations. The offline review contains 84 lossless frames across 15 scenes. Each has Standard, Reference, Transmission and Clear. CL02, CL03, CL04 and CL06 also have Fine and five one-variable trials. All 48 original scene and mode combinations matched their archived Phase C PNG hashes on the recorded Mac. That is a local regression result. Other hardware may round differently.

Match pointer type as well as viewport when comparing hashes. At 1280 × 800 with 1× pixel density, touch emulation selects the [compact panorama](../src/renderer/skyAssets.ts#L139). In the four daylight cases comparisons with desktop first differed at the terrain around row 637 or 638. The recorded capture and timing sweeps use desktop input. The interaction check enables touch.

| Case                                                 | Observation                                                                                                                                                              | Follow-up                                                                                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CL02 Daylight and CL15 Placed formation              | The isolated additions read as a single compact mass. In the generated bank, the upright wisps and abrupt sides survive Reference and appear in Transmission.            | Vary footprint with height, cluster crowns and taper boundaries while retaining a quiet base. Check placement at zero generated coverage.                      |
| CL03 Wind shear and CL13 Rolling banks               | The low clouds above the ridge break into horizontal steps. The connected cells of CL13 change shading markedly in Reference, yet many share the same flattened profile. | Keep separate checks for grazing-angle sampling, connected cells and internal shadows. CL13 had the largest Standard difference of all 15 cases at 4.45 codes. |
| CL01 Golden hour, CL04 Last light and CL05 Blue hour | High streaks remain broad with blunt endings even after the low edges smooth out. The warm high layer against cooler low clouds already conveys altitude.                | Preserve the lighting sequence. Test curved, tapered filaments on the high sheet and compare their motion with the low deck.                                   |
| CL11 Overcast and CL14 Thin veil                     | Overcast has broad low-contrast variation. The high veil transmits more light and shows repeating patches.                                                               | Keep these two quiet controls distinct. Do not introduce billows into every family.                                                                            |
| CL06 Moonlit Geminids                                | Shadow sampling changes the underside near the gap. The faint streak and its direct-light reading serve different purposes.                                              | Keep the direct crossing independent of display quality. Inspect the visible edge separately.                                                                  |
| CL07 Northern curtains and CL08 Twin fireballs       | The low silhouette interrupts the curtains. At the flash the visible sky can hide the bright source while ground light remains.                                          | Keep direct occlusion separate from transient illumination. Follow the event through a moving gap before adopting reuse.                                       |
| CL09 Rural night and CL10 City glow                  | The same weather shows more prominent undersides in the brighter sky.                                                                                                    | Preserve missing stars as a cue in dark skies. Check artificial illumination independently of cover.                                                           |
| CL12 Clear atmosphere                                | Clear and Standard match with both decks absent.                                                                                                                         | Preserve the bypass and release intermediate textures.                                                                                                         |

## Isolating sampling choices

[Trial definitions](../tools/visual/clouds/lab.ts) share the [original profiles](../src/renderer/clouds/sampling.ts). The table gives mean absolute differences from Reference per 8-bit sRGB channel across the top 640 rows of a 1280 × 800 capture. The crop includes some terrain and clear pixels. Each column compares one scene at fixed UTC, field, camera and atmosphere. Lower means closer to this particular renderer. It cannot establish physical accuracy. Inspect local edges and motion alongside the averages.

| Configuration                      |  Daylight | Wind shear | Last light | Moonlit Geminids |
| ---------------------------------- | --------: | ---------: | ---------: | ---------------: |
| Standard                           |     0.687 |      2.482 |      0.569 |            1.974 |
| Buffer · cap 512 → 1280 px         |     0.654 |      2.302 |  **0.266** |            1.939 |
| Steps · limit 18 → 80              |     0.624 |      2.207 |      0.403 |            1.761 |
| Shadows · 1 → 5 light-path samples | **0.449** |  **1.006** |      0.544 |        **0.568** |
| Lighting · group 6 → 1             |     0.704 |      2.365 |      0.561 |            1.756 |
| Filter · offset 0.73 → 0 texels    |     0.759 |      2.574 |      0.516 |            1.997 |
| Fine · multiple changes            |     0.229 |      0.717 |      0.123 |            0.572 |

One setting changes per trial. Steps also changes the number of six-step groups available to shade. Filter collapses the four taps to the central bilinear footprint and does not benchmark deleting three texture reads. Reference uses a 1280 px cap, 80 maximum steps, five shadow samples and individual lighting at occupied steps. It retains the same density, approximate scattering, foreground air and reconstruction. Transmission uses the independent unjittered direct beam and is still spatially filtered on display.

**The main trade-off.** For CL06, Shadows alone closed 71% of the mean difference, about as much as Fine. In CL04, Buffer closed 53% while Shadows closed just 4%. Neither fixes the isolated shapes in CL02. Raising every setting would be an expensive way to chase different problems.

## Motion and the mandatory crossing

The [motion tool](../tools/visual/clouds/motionReview.ts) pairs Standard and Reference at the same field, UTC and camera for each of 48 frames per clip. The viewer replays the pairs at 24 fps, with single-frame controls. Capture speed has no bearing on measured live performance.

- **CL02** freezes the weather and turns through 0.5° per frame. The [pan check](../tools/visual/clouds/panResidual.ts) projects each current pixel into the preceding view using the recorded vertical field of view and elevation. Across 47 transitions, every second pixel in x = 100–1179 and y = 500–609, the mean absolute change in display luma was **1.53 codes Standard and 0.84 Reference**. This indicates a stability opportunity around the banks. Resampling and JPEG compression also affect the values. Smoothing can reduce this metric while sacrificing detail.
- **CL03** holds the camera and advances weather by 2.5 simulated seconds per pair, equivalent to 60×. Follow the opening over the ridge and the different drift of the decks. This exercises deformation and relative motion separately from the camera pan.
- **CL06** shows the crossing at quarter speed. Frame 25 lands at 08:06:07.991 UTC on 14 December 2024, weather seed 126. The [full-flight worker](procedural-clouds.md#follow-the-moonlit-geminid) reported **+1.72 mag clear, +2.43 mag cloudy, −72.72 ms** for Standard and Shadows, with 29.08% direct transmission at the clear peak and 68.62% at the cloudy peak. A seek to +100 seconds and back restored the same Standard PNG. This checks the measurement and replay, without establishing a detection probability or validating the rendered brightness at each pixel.

## Where GPU time went

Apple M5 on AC power, Chromium 160.0.8195.19, WebGL 2 through ANGLE Metal, 1280 × 800 CSS pixels. No other study was running during the final timing sweep. Each entry is the **median isolated GPU milliseconds per draw**, using the first unedited Standard pass for each scene. Columns show 1× / 2× device pixel ratio. Samples used the same paused key instant at each resolution.

| Scene             | Celestial sky | Cloud layers | Blend + terrain | Combined draw |
| ----------------- | ------------: | -----------: | --------------: | ------------: |
| Golden hour       |   0.36 / 1.74 |  1.91 / 3.17 |     0.72 / 3.06 |   2.75 / 6.15 |
| Daylight          |   0.30 / 2.01 |  1.69 / 3.00 |     0.66 / 2.93 |   2.37 / 6.33 |
| Wind shear        |   0.31 / 1.57 |  2.00 / 3.12 |     0.66 / 3.21 |   2.89 / 5.62 |
| Last light        |   0.31 / 1.55 |  1.95 / 2.98 |     0.71 / 3.19 |   3.10 / 6.36 |
| Moonlit Geminids  |   0.36 / 1.38 |  1.30 / 1.95 |     1.19 / 3.00 |   2.70 / 4.88 |
| Northern curtains |   0.81 / 2.82 |  1.44 / 1.80 |     1.32 / 3.03 |   3.38 / 6.46 |
| Twin fireballs    |   0.71 / 1.50 |  1.52 / 1.46 |     1.97 / 3.72 |   4.12 / 5.13 |
| Overcast          |   0.50 / 1.22 |  1.45 / 1.42 |     1.15 / 2.42 |   2.32 / 3.47 |

The [timer](../tools/visual/clouds/passTimer.ts) interleaves combined, sky, volume and composite queries. Each isolated stage uses the existing warm inputs at a fixed instant. There are 24 queries per row of the viewer report, each covering three draws, normalized by three. The next scope waits asynchronously for the previous result. Earlier experiments submitting consecutive queries showed implausible overlap on this device and were discarded. An interruption, disjoint flag, invalid query, changed view or absent extension cannot yield a successful report.

The stages run in different submissions and can operate at different clock rates and cache states. **Do not add the columns.** The combined draw covers the cloudy render including the scene and terrain. It excludes atmosphere preparation, simulation, DOM and display. The recorded p95 values describe short batches, not single-frame stalls. Use [paired live playback](procedural-clouds.md#performance-and-limits) for release budgets. This study cannot qualify sustained playback or phones.

| Combined draw at 1× · ms      |    Daylight |  Last light | Moonlit Geminids |
| ----------------------------- | ----------: | ----------: | ---------------: |
| Standard before / after sweep | 2.37 / 1.94 | 3.10 / 2.34 |      2.70 / 2.36 |
| Buffer                        |        6.29 |        6.23 |             5.08 |
| Steps                         |        6.02 |        6.26 |             5.09 |
| Shadows                       |        3.27 |        3.17 |             2.97 |
| Lighting                      |        3.16 |        3.00 |             3.02 |
| Filter                        |        2.52 |        2.41 |             2.81 |
| Fine                          |        6.61 |        4.70 |             5.31 |
| Reference                     |       11.50 |       18.52 |            21.80 |

Standard variation is large enough to rule out ranking small timing differences. The resolution and step increases consistently cost substantially more than Standard. Recheck promising choices in live playback before adopting them.

**Edited skies.** In Daylight, place one low cloud in the center, then add seven alternating openings and clouds. The low-layer pass includes the upper sheet when enabled. At 1× its median for zero, one, eight and back to zero edits was 1.64, 1.69, 2.13 and 1.72 ms. At 2× it was 3.00, 2.74, 3.44 and 3.05 ms. Eight edits merit attention. One edit is inconclusive. This comparison changes visible mass and the shader path together and excludes the first compilation.

**Memory.** Standard retains 7.66 / 19.38 MiB in the texture estimate. At 2× the original celestial target alone accounts for 15.625 MiB. The cloud buffer stays at 512 × 320. The larger composite cost at 2× justifies investigating full-resolution blending separately from the volume.

## What to tackle next

The [C.5.2 morphology study](cloud-morphology.md) and [C.5.3 illumination study](cloud-lighting.md) cover the first two steps below. The original diagnostic evidence remains the control.

1. **C.5.2 · Morphology and evolution.** Prioritize tapered sides, clustered crowns and filamentary high clouds. Judge candidates in CL02, CL04, CL05, CL13 and CL15 with lighting held constant. Keep the original density revision available. A change to physical density needs corresponding CPU and GPU implementations and its own crossing evidence.
2. **C.5.3 · Illumination.** Test better light-path sample placement at modest cost before increasing all lighting frequencies. Start with Moonlit Geminids and Rolling banks. Retain the restrained night controls and warm high clouds. Compare per-ray foreground air with the existing layer-base estimate.
3. **C.5.4 · Rendering.** Investigate full-resolution composite cost at 2× and sampling along shallow rays. At 5° elevation the default low layer spans roughly 12.68 km, or 704 m per Standard step before jitter. Review thin gaps, eight-region costs and pan stability. Establish a frame-independent result before trying temporal reuse.
4. **C.5.5 · Qualification.** Compare finalists on the same light, camera, weather and clock paths. Aim for added live GPU averages at or below 2.2 / 2.7 ms at 1× / 2×, worst-scene median ≤ 3.5 ms, whole-frame p95 difference under 6 ms and ≤ 20 MiB at 2×. These are research objectives against the Phase C live protocol. A difference of p95 values does not measure the p95 of the cloud pass. Require stable pause, seek, region behavior, celestial contrast and direct measurements. Preserve one independently reviewed example in each lighting regime, including CL06.

## Reproduction

Start the viewer first. Run only the evidence you need and use a fresh directory each time. Pass `--url http://127.0.0.1:<port>/` for a different loopback address. Run GPU captures serially. Capture mode writes the wipe gallery, PNGs, camera settings, full weather state, timestamps, differences and hashes. Motion mode writes the offline replay, frame manifest and pan residuals. Check mode exercises the live controls and worker. Timing mode records medians, p95 and raw samples in `results.json`. Keep large evidence outside version control.

```sh
npm run study:clouds
# In another terminal
npm run review:cloud-lab -- --out release-evidence/c51/stills
npm run review:cloud-motion -- --out release-evidence/c51/motion
npm run review:cloud-lab -- --mode check --out release-evidence/c51/ui
npm run review:cloud-lab -- --mode timing --dpr 1 --out release-evidence/c51/gpu1
npm run review:cloud-lab -- --mode timing --dpr 2 --out release-evidence/c51/gpu2
npm test -- tools/visual/clouds/lab.test.ts tools/visual/clouds/weather.test.ts tools/visual/clouds/measurements.test.ts
```
