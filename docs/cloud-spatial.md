# C.5.4.4a · Deterministic sampling and spatial reconstruction

The study compares complete independent frames. The cloud renderer does not accumulate previous draws, move samples with a frame counter or wait for a paused view to converge. Production observations, scenario files, the meteor worker and earlier viewer routes retain their existing behavior.

**Review decision.** Carry the 512 px Blue noise 75% Linear trial forward with Luminous glow as Detail. Retain the 384 px Adaptive option as Smooth and the matched 384 px Linear option to isolate the contribution of history. The [temporal study](cloud-temporal.md) compares these choices without replacing this viewer's original control.

## Try it

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c544a`. For a free port use `npm run study:clouds -- --port 0` and append `?phase=c544a` to the printed address. Restart after edits because the viewer serves a snapshot.

1. Select **CL24 · Side-lit towers** and press **M**. Drag the divider across the large cloud, then the distant banks. Both views share [Configuration B](cloud-optimization.md) lighting and air. The control uses Screen, full jitter, Linear and 512 px. The candidate uses Blue noise, 75% jitter, Adaptive, an angular footprint and 384 px. Each uses Combined with a 64-sample ceiling and a 350 m spacing target.
2. Switch **Combined** to **Placement**. Match the two jitter settings to isolate the pattern. Compare Midpoint with Screen on the smaller tower. In CL31 inspect horizontal stripes along the shallow bank. **Reconstruction** links placement and resolution. **Resolution** changes only the long-side cap. The left view supplies common fields, and returning to Combined restores the independent choices.
3. In **Adjust → Compare**, choose a camera path. Steps pause at the current time and use a fixed starting pose. Scrub the diagonal path to step 8 and back to its starting pose at 16. Try a vertical pan, zoom, rotation across north and a turn overhead. **Restore camera** returns to the parked view. **Clean comparison** resets display choices while preserving weather, local regions, framing and time.
4. In CL23 choose **Solar glow** and set the right side to **Luminous** or **Radiant**. Compare at 0, 8 and 28 seconds. CL27 provides lunar checks at 0, 8, 13 and 18 seconds. The glow control changes only the compact display glare near the Sun and retains the independent disk beam, broad atmospheric response and sunset fade.
5. Use CL33 for a placed cloud in an otherwise empty layer and CL34 for a narrow moving clearing. In CL06 and CL22 select **Adjust → Readings → Measure meteor** and inspect the three peaks with **[** and **]** for fine steps. Review the streak separately from the diffuse cloud map.

**B** shows the selected pair, **C** switches both sides to dense Configuration B, **T** isolates the shared direct beam and **O** bypasses clouds. **S** toggles the split, **R** replays and **H** hides controls. **Lab** reports actual cloud dimensions and texture use. Close the split and pause before measuring GPU time.

## How to read the comparisons

**Placement.** [Screen](../src/renderer/clouds/traverse.glsl) keeps the existing deterministic pixel hash. Jitter scales displacement from the midpoint within each interval. Zero gives Midpoint. [Blue noise](../src/renderer/clouds/spatial.ts) ranks a periodic 64 × 64 tile by successively removing clustered points and filling voids. The independent fixed seed never advances a simulation stream. Both sides share one 4 KiB R8 texture while needed. Directional interpolates a lattice in 3D unit-direction space and folds the phase continuously. It remains anchored to the direction as the camera turns and avoids a longitude seam. It does not follow either layer's wind.

**Footprint.** Standard retains 18 nominal low intervals, the existing lighting groups and a separate high sheet. Only the cloud grid changes. The long-side caps give 512 × 320, 448 × 280, 384 × 240 or 320 × 200 at a 1280 × 800 viewport. Fixed texel retains the 0.73 texel radius. Angular scales that radius by actual long side divided by 512, holding the inner tap spacing approximately fixed on screen for a given field of view. The bilinear footprint and available detail still depend on resolution.

**Reconstruction.** The [spatial filters](../src/renderer/clouds/spatial.glsl) weight the opacity-scaled cloud light and remaining transmission together. Linear is the four-tap control. Adaptive mixes a broader cross into the inner footprint in areas of irregular variation and restrains that blend on a coherent slope. Edge-aware favors neighbors whose transmission and light resemble the local center. Refine uses an extra 32-step transmission trace only at detected transitions to guide those weights. It cannot recover material that all neighboring rays missed. Strength zero returns Linear. Increasing sensitivity responds to smaller differences. The byte fallback decodes light before interpolation.

**Direct sources.** The full-size [composite](../src/renderer/clouds/composite.frag.glsl) keeps separate sky and cloud targets, the existing independent 64-step retrace for identified bright sources and the foreground terrain. The displayed transmission map and the independent scientific calculations serve different purposes. The [solar comparison](../src/renderer/clouds/highlights.glsl) changes the peak and falloff of the compact term from 0.90 / 38 to 0.96 / 30 or 0.99 / 21. Source remains the default. Changes in these controls never change calculated meteor transmission.

**Diagnostics.** Raw shows the nearest cloud texel before reconstruction. Rendered transmission is the reconstructed fraction through both layers. The error map compares it with 256 low samples and the high sheet and reaches white at 25 percentage points. This is an expensive inspection view. Transmission edges show the range across the inner taps. Sample position shows the first nominal offset, with gray at the center. Refinement weight isolates extra guidance. Highlight saturation marks one or two clipped channels in amber and all three in red.

## Reading the evidence

All spatial captures use the same camera, generator, lighting, atmosphere, seed, time and sky sources per comparison. CL03 uses Sculpted. Other comparisons use Specialized. Dense B uses the same Optimized light, Contrast air and Source response, a 1280 px cap, 80 fixed low steps and individually shaded occupied samples. Its higher lighting frequency also affects the result. It supplies a visual reference, not ground truth.

The [motion comparison](../tools/visual/clouds/panResidual.ts) aligns every overlapping display pixel using the camera's azimuth, altitude and field of view. The classic pan uses 0.5° steps. Additional pans cover ¼, ½ and 1 control texel near the center at different zoom levels. CL24 measures the 800 × 470 tower area at (240, 80) separately from the 1088 × 94 horizon at (96, 554). Neighboring-row change measures the mean absolute jump in the signed row-average brightness error against Dense B. Check banding and sharpness alongside motion. A smooth, blurry result can have a low pan error. Moving weather and meteor clips are qualitative.

The [transmission study](../tools/visual/clouds/measureSpatial.ts) compares reconstructed display values at shared stratified sky pixels against CPU point samples. It checks convergence at 640 and 1,280 low midpoints with one high sample. A filtered pixel can legitimately differ from a point at an edge. No detection probability follows from the number of differences. The [timing study](../tools/visual/clouds/timeSpatial.ts) compares matched live windows with Clear, independently times frozen passes and measures cadence separately from GPU queries.

## Findings for review

On the review Mac the study produced 207 stills and 692 lossless motion images in 17 synchronized clips. The offline report verified those 899 image hashes and 368 playback windows, including the separate 2× resolution repeat. The 24 corresponding Configuration B images in the previous study agreed to within one display code per channel. Direct seeks reproduced the paused images and the diagonal track matched on the way back, frame for frame.

### Stability and sharpness

The following values are aligned brightness changes in display codes. The two CL24 rows use the same camera motion. The tower crop catches banding above the horizon. The extra sampling positions and updated lighting differ from the C.5.4.3 benchmark, so compare within this run.

| Classic pan                    | Configuration B | Candidate |
| ------------------------------ | --------------: | --------: |
| CL02 · Daylight                |           1.258 |     1.224 |
| CL18 · Distant banks           |           1.453 |     1.331 |
| CL24 · Horizon                 |           1.557 |     1.476 |
| CL24 · Towers                  |           1.666 |     1.122 |
| CL31 · Grazing horizon         |           1.914 |     1.590 |
| CL32 · Fragmented fair weather |           2.449 |     2.153 |

On the CL24 towers the candidate also reduced aligned change during the quarter-texel sweep from 0.666 to 0.525, the diagonal reversal from 1.592 to 1.124 and zoom from 2.127 to 1.081. The directional pattern looked particularly steady in CL31 but increased row error from 0.115 to 0.164 and brightness error from 2.67 to 3.08. It retains horizontal structures. There was insufficient evidence to pursue a wind-relative derivative of this pattern.

Across 26 primary still crops including the source bookmarks, the candidate reduced edge error in all 26 and row variation in 23. Edge strength also fell in all 26. In CL31 it fell from 1.030 to 0.816 against 1.108 for Dense B. Inspect softness alongside stability. Candidate brightness error improved in 16 crops. In CL24 the tower crop improved from 3.77 to 3.64 but the horizon worsened from 1.89 to 1.96. The 512 px Blue noise trial at full jitter reached 3.61 on the towers. Keep the single-axis alternatives available.

**Transmission.** Across 7,200 shared display rays in nine crops the mean absolute differences were 0.734 percentage points for the control, 0.748 for the candidate, 0.727 for the candidate with Linear and 0.666 for Blue noise at 75% on the 512 px control grid. These differences are small compared with half a display code (0.196 percentage points). CL31 had the largest CPU convergence disagreement on a ray, about 2 percentage points. None of the 14 treatments crossed the extreme false-clear or false-blocked thresholds in these samples. This does not establish accuracy for arbitrary narrow gaps.

**Sun.** In CL23 with the Sun unobstructed, mean brightness within 3° excluding the disk rose from 245.81 with Source to 246.93 with Luminous and 248.53 with Radiant. All three had 14 white pixels outside the disk. The number of nearly white pixels increased from 1,350 to 1,857 and 2,812 respectively. At the moving edge all three had eight white pixels outside the disk, and none when covered. Luminous is the more restrained option for joint review. The existing Source treatment remains the control.

### Rendering cost

Apple M5, Chromium on ANGLE Metal. The main comparison averages eight scene medians per pixel ratio. Values are GPU milliseconds at 1× / 2× on a 1280 × 800 CSS viewport. Paused passes are separate measurements and should not be added. The live column measures whole-frame cost above a matched clear sky.

| View            | Paused volume | Paused composite | Live above Clear | Peak solo textures at 2× |
| --------------- | ------------: | ---------------: | ---------------: | -----------------------: |
| Configuration B |   3.79 / 4.77 |      0.73 / 2.49 |      7.99 / 9.02 |               19.458 MiB |
| Candidate       |   4.55 / 4.44 |      1.11 / 3.43 |      7.53 / 9.16 |               18.915 MiB |

**The 15% live savings target was missed.** The candidate traced 43.75% fewer cloud rays. The broader filter added full-resolution work, particularly at 2×. In four matched rounds per repeated scene (CL24, CL31, CL33), no candidate speed change cleared the variability check. An additional four-round comparison kept Linear and Screen while changing only the width from 512 to 384 at 2×. Only CL31 consistently benefited beyond the variability margin, with a median saving of 1.12 ms. The texture estimates exclude driver overhead, compiled programs and shared sky tables.

Both main configurations held approximately 60 frame submissions per second over these short windows. The largest measured peak offset was below 6.15 ms. CL06 and CL22 retained cloudy peak shifts of −3.25 ms and −78.15625 ms. Chromium and Playwright WebKit checked floating point and forced byte paths, split versus solo, camera controls, direct seeks, touch layouts, filter fixtures and peak navigation. These desktop tests do not qualify physical phones or sustained playback.

## Reproduction

Start the viewer, then run these commands serially with a fresh evidence root. The browser commands accept `--url http://127.0.0.1:<port>/` for an alternate port.

```sh
npm run check:spatial -- --out release-evidence/c544a/check
npm run check:spatial -- --engine webkit --out release-evidence/c544a/webkit
npm run bench:spatial -- --dpr 1 --out release-evidence/c544a/gpu1
npm run bench:spatial -- --dpr 2 --out release-evidence/c544a/gpu2
npm run bench:spatial -- --dpr 2 --scenes CL03,CL24,CL31,CL33 --profiles width384 --repeats 4 --out release-evidence/c544a/width-repeat
npm run review:spatial -- --out release-evidence/c544a/stills
npm run review:spatial -- --mode motion --frames 12 --out release-evidence/c544a/motion
npm run measure:spatial -- --out release-evidence/c544a/science
npm run report:spatial -- --out release-evidence/c544a
```

Open `index.html` in the evidence root for the galleries, timings, profiles, diagnostics and transmission report. Keep the entire folder together. Only the live viewer runs the simulation.
