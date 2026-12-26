# C.5.4.1 · Rendering diagnostics and cloud reconstruction

This research viewer compares how Emberwane turns a smaller cloud image into a full sky. It keeps [C.5.3](cloud-lighting.md) as the control. **The baseline for C.5.4.2 is open for joint review.** Nothing in this study changes a saved scenario, the production renderer or the meteor visibility model.

## Review the same sky

1. Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c541`. If you use `-- --port 0`, append `?phase=c541` to the address the server prints. Restart the server after edits. Keep `?phase=c53` for comparisons of lighting and atmospheric treatments.
2. Daylight opens with **Existing** and **Linear**, using Specialized, Analytical illumination, Phase B air and Standard quality. Press **M** to pause. Drag the divider across the cloud banks or focus it and use the arrow keys. Swap sides to see the same formation under each filter.
3. In **CL24 · Side-lit towers**, look just above the trees and at the bright edge of the near tower. Switch **Cloud precision** to **8-bit**. Both halves use the same format. The label shows the actual diffuse texture. Auto selects floating point when supported. An unavailable floating point path is labeled.
4. Under **Adjust → Light**, choose the shared light and air. Compare Analytical with Distance air and Hybrid with Phase B air in separate trials. Use **Adjust → Shape** to select Sculpted for the continuous base in CL03. Use **T** to check transmission, **C** for denser sampling, **B** for the selected quality and **O** for Clear.
5. In **CL06 · Moonlit Geminids** and **CL22 · Passing window**, choose **Adjust → Readings → Measure meteor**. Jump to a measured peak, then use **[** and **]** to inspect adjacent instants. Changing reconstruction keeps the measurements. Editing the physical weather invalidates them.
6. **Adjust → Lab** shows the cloud buffers, sky capture, density textures and shadow grid. Close the comparison to time the left filter in a paused view. Keep split view for visual review. Use the automated benchmark for live comparisons.

## What changes at a cloud edge

The [volume pass](../src/renderer/clouds/light.frag.glsl) stores the diffuse contribution with opacity already applied. The [composite](../src/renderer/clouds/composite.frag.glsl) combines it with the background. The experiment changes the order of storage, decoding and interpolation. It preserves cloud geometry, extinction, sampling positions, the four filter offsets and the sharp source path.

| Cloud texture | Existing                                                               | Linear                                                                       |
| ------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| RGBA16F       | Store square roots. Filter them, then square the result.               | Store light values and filter them directly.                                 |
| RGBA8         | Keep the square root encoding for faint tones. Decode after filtering. | Keep that same encoding. Decode each neighboring texel before interpolation. |

For equal weights on zero and one, squaring the mean of the roots gives 0.25. The mean light value is 0.50. The [GPU fixture](../tools/visual/clouds/filterProbe.ts) exercises the [same reconstruction shader](../src/renderer/clouds/reconstruct.glsl) on a hard boundary, a uniform patch and a dim gradient, including fractional coordinates and the outer texture boundary. The 8-bit trial uses four groups of four RGB fetches. All methods keep the original hardware filtered transmission in alpha.

Linear refers to the light values at this stage of the display pipeline. Earlier exposure and brightness responses still apply. It cannot recover detail missed by the ray march or clipped in earlier passes. The measurement worker uses the cloud field directly and never reads the display buffer.

## Timing protocol

The [C.5.4.1 benchmark](../tools/visual/clouds/timeReconstruction.ts) opens each scene with the controls hidden. A round uses the same UTC interval, sky, weather, camera and device settings for a Clear run and each cloudy run. Clear releases the cloud targets. Each treatment warms up after allocation or a format switch. Timing starts before playback. Repeated rounds reverse order on alternate runs.

- **Coverage.** CL02, CL03 with Sculpted, CL04, CL06, CL11, CL22, CL24, CL25, CL27 and CL30 cover daylight, twilight, moonlight, connected formations and shadows. The first pass compares both Analytical filters with Phase B air, plus Linear with Analytical and Distance air and Linear with Hybrid and Phase B air. Repeat the primary comparison in CL02, CL04, CL06, CL22 and CL25. The optional 8-bit sweep adds CL23 and CL29.
- **Live GPU time.** The study hooks bracket each sky submission, including atmospheric preparation when needed. The benchmark times normal playback over a half second centered on the scene key, or two seconds centered on the clear received peak in the crossing scenes. The 100 ms lead-in and the ending guard verify the interval. Only samples within it contribute to the result.
- **Crossings.** Record the time and target flight presence at each draw. Check the nearest draw and gap around all three peaks. A submitted meteor may be obscured. Inspect the separate peak captures to judge the appearance at the actual instants. The older C.5.3 live timer began about 1.34 seconds after the key and missed the crossing.
- **Pacing.** Run again without GPU timers. Report wall intervals between draws. The rate uses one fewer interval than the number of draws. It describes submissions, with no guarantee about display refresh.
- **Validity.** Reject hidden tabs, context loss, disjoint queries, mismatched settings, incomplete windows, clock stalls, gaps above 100 ms and missing target flights near the peaks. If timing is unsupported, retain pacing and mark GPU measurements unavailable.
- **Variation.** Within a round subtract the Clear median from each cloudy median. Report the median and range of these differences. Compare whole frame 95th percentiles separately. The filter comparison subtracts Existing from Linear on the same format. Retain negative deltas. Flag fewer than three pairs or a range at least as large as the magnitude of the median. This is a screening rule, not a confidence interval.
- **Paused GPU time.** Time the sky, volume, blend with terrain and combined draw independently. Measure a fresh grid when one is active, plus the cached case. Each of the three queries per scope averages three draws. Never add independent medians. Texture estimates exclude shared atmospheric tables, driver memory and CPU allocations.

## Motion and detail

The [capture tool](../tools/visual/clouds/reviewReconstruction.ts) saves full solo PNGs at 1280 × 800. Each Standard still is compared with a denser Reference using its own format and filtering method. The reference remains an approximation. The error measures use display luma on a 0–255 scale. Edge error compares signed horizontal and vertical brightness changes between neighboring pixels. Check absolute edge strength alongside error to catch excess blur or noise.

Hold UTC fixed and move the camera by half a degree between frames. The [pan measurement](../tools/visual/clouds/panResidual.ts) projects each sampled pixel into the previous frame. It measures mean absolute luma change after alignment at every second pixel. CL02 has 48 views. CL18 and CL24 have 12 each by default. The crops start at (100, 500), (100, 320) and (96, 554) with sizes 1080 × 110, 1080 × 220 and 1088 × 94 respectively. Changing sample density, field, crop, pan step or image compression changes the result. The older JPEG studies have separate baselines.

Other clips follow a stationary sunset, lunar passage, drifting clearing and both Geminid crossings. The exact peaks are additional frames, so the simulated intervals vary during those replays. The frame rate of a gallery does not measure rendering speed.

## C.5.4.1 findings for review

The archived run used an Apple M5 with Chromium 160 on ANGLE Metal. It includes 120 stills from 15 scenes and 556 lossless images in eight synchronized clips. All 15 Existing floating point Standard captures matched their corresponding C.5.3 Analytical and Phase B controls pixel for pixel. The report verified 676 image hashes and 408 playback windows, half for GPU timing and half for pacing.

**Filtering.** Both texture formats returned 0.25 for Existing and 0.50 for Linear on the equal edge. Transmission was 0.50 in both cases. On the uniform 0.25 patch both filters returned 0.25 on RGBA16F and 0.251965 on RGBA8. The faint gradient remained measurable. Across the top 640 rows of the 15 Standard frames the two Linear formats differed by at most one display code per RGB channel.

**Motion versus detail.** Lower pan residual means less variation after alignment. Lower edge error means a closer match to the denser image of the same method. Each cell shows Existing → Linear, in display codes.

| Horizon                |   RGBA16F pan |     RGBA8 pan | RGBA16F edge error | RGBA8 edge error |
| ---------------------- | ------------: | ------------: | -----------------: | ---------------: |
| CL02 · Daylight        | 1.841 → 1.712 | 1.842 → 1.714 |      0.692 → 0.566 |    0.693 → 0.568 |
| CL18 · Distant banks   | 2.767 → 2.548 | 2.769 → 2.552 |      1.123 → 0.976 |    1.124 → 0.980 |
| CL24 · Side-lit towers | 2.588 → 2.405 | 2.589 → 2.409 |      1.356 → 1.006 |    1.357 → 1.011 |

Linear reduced the dark breakup along these banks. In CL24 the floating point mean edge strength went from 1.523 to 1.404, close to the Linear reference of 1.430. Some distant streaks remain visible even at denser sampling. Across the 15 scenes, edge error improved in 13 floating point cases and 11 byte cases.

**Bright and dark limits.** Inspect the bright rim in CL23. Counting pixels with all three channels at 255 in the top 640 rows of the floating point Standard image gives 20,055 for Existing and 22,766 for Linear. The denser Linear reference gives 22,886. This is a display limit to watch during contrast work. The CL29 moonless byte case retained more error than floating point at the same sampling quality. It deserves a review on a dark display.

**Meteor coverage.** Every live crossing window included the intended flight at the nearest sample to each measured peak. Across 44 timed crossing windows, the largest absolute offset was 6.344 ms and the largest gap around a peak was 17.81 ms or less. Exact captures retained the direct peak shifts of −3.25 ms in CL06 and −78.15625 ms in CL22. Filters do not change those measurements.

### Measured cost

Each value below averages ten scene medians of paired differences in GPU milliseconds over Clear, using Standard with automatic floating point. Only Analytical with Phase B has repeated pairs in the five primary scenes. The other rows with a single pass per scene are exploratory. Keep these short runs separate from the old unpaired C.5.3 numbers.

| Lighting   | Air      | Reconstruction |   1× |   2× |
| ---------- | -------- | -------------- | ---: | ---: |
| Analytical | Phase B  | Existing       | 4.58 | 6.19 |
| Analytical | Phase B  | Linear         | 4.46 | 6.63 |
| Analytical | Distance | Linear         | 4.22 | 5.33 |
| Hybrid     | Phase B  | Linear         | 6.38 | 7.85 |

Thirteen of fourteen repeated filter comparisons were inconclusive for speed, including all four forced byte comparisons. The one exception favored Linear in CL06 at 1× by a median 0.29 ms. The 2× run did not confirm that advantage. Keep the [C.5.5 objectives](cloud-diagnostics.md#what-to-tackle-next) in view. The added averages exceed the 2.2 / 2.7 ms targets, and individual scenes exceed the 3.5 ms median and 6 ms p95 difference targets.

At 2×, the full sky capture accounts for 15.625 MiB. Analytical uses 19.375 MiB solo or 20.625 MiB split with RGBA16F. The corresponding byte trials used 18.75 and 19.375 MiB. Hybrid adds 432 KiB when the shadow grid is active. The 20 MiB objective applies to solo viewing. No additional cloud history buffer was allocated.

**Where to investigate next.** The trial changes the filtering order without adding ray samples. The horizon artifacts in CL18 and CL24 remain useful tests for adaptive sampling. The composite still applies four hardware taps per covered output pixel, and the improved byte path also reads up to sixteen RGB neighbors. At 2×, inspect full resolution blending and the sharp source retrace in CL06 and CL22 separately from the cost of traversing the cloud volume. Revisit repeated air integration and shadow grid updates in the lighting phase.

**Recommendation for discussion.** Favor Linear for floating point because of the edge and pan results. Keep Linear as the leading byte candidate for visual comparison, with Existing available if the additional sampling proves expensive on physical devices. Keep the C.5.3 control and review the bright rim, dark gradients and both crossings together before adopting either baseline.

The [browser checks](../tools/visual/clouds/checkReconstruction.ts) exercised Chromium and Playwright WebKit on the Mac, including touch layouts, keyboard navigation, split versus solo, precision changes, direct transmission, cloud edits and seeking. They queried both framebuffer attachments and found 16 bits on Auto, 8 bits when forced, and 8 bits on Auto with both floating point extensions masked. The simulated fallback produced the expected extension warning. This does not qualify physical phones.

## Reproduce locally

Start the viewer first, then run the following commands serially. Use fresh directories for each attempt. Add `--url http://127.0.0.1:<port>/` for another loopback address on browser commands. The final report runs offline.

```sh
npm run check:reconstruction -- --out release-evidence/c541/check
npm run bench:reconstruction -- --out release-evidence/c541/gpu1 --dpr 1 --bytes
npm run bench:reconstruction -- --out release-evidence/c541/gpu2 --dpr 2 --bytes
npm run review:reconstruction -- --out release-evidence/c541/stills
npm run review:reconstruction -- --out release-evidence/c541/motion --mode motion
npm run report:reconstruction -- --out release-evidence/c541
```

Open `release-evidence/c541/index.html`. The report checks the image hashes and playback windows. The raw JSON contains the requested and actual settings, crop, timestamps and timings. For a focused timing run, try `--scenes CL06 --profiles analytical --repeats 3`. With an explicit scene list, `--bytes` forces 8-bit clouds for that list. Without one, the ten primary scenes run on Auto and the two extra scenes use forced 8-bit clouds. To capture a different lighting profile, use the same `--lighting hybrid` or `--lighting distance` for both galleries.
