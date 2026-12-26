# C.5.2 · Comparing cloud shapes and evolution

**Implemented in the research viewer.** Four generators share a regional weather pattern. The same bank can have different crowns, gaps and optical depth. This is an experiment with invented weather. The physical density changes, so a different received peak can be correct. The original field remains available and a permanent generator has yet to be selected.

## Try it

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c52`. On a different port use the printed address with `?phase=c52`. Restart the server after editing files. The server serves a local build. Closing the tab discards the study. The production app and saved scenarios have no cloud settings.

1. Choose **Daylight**, press **M** to pause at the key instant and **S** to compare. The study opens with Specialized and offers Original on the other side. These are review defaults. Drag the divider or use its arrow keys. Swap sides to follow a bank across the cut.
2. Look above the center of the bank. Compare Original, Sculpted and Cellular. Select **Reference** for a denser render of each field and **Transmission** for the direct beam. At low elevations some grain and horizontal stepping persist in Standard.
3. In **Authored group**, choose Cellular in a single view. Use **Adjust → Shape → Compare settings**. Increase **Vertical development** or change **Erosion**. The lock marks the side holding its old structural values. Release settings to bring both sides back to the live values. The clock, wind, camera, weather, layer isolation and regions stay shared.
4. Choose **High ice**. Compare Original and Specialized, then try **Filament length**, **Filament curvature** and **Filament definition**. In **Wind shear study**, isolate each layer to see its direction of travel. Return to Both layers for later comparisons.
5. Open **Moonlit Geminids**, press **M**, then **Adjust → Readings → Measure meteor**. Both columns sample the same flight. Repeat in **Passing window** to see how an opening changes which part of the flight is brightest.

**B** shows the selected quality, **C** the high-sample reference, **T** direct transmission and **O** the clear sky. **Space** pauses, **R** replays up to 15 seconds, **H** hides controls and **0** restores the camera. Use **Adjust → Lab → Compare sampling** for the [C.5.1 diagnostics](cloud-diagnostics.md) on the left model. Return with **Compare models**. Time GPU passes on one paused view. The archived studies remain at the root, `?air`, `?phase=c` and `?phase=c5`.

## What each generator changes

| Generator   | Low clouds                                                                                                              | High clouds                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Original    | Phase C revision 1                                                                                                      | Phase C revision 1                                                          |
| Sculpted    | Continuous density with a quieter base, tapered sides, shear and erosion                                                | Stretched bundles with a variable bend and fine strands                     |
| Cellular    | Overlapping seeded crowns for cumulus and local formations. Shares the generated bank and stratus profile with Sculpted | Shares the Sculpted ice pattern                                             |
| Specialized | Shares Cellular cumulus. Adds directional rolls in stratocumulus and reduces stratus variation                          | Extends the ice model with local hooks, softer margins and a different veil |

Matching images are expected where two models use the same generator for the only visible family. Comparing a new shape with the old high-sample image cannot establish realism. Compare like sampling settings, then consult the [field photographs](cloud-references.md). Reference uses the same approximate lighting and a denser integral through the selected field.

### Shape and motion

The study adds a versioned [shape configuration](../src/simulation/clouds/morphology.ts) to the shared revision 1 weather at the rendering and measurement boundaries. A missing configuration means Original. The experiment leaves weather revision 2 available for a later decision. The [CPU field](../src/simulation/clouds/field.ts) and [GPU field](../src/renderer/clouds/field.glsl) sample the same ranked map and cellular volume. No additional texture atlas is required.

- **Formation.** The low layer exposes development, clustering, variation, billow scale and erosion. Four neighboring lattice corners supply bounded primary and secondary crowns. The warped regional distribution still controls where generated masses can form. The layer base and thickness set the vertical limits. Local additions combine by maximum density. Clearings cut the undeformed sightline last.
- **Time.** Wind translates the field. [Seeded age functions](../src/simulation/clouds/formation.ts) vary crown growth, subsidiary lobes, edge breakup and shear at different rates. They use the anchored layer evolution clock. Formation identity and the wind anchor are separate. Wind zero allows local development. Evolution zero retains drift. Both zero freeze the layer. Direct UTC evaluation permits rewind without accumulating a history.
- **High ice.** Length changes the spatial scale along the strands. Curvature and shear bend them, while definition changes contrast. A broad translucent veil has a quieter response. Both families remain a curved sheet. These procedural laws approximate appearance without simulating fluid dynamics or ice microphysics.
- **Edits.** Each new local formation gets a stable seed on placement. Moving, pinning, releasing and regenerating weather keep it. Original retains its historical local shape algorithm. A family change can reshape a region. A preset preserves accrued evolution and the current wind offset. When the layer height changes, a visible moved region is re-aimed through the new shell at its current center. The new wind applies around the edit instant, including when rewinding. Zero optical depth hides even authored clouds. A local formation remains possible at zero generated cover.

### Independent comparisons

[Comparison state](../tools/visual/clouds/morphology.ts) resolves the left and right weather from the same inputs. **Freeze** copies the chosen side’s structural settings for both layers. Swapping moves the lock with its model. Switching scenes replaces the sky and placed regions while retaining comparison settings. The separate sampling comparison changes rendering parameters for one physical field.

The [renderer](../src/renderer/clouds/index.ts) draws the celestial frame once. Each side gets its own cloud target and field for direct light, atmospheric blending and the panorama response. The scissor boundary uses drawing-buffer pixels. The panorama still uses a broad estimate without per-pixel depth.

[Readings](../tools/visual/clouds/Readings.vue) requests both fields with the same time and sightline or the same entire flight. Equal fields share a calculation. Results follow their field on swap. Display quality and divider changes keep a valid snapshot. Changing weather, effective structure, layer isolation or terrain invalidates affected comparisons and stops pending work. A failed column has a retry. A fully obscured flight reports below threshold. The worker measures direct light only. It does not estimate the chance of a sighting through clouds.

## Evidence and limitations

The review contains 136 stills at 1280 × 800, covering the [15 original scenes](cloud-diagnostics.md) and seven new cases. All 25 Original frames with matching scene and display mode in the C.5.1 archive reproduced the same PNG hashes on this Mac. The motion gallery contains 32 matched instants × four models × five scenes. Replay uses 16 fps JPEG sequences. Capture speed is unrelated to live playback.

| Study                     | What to examine                                                                |
| ------------------------- | ------------------------------------------------------------------------------ |
| CL16 · Developing cumulus | Wind stopped and evolution amplified. Follow the crowns in the 60× replay.     |
| CL17 · Overhead cells     | Check openings and shaded undersides close to the zenith.                      |
| CL18 · Distant banks      | Examine tapered silhouettes independently of shallow-ray sampling noise.       |
| CL19 · High ice           | Look for strands and tapered ends. Some directional repetition remains.        |
| CL20 · Wind shear study   | Follow both layers at 10×. Compare with isolated decks.                        |
| CL21 · Authored group     | Three equal radii, independent local seeds and zero generated cover.           |
| CL22 · Passing window     | The same Geminid seen through an explicit drifting opening with evolution off. |

CL02 adds a frozen-weather pan to the motion study. CL06 follows the original crossing at 1×. At two fixed CL02 positions, the vertical extent with density above 0.1 was about 780 / 640 m for Original, 360 / 270 m for Sculpted and 190 / 270 m for Cellular and Specialized. These are samples of the column at the old positions. They do not measure the full size of a displaced cloud. Smaller pointed fragments and some banding are still visible. CL21 gives a clearer comparison of individual silhouettes.

### Direct light

The [benchmark](../tools/visual/clouds/benchmarkMorphology.ts) keeps weather seed 126 and flight `GEM.1.v1.837294.stream.2v8wx0.1.10.0` throughout. The Chicago key instant is 2024-12-14 08:06:07.991 UTC. Each result is compared to a finer sweep of its own field. Reported changes refer to the peak of the received light relative to the clear peak (+1.716 mag).

| Generator   |  CL06 peak |     Shift | Transmission at clear peak |  CL22 peak |     Shift |
| ----------- | ---------: | --------: | -------------------------: | ---------: | --------: |
| Original    | +2.426 mag | −72.72 ms |                     29.08% | +2.135 mag | −81.06 ms |
| Sculpted    | +1.716 mag |   0.00 ms |                    100.00% | +2.106 mag | −78.47 ms |
| Cellular    | +1.723 mag |  −3.25 ms |                     99.26% | +2.106 mag | −78.47 ms |
| Specialized | +1.723 mag |  −3.25 ms |                     99.26% | +2.103 mag | −78.16 ms |

The original edge mostly clears the reshaped flight path. CL22 uses a separate 240 m radius clearing through overcast aimed at 256.15° azimuth and 37° altitude, moving east at 24 m/s. No seed was retuned. All eight sweeps agreed with the finer calculation within 0.12 ms and 0.00018 mag, inside the targets of 2 ms and 0.01 mag. The physical trajectory and emitted power stay fixed.

### Weather distribution

Across five families, seven targets and four seeds, the largest error in mean generated horizontal cover was 0.685 percentage points rounded up, below the 3 point tolerance. The horizontal mask is common to all models. The following independent checks use four seeds and three times (0, 5 and 30 minutes), 256 vertical columns and 256 equal-solid-angle rays per snapshot. Each row compares Original with Specialized. Clear rays transmit at least 95% and opaque rays transmit at most 5%. These samples exclude terrain and are independent of camera framing.

| Preset        | Mean vertical optical depth |   Clear rays | Partial rays |  Opaque rays |
| ------------- | --------------------------: | -----------: | -----------: | -----------: |
| Fair weather  |                 2.05 / 1.99 | 39.8 / 45.9% |  10.8 / 8.4% | 49.4 / 45.7% |
| Rolling banks |                 3.73 / 3.42 | 15.2 / 20.5% |   9.9 / 7.9% | 74.9 / 71.5% |
| Overcast      |               13.67 / 13.33 |       0 / 0% |       0 / 0% |   100 / 100% |
| High wisps    |                 0.24 / 0.21 | 50.5 / 51.3% | 42.1 / 42.9% |   7.4 / 5.8% |
| Thin veil     |                 0.30 / 0.30 |   1.0 / 0.8% | 90.4 / 90.7% |   8.7 / 8.6% |

Thinner margins expose more sky in several presets. Compare these changes with the visual benefit when choosing a model. A similar mean never guarantees similar obscuration along a particular ray.

### Rendering cost

Chromium 160.0.8195.19, ANGLE Metal on Apple M5. Each of seven Standard cases used the [isolated GPU protocol](cloud-diagnostics.md#where-gpu-time-went) with 12 samples of three draws per scope. Daylight used zero, one and eight edits. Last light, Moonlit Geminids, Northern curtains and Twin fireballs used their default fields. The control is the midpoint of Original runs before and after each case. Times below are arithmetic means of the seven case medians, in GPU ms per draw at 1280 × 800 / 2560 × 1600.

| Model       | Cloud layers | Change vs Original | Combined draw |
| ----------- | -----------: | -----------------: | ------------: |
| Original    |  1.99 / 2.62 |                  — |   2.83 / 5.60 |
| Sculpted    |  2.00 / 2.86 |       +0.4 / +9.2% |   3.02 / 5.77 |
| Cellular    |  2.29 / 3.12 |     +15.0 / +18.9% |   3.51 / 6.45 |
| Specialized |  2.32 / 3.15 |     +16.6 / +20.3% |   3.54 / 6.67 |

Specialized narrowly exceeded the 20% target at 2× on this aggregate. Individual measurements vary considerably. At 2×, Last light’s Cellular pass measured 4.54 ms against Original runs of 2.42 and 3.29 ms. Moonlit Geminids’ Specialized pass measured 3.13 ms against 1.56 and 2.68 ms. Models that share an identical field can time differently. Treat small differences as inconclusive. These are paused diagnostics, not sustained frame rates or physical phone qualification.

All models reused the same textures. The estimated single-view allocation remained 7.66 / 19.38 MiB with no added texture payload. This excludes shader programs and driver memory. Full-flight CPU calculations took roughly 16–33 ms per field in the local benchmark. The browser’s first paired request, including worker startup, UI and automation, took about 220 ms.

### Checks and next decision

All 1,568 procedural CPU/GPU probes stayed within 0.00410 density and 0.00210 direct fraction differences, both below 0.01. Six split comparisons matched solo images on each side. The browser check also covers snapshot invalidation, worker failure and retry, an obscured column, frozen controls, swap, sampling, isolation, direct seek and pause. Touch layouts were exercised at 390 × 844, 568 × 320 and 320 × 568. The desktop sky returned to its original frame after 600× playback and a direct seek.

Review **CL02, CL16 and CL21** for low-cloud growth and **CL04, CL05 and CL19** for high ice. Keep **CL06 and CL22** as visibility checks. [C.5.3 lighting](cloud-lighting.md) uses Specialized as the primary field and retains Sculpted for the continuous underside in CL03. Sampling artifacts and performance tuning remain C.5.4 work. No candidate has been selected for production.

## Reproduce

Start the study first. Use a fresh output directory for each capture and run timing in isolation. Pass `--url http://127.0.0.1:<port>/` to the browser tools for an alternate study port. The large galleries and raw readings stay outside Git.

```sh
npm run study:clouds
# In another terminal
npm test -- src/simulation/clouds tools/visual/clouds
npm run check:morphology -- --out release-evidence/c52/check
npm run bench:morphology -- --out release-evidence/c52/science.json
npm run review:morphology -- --mode capture --out release-evidence/c52/stills
npm run review:morphology -- --mode motion --out release-evidence/c52/motion
npm run review:morphology -- --mode timing --dpr 1 --out release-evidence/c52/gpu1
npm run review:morphology -- --mode timing --dpr 2 --out release-evidence/c52/gpu2
```

Use `--scenes CL02,CL06` for a smaller gallery. The browser checker also accepts `--probes` for numerical comparisons alone.
