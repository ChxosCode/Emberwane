# C.5.4.5 · Integrated cloud renderer and quality profiles

**Review decision.** [C.5.5](cloud-qualification.md) advances Balanced 448 as the provisional default and Linear 384 as the performance challenger. Keep Detail 512 as a visual reference and Smooth 384 in reserve. This archived viewer still opens in Detail with Smooth as its initial comparison.

## Try the study

Run `npm run study:clouds` and open [the profile viewer](http://127.0.0.1:5196/?phase=c545). If the port is busy, use `npm run study:clouds -- --port 0` and append `?phase=c545` to the printed URL. Restart after source edits because the server builds a snapshot. The ordinary development app and saved scenarios remain unchanged.

1. **Observe.** Pick a profile at the top of the sky. Try CL02 in daylight, CL04 at last light and CL06 under the Moon. Drag to turn, zoom, or press **H** to hide the controls. **M** pauses at the scene's key time and **R** replays up to 15 seconds.
2. **Compare.** Press **S** to split the sky. Drag the divider or use its arrow keys. In **Adjust → Compare**, pin a profile and change the other. Pins follow swaps. Both sides use the same clock, weather, local edits, light and camera. Close the split to keep the left side on screen.
3. **Try a blind pair.** Choose two different profiles and start a blind comparison. A and B are shuffled separately from the weather seed. Letters stay with the profiles when you swap, replay or close the split. In solo view the swap button shows the other letter. The pin and identifying diagnostics stay hidden. A scene change starts a fresh trial without scoring an unfinished one.
4. **Review a preference.** Choose A, B or No preference, or reveal without voting. The session summary shows the pair, scene and result, with totals by chosen profile. Skips are separate from ties. Reloading clears all results. Preferences never affect a subsequent draw or save.
5. **Inspect motion.** In CL24, try the camera paths under Compare. Examine the tower crest and distant banks separately. The scripted path pauses the clock. Restore the camera before trying another movement. Check CL31 for stripes, CL32 for broken edges and CL34 for a narrow moving gap.
6. **Measure a crossing.** Open **Adjust → Readings → Measure meteor** in CL06 or CL22. Visit the emission, clear and cloudy peaks. Step with **[** and **]**. Change the profile or swap sides and check that the same result remains available. A weather change invalidates that measurement.

**B** returns to the selected profiles. **C** shows the dense Luminous reference. **T** isolates the shared direct beam. **O** shows the clear sky and releases cloud textures. The diagnostic selector also offers raw light, filtered transmission, the low cloud sample count and a mask of pixels receiving a separate direct trace. White in the count map means 64 evaluations. Each display pixel reads the nearest cloud ray for this map. An empty field has zero samples and full transmission.

**Adjust → Lab** reports buffer dimensions, precision, texture estimates and successive sets of 30 submission intervals during playback. Pause a single cloudy view for GPU pass timings. Browsers without the timer extension retain the visual tools and report timing as unavailable.

## One sky, four ways to draw it

The [renderer profiles](../src/renderer/clouds/profiles.ts) select only drawing parameters. The [viewer](../tools/visual/clouds/phaseC.ts) supplies the same physical field to both sides. Scene selection starts CL03 with Sculpted and the other scenes with Specialized, matching the capture runner. Profile changes preserve edits. A manually placed cloud can still exist with zero generated coverage. A clearing on that layer still takes priority.

| Profile      | Cloud buffer at 1280 × 800 | Filter                        | Purpose                                    |
| ------------ | -------------------------- | ----------------------------- | ------------------------------------------ |
| Detail 512   | 512 × 320                  | Linear, fixed texel spacing   | Independent visual reference               |
| Smooth 384   | 384 × 240                  | Adaptive 70%, angular spacing | Suppress irregular texture                 |
| Linear 384   | 384 × 240                  | Linear, angular spacing       | Isolate filter cost at 384 px              |
| Balanced 448 | 448 × 280                  | Adaptive 40%, angular spacing | Preserve more shape while reducing shimmer |

Both Adaptive profiles use 50% sensitivity. Each profile uses 75% blue noise, Combined traversal with a 350 m spacing target, up to 64 low cloud samples, 18 nominal intervals in groups of six and a separate high sheet. Optimized Analytical lighting, Contrast with shared Phase B transport and Luminous highlights are common. The buffer cap applies to the longest dimension. The celestial image remains at the drawing resolution. The dense reference changes both sampling and lighting frequency. It is a visual reference.

The [volume pass](../src/renderer/clouds/traverse.glsl) fixes the shared workload at compile time for ordinary profile draws, retains conservative empty space tests and skips generated bank calculations outside the vertical envelope. Local additions remain independent. The [solo composite](../src/renderer/clouds/composite.frag.glsl) selects one image, omits map and split logic, and avoids night neighbor reads when even a zero background could not trigger a separate trace. Split draws use the general composite and guarded texture margins. Identified sharp sources keep their independent 64-step beam. The 8-bit path decodes light before interpolation. The measurement worker never samples a display texture.

No temporal history or shadow atlas is required. The [temporal study](cloud-temporal.md) remains available. More extensive temporal upscaling in C.5.4.4c and automatic quality changes remain deferred.

## Local findings

The comparison includes 115 stills from 17 scenes and 888 lossless frames in 17 synchronized clips. The original three profiles and dense reference were captured separately from C.5.4.4b at `631920f`. Of 92 original versus unspecialized pairs, 46 matched exactly. All 92 differed by at most one 8-bit value per channel. A separate pixel comparison of all 115 integrated images against the four-profile baseline had the same maximum difference. These are local comparisons at matching poses and precision.

### Visual review

Look at the full sky before the measured crops. Detail retains more texture in CL03's connected bases and CL04's twilight streaks. Some of that definition becomes a grid on the smaller CL24 tower. Smooth reduces that texture and softens distant banks. Balanced is worth a blind trial against both. The moonless CL29 differences are subtle. The opening remains visible in CL34. All four profiles kept the same CL23 count of fully white pixels outside the disk at the open and edge bookmarks, 14 and 7 respectively.

| Frozen camera track   | Detail | Smooth | Linear | Balanced |
| --------------------- | -----: | -----: | -----: | -------: |
| CL02 daylight         |  1.229 |  1.224 |  1.311 |    1.186 |
| CL18 distant banks    |  1.301 |  1.331 |  1.463 |    1.268 |
| CL24 horizon          |  1.503 |  1.476 |  1.642 |    1.457 |
| CL24 towers           |  1.176 |  1.122 |  1.343 |    1.054 |
| CL24 towers, reversal |  1.208 |  1.124 |  1.344 |    1.066 |
| CL24 towers, zoom     |  1.206 |  1.081 |  1.373 |    0.996 |
| CL31 grazing horizon  |  1.606 |  1.590 |  1.859 |    1.518 |
| CL32 broken sky       |  2.117 |  2.153 |  2.492 |    2.034 |

The [alignment measurement](../tools/visual/clouds/panResidual.ts) reports mean absolute brightness change in display codes after camera compensation. Horizontal pans move 0.5° per frame. These are raw changes, distinct from the dense-subtracted error in C.5.4.4b. Balanced had the lowest change on these tracks. Its CL31 edge strength was 0.840 versus 0.816 for Smooth, 1.007 for Detail and 1.108 for Dense. Smoothing and the particular camera step can both affect the result. The diagonal path reproduced identical images on the return.

### Runtime

Apple M5, Chromium 160 through ANGLE Metal, 1280 × 800 CSS pixels. The [benchmark](../tools/visual/clouds/timeProfiles.ts) measured four balanced stationary rounds per scene and density, each with Clear and all four profiles. CL24 and CL31 also had one exploratory live pan per density. The two sweeps covered 290 windows, including separate untimed pacing windows. GPU columns are added milliseconds per draw over the matched clear median. Read comparisons within a pixel density, since clear cost, load and device clocks vary between runs.

| Profile      | By light 1× / 2× | Five scenes 1× / 2× | Peak solo textures at 2× |
| ------------ | ---------------: | ------------------: | -----------------------: |
| Detail 512   |     10.14 / 8.68 |        10.11 / 8.31 |                19.46 MiB |
| Smooth 384   |      8.75 / 7.86 |         8.65 / 7.58 |                18.92 MiB |
| Linear 384   |      8.70 / 6.98 |         8.56 / 6.89 |                18.92 MiB |
| Balanced 448 |      9.88 / 8.12 |         9.88 / 7.68 |                19.17 MiB |

By light gives equal weight to CL24 daylight, CL04 twilight and the average of CL06 and CL22 at night. The five-scene column gives each scene equal weight and adds CL31. Linear had the lowest mean. Only two of the 30 paired stationary comparisons against Detail cleared the [variability check](cloud-reconstruction.md#timing-protocol), Linear in CL06 at 1× and Balanced in CL31 at 2×. Neither repeated at both densities. No separate Performance option earned the requested repeatable 20% saving.

The 6 / 7 ms improvement objective was missed at 1×. Linear reached it at 2×. The 4 / 5 ms strong result and original 2.2 / 2.7 ms stretch objective remain open. The largest whole-frame p95 difference was 12.44 ms. Across short cloudy pacing trials the minimum submission rate was 59.85/s or higher and the largest p95 gap was 17.7 ms. This does not establish display refresh, sustained performance or physical phone performance.

**Separate experiments.** The preliminary unspecialized and specialized comparisons used the same C.5.4.5 sky. They did not establish a repeatable speed gain from specialization alone. The solo prefilter trial moves Adaptive onto the smaller texture before one bilinear upscale. This extra draw counts toward volume time and adds 0.703 MiB for Smooth. At 2×, CL06's paused composite fell from 3.65 to 1.19 ms, but paired live differences in CL24, CL06 and CL31 were +0.21, −0.25 and +0.29 ms, all inconclusive. CL31 edge strength fell from 0.816 to 0.757. Keep the prefilter available only for measurement.

**Where time went.** The [stage probe](../tools/visual/clouds/probeProfiles.ts) draws the same terrain while adding reconstruction and blending, source detection, direct rays and disk handling in turn. Each measurement includes earlier work. Independent medians can move in either direction and must not be summed. At 2×, CL24 took 5.78 ms in the volume and 1.34 ms in the complete composite. CL33 took 1.67 and 4.17 ms. Copy with terrain alone took 3.16 ms there. CL24 volume measurements for zero, one, eight and back to zero edits were 5.78, 6.56, 6.34 and 6.18 ms. Visible mass changes with the edits. No single stage explains all scenes.

**Memory and first use.** The 20 MiB objective applies to the solo benchmark viewport. The 2× sky alone occupies 15.625 MiB. Detail reached 22.90 MiB at 1440 × 900 CSS pixels with the application drawing cap and 8.54 MiB at 390 × 844 with a 2× drawing ratio. These estimates exclude graphics driver storage, programs and shared optical tables. The resize cycle returned to the same allocation. First placement took 58–206 ms in Chromium and 375–1,234 ms in WebKit across two checks. A repeat took about 33 ms. These are elapsed times through the viewer's settling frames, including possible first shader use. Investigate this hitch during qualification before moving any compilation to startup.

**Integrity.** Chromium and Playwright WebKit checked split against solo, exact rewind, 1.25× forced byte rendering, empty maps, 8 overlapping placements, session choices, keyboard and touch layouts. Both preserved the cloudy peak shifts of −3.25 ms in CL06 and −78.15625 ms in CL22. The largest absolute offset to a nearby submitted cloudy draw across the four profiles was under 6.45 ms. WebKit reported unavailable GPU timing as expected. Earlier viewer routes were opened and redrawn in both engines.

### Reproduce locally

Start the viewer first. Use a fresh parent directory and run GPU jobs serially. If necessary pass `--url http://127.0.0.1:<port>/` to each browser command. The following commands recreate the comparison, including optional controls and diagnostics.

```sh
root=release-evidence/c545
npm run review:profiles -- --variant legacy --out "$root/legacy"
npm run review:profiles -- --variant baseline --out "$root/baseline"
npm run bench:profiles -- --dpr 2 --scenes CL24,CL06,CL31 --profiles smooth,priorSmooth,prefilter --repeats 3 --out "$root/variants2"
npm run bench:profiles -- --dpr 1 --scenes CL24,CL06,CL31 --profiles legacy,detail --repeats 3 --out "$root/variants1"
npm run bench:profiles -- --dpr 1 --out "$root/gpu1"
npm run bench:profiles -- --dpr 2 --out "$root/gpu2"
npm run probe:profiles -- --dpr 2 --out "$root/stages"
npm run review:profiles -- --out "$root/stills"
npm run review:profiles -- --mode motion --frames 12 --out "$root/motion"
npm run review:profiles -- --variant prefilter --scenes CL24,CL06,CL31,CL34 --out "$root/filter-images"
npm run check:profiles -- --out "$root/chromium"
npm run check:profiles -- --engine webkit --out "$root/webkit"
npm run report:profiles -- --out "$root"
```

The capture variant `legacy` opens the archived C.5.4.4b route. In the benchmark the trial named `legacy` means the unspecialized Detail path inside C.5.4.5. Open the resulting `index.html` with its sibling directories intact. The [report](../tools/visual/clouds/reportProfiles.ts) verifies the saved image hashes and rechecks raw timing windows. Gallery loops show synchronized poses at inspection speed. Use live runs for performance decisions.
