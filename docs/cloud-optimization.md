# C.5.4.3 · Illumination and atmospheric optimization

This local study compares how light reaches a cloud, how air between the cloud and the observer changes its appearance, and how the display handles very bright sources. The viewer can isolate each decision while holding weather, astronomical time, sky sources and camera fixed. Nothing enters the production renderer, library, files or observer model.

**Review decision.** The Candidate in this viewer became Configuration B, the control for [C.5.4.4a](cloud-spatial.md). Keep Optimized lighting, Contrast on Shared Phase B transport, Source highlights, Screen placement, Combined at 64 samples maximum with a 350 m target and Linear reconstruction. Revisit a slightly brighter solar glow independently. Refined remains a visual reference in this study. Production selection is still open.

## Start with the moving Sun

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c543`. With `-- --port 0`, append `?phase=c543` to the printed address. Restart after source changes. The server builds a snapshot.

1. Select **CL23 · Backlit cumulus**, press **M** and drag the divider across the Sun. The split opens with **Control** on the left and **Candidate** on the right. **Adjust → Compare** offers **0 s**, **8 s** and **28 s**. Watch the disk, rim, shaded core and distant bank separately. In **CL27 · Lunar passage**, check **0 s**, **8 s**, **13 s** and **18 s**.
2. Select **Highlights** above the sky to compare Existing with Source, then try Shoulder. Inspect **Captured sky**, **Disk and glow** and **Highlight saturation**. Switch back to **Final** before comparing colors. The sky capture includes the bright sources before clouds. The saturation map shows the output after cloud composition.
3. Use **Clean comparison** to return to the starting pair. Choose **Atmosphere** in CL11 or CL26. Compare Phase B with Shared, Incremental, Contrast and Distance. In CL26 switch between both layers and high ice alone while looking through the center. The air in front of the upper sheet should be stable through the clearing.
4. Choose **Illumination** in CL24 or CL30. Compare Analytical with Optimized, Adaptive, Hybrid and Refined. Use **Adjust → Light** to vary the shared scattering, fill, softness and penetration. In CL03 try **Shape → Sculpted** for a continuous base.
5. Select **Sampling** and set the right side to **Combined · Midpoint**. Pan slowly along CL18, CL24 and CL31 at a frozen instant. Watch the fine gaps in CL32 while playing. Try Geometry and Adaptive at the same placement to isolate the cost of skipping.
6. In CL06 and CL22, use **Adjust → Readings → Measure meteor**. Jump to each peak and step by 1, 10 or 100 ms. The independent worker uses the actual weather and direct paths. A display change cannot change those readings.

**Combined** allows every field to vary. In the four other modes the left side supplies all common fields. Swap exchanges only the displayed differences. Returning to Combined recovers the independent settings. **Clean comparison** resets display, tuning, sampling limits, precision, quality and the split without clearing the weather, local edits, camera or clock. **S** toggles the split, **R** replays, **H** hides controls, **B** returns to the selected quality, **C** shows a common dense Analytical reference, **T** isolates the direct beam and **O** bypasses clouds. Earlier studies remain available at `?phase=c542`, `?phase=c541` and `?phase=c53`.

## What each comparison changes

Both opening views use [Combined sampling](cloud-sampling.md), a 64-sample ceiling, a 350 m target, Screen placement and Linear reconstruction. At Standard the low layer has up to three occupied lighting groups, each shaded at the centroid of its contribution. High ice remains a separate sheet. The two views share the same camera and weather. The opening pair uses Specialized. Automated CL03 comparisons use Sculpted on both sides.

| Axis                  | Control    | Candidate |
| --------------------- | ---------- | --------- |
| Illumination          | Analytical | Optimized |
| Foreground atmosphere | Phase B    | Contrast  |
| Highlights            | Existing   | Source    |

The [renderer](../src/renderer/clouds/index.ts) specializes the low and high lighting passes by light and air choice. First use of a new combination can compile shaders. The scene and terrain still use one clock. No exposure, lighting or shadow state depends on frame history.

### Illumination

The [lighting shader](../src/renderer/clouds/advanced.glsl) retains the original Analytical and Hybrid methods. Optimized computes the directional lobes on the first use of each light in the ray and bypasses spatial lookups. Its target is the Analytical image. Adaptive blends toward a contact estimate in dense or distant regions, retains full shadow detail near the forward lobe and fades the two local exposure probes with distance. Refined uses two nearby probes and contact shading inside the shared shadow grid, tapering to the full local trace outside it. The original Hybrid traces the full path as well as consulting the grid. Both grid methods use the same 432 KiB field and fall back to local shading if it is unavailable.

### Air

The control uses the [existing finite paths](cloud-lighting.md#air-on-a-finite-path). [Shared](../src/renderer/clouds/transfer.glsl) integrates both light sources with the same geometry, densities and RGB transmission. It retains distinct incident light and scattering per source. A moonlit ray can obtain both extinction and lunar scattering in one pass. The [directional sky terms](../src/renderer/clouds/optimized.glsl) are prepared once when a ray first meets cloud material.

Incremental continues from one occupied group to the next. It keeps the first seven quadratic steps at Standard, then allocates at least two steps to each remaining segment in proportion to the square root of its share of the total distance. A nearer centroid restarts the integral. The quadrature points differ, so this is an approximation. The independent [air probe](../tools/visual/clouds/airProbe.ts) compares RGB transmission and single scattering with the CPU transport at two extinctions. A separate test compares both sources including indirect fill with two independent GPU paths, then reverses distance and checks that a shorter lunar path discards the longer prefix.

Contrast keeps Shared transmission. It matches the clear sky's vertical component for empirical gradients and reduces only the portion of the foreground veil above the local RGB loss fraction. The reduction depends on source weight and shading at the cloud. This is a bounded visual estimate of the effect of blocked illumination. It does not trace cloud shadows through every foreground air sample. Distance remains the earlier visual reference. The Phase B optical tables, twilight response, lunar phase and scientific direct extinction are unchanged.

### Bright sources

The original sky texture stores eight bits per channel, even with floating point clouds. [Shoulder](../src/renderer/clouds/highlights.glsl) compresses the brightest channels near the Sun. It cannot restore variation that has already been clipped. Source separately evaluates the local clear sky, disk and glare using the astronomical directions, angular sizes and lunar surface. It applies the independent sharp beam to the disk and uses the existing central solar transmission for the compact glow. A smooth handoff returns to the original response near sunset. Source can change the presentation of clear gaps near the Sun while weather is active. The Clear bypass always uses the original sky.

The reconstruction is a display estimate. It cannot recover arbitrary detail lost from a saturated capture. Neither a full-screen floating point sky nor an additional aerial perspective volume is allocated. The existing sky alone costs 15.625 MiB at 2560 × 1600. Doubling its format would exceed the 20 MiB solo objective before counting any cloud data.

### Reading the maps

Direct and Indirect show the lighting contributions before foreground attenuation. Incident shows available sunlight and phase-weighted moonlight. Optical depth reaches white at eight toward the most blocked active source. Foreground transmission shows the cloud-opacity-weighted air path, black where there is no cloud. Foreground scattering shows the added veil. Pre-compression brightness maps the cloud and foreground estimate logarithmically to white at 15. Highlight saturation marks all three channels at the 8-bit limit in red and partial clipping in amber. Lighting and Atmospheric evaluations reach white at four groups and 56 integration steps respectively. These maps are filtered for display. They are independent of the quantitative direct readings.

### Sampling

Combined uses both geometric bounds and the occupancy hierarchy. Geometry disables only the hierarchy. Adaptive keeps the original refinement without skipping. Fixed retains the older step count. The hierarchy can be bound for one side without affecting the other. Screen and Midpoint each have deterministic positions. The reference changes both sampling density and lighting frequency, so its edge error is a visual comparison only.

## Local findings

The study captured 190 stills and 472 lossless motion frames across 12 synchronized clips. Camera pans use half-degree steps over frozen weather. CL02 has 48 positions. The four other pans each have 16. Source crossings include their measured or designated bookmarks in addition to the regular sequence. Clip playback speed is independent of GPU performance.

### Optical checks

Chromium 160 and Playwright WebKit 27.2 on the review Mac each completed 44 finite paths. The largest absolute differences across all three bands follow. The added light comparison uses single scattering with unit incident irradiance. The dual-source and nearer-point check includes indirect fill and compares against independently traversed GPU paths.

| Steps | Shared transmission | Incremental transmission | Shared added light | Incremental added light | Dual-source difference |
| ----: | ------------------: | -----------------------: | -----------------: | ----------------------: | ---------------------: |
|     7 |            0.007903 |                 0.002509 |           0.000921 |                0.000641 |            1.20 × 10⁻⁷ |
|    18 |            0.001186 |                 0.000360 |           0.000549 |                0.000555 |            2.99 × 10⁻⁸ |

The incremental probe stops at 38%, 71% and 100% of each distance. It exercises composition across three segments, with more total steps than a single independent path. Actual groups depend on cloud density. These errors cannot establish that one strategy is universally more accurate or cheaper.

Across the 19 matching key frames, 16 controls exactly reproduced the C.5.4.2 Combined captures. The remaining three had at most a one-code difference per channel. Optimized alone and Shared alone also agreed with the control to within one code in the captured comparisons. Both engines preserved the two cloudy peak shifts of −3.25 ms in CL06 and −78.15625 ms in CL22, including after changing the display and stepping away and back. Both passed independent solo versus split checks, rewind, the forced 8-bit path at 1.25× and touch layouts. These checks do not qualify physical phones.

### Sun and atmosphere

CL23 makes it possible to see how much information the compositor receives. At the edge, 47,506 pixels in the captured background were already white. The following counts exclude the geometric solar disk and use the top 640 rows of the 1280 × 800 frame. White requires 255 on all three channels. Near white requires at least 250.

| CL23          | Control white | Candidate white | Control near white | Candidate near white |
| ------------- | ------------: | --------------: | -----------------: | -------------------: |
| Open, 0 s     |        28,091 |              14 |             49,086 |                1,350 |
| Edge, 8 s     |        22,766 |               8 |             44,059 |                    9 |
| Covered, 28 s |         8,883 |               0 |             31,106 |                    0 |

Shoulder alone eliminated all white pixels outside the disk at the key moment too. The distinction is in the gradient. At 0 s, the average brightness within 3° of the Sun excluding its disk was 252.0 display codes with Control, 235.3 with Shoulder and 245.8 with Candidate. The candidate's solar disk still reached white at 8 s. Inspect its transition as the edge passes, especially at close zoom. These are display comparisons, not a measurement of the Sun's radiance.

The candidate recovered part of Distance's contrast without adopting its extinction model. The CL11 overcast mean was 119.6 / 109.0 / 96.5 display codes for Control / Candidate / Distance. CL22 was 37.9 / 28.0 / 23.9. CL04 retained the darker twilight silhouette. CL29 darkened slightly, by 0.83 codes on average. Compare the cloud interior and the open sky separately on a dark display. Refined softened the broad shadow transitions in CL30. Adaptive sometimes lost too much side lighting in CL24.

### Midpoint review

| Scene | Screen pan change | Midpoint pan change | Screen edge error | Midpoint edge error |
| ----- | ----------------: | ------------------: | ----------------: | ------------------: |
| CL02  |             1.245 |               1.176 |             0.452 |               0.442 |
| CL18  |             1.439 |               1.192 |             0.679 |               0.657 |
| CL24  |             1.541 |               1.464 |             0.818 |               0.814 |
| CL31  |             1.905 |               0.950 |             1.056 |               1.074 |
| CL32  |             2.421 |               1.580 |             1.045 |               0.975 |

Midpoint reduced aligned brightness change on all 107 measured transitions. The stills reveal horizontal bands on the CL24 towers and CL31 banks. In CL24 the pan crop tracks the distant horizon and misses the most conspicuous bands higher in the frame. Retain Screen pending joint review. The wind and zoom clips are qualitative checks.

### Rendering cost

Apple M5, Chromium through ANGLE Metal, 1280 × 800 CSS pixels. Each entry averages the 14 scene medians for Standard quality. The first two columns are isolated paused draws. The last column compares live whole-frame GPU medians against a matched clear run at the same UTC. The three columns are measured separately and cannot be added. Each cell gives milliseconds at 1× / 2× pixel ratio.

| View      | Warm volume |   Composite | Live cost above Clear |
| --------- | ----------: | ----------: | --------------------: |
| Control   | 3.83 / 4.95 | 0.58 / 2.29 |           8.48 / 8.76 |
| Candidate | 5.91 / 4.82 | 0.89 / 2.27 |           8.62 / 8.74 |

The candidate did not meet either the 20–30% volume or 15–25% live reduction targets. Isolated timings were especially variable. CL03, CL18, CL23, CL24 and CL33 included three rounds with alternating order. Only CL23 at 1× and CL33 at 2× favored Candidate outside the repeated comparison's variability screen. Neither result repeated at both resolutions. The geometry-only tests also failed to show a repeatable advantage. In CL33 the Adaptive sampler without skipping cost an extra 2.45 / 1.80 ms relative to Control. Keep geometric rejection for sparse skies. The hierarchy and all lighting choices remain open. These measurements offer little justification for adding a new persistent air lookup before investigating the full-resolution blend and traversal together.

At 2×, maximum solo texture estimates were 19.458 MiB for both Control and Candidate and 19.880 MiB with the shadow grid. Driver memory, compiled programs and shared optical tables are excluded. The study checked 258 GPU windows and 144 separate cadence windows. Candidate submitted 59.90–60.12 draws/s in short runs, with a worst p95 interval of 17.8 ms. The largest offset to the nearest draw at a meteor peak was 6.75 ms or less, with gaps at most 17.5 ms. These results do not qualify sustained observation.

## Reproduce the evidence

With the study running, use fresh directories. The browser commands also accept `--url http://127.0.0.1:<port>/`. Run GPU work serially. Use a new root for each attempt.

```sh
npm run check:optimization -- --out release-evidence/c543/check
npm run check:optimization -- --engine webkit --out release-evidence/c543/webkit
npm run bench:optimization -- --dpr 1 --out release-evidence/c543/gpu1
npm run bench:optimization -- --dpr 2 --out release-evidence/c543/gpu2
npm run review:optimization -- --out release-evidence/c543/stills
npm run review:optimization -- --mode motion --frames 16 --out release-evidence/c543/motion
npm run report:optimization -- --out release-evidence/c543
```

Open the resulting `index.html` for the paired comparisons, clips, diagnostic captures and timing reports. The report checks the PNG hashes and recomputes playback summaries. For focused runs, select `--scenes CL23,CL27`, or time a selection such as `--scenes CL03,CL22 --profiles optimizedShared,incremental --repeats 3`. Use the same scenes for paired comparisons. The live controls and offline galleries have different purposes. Offline frame playback cannot measure GPU performance.
