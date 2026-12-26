# C.5.4.4b · Temporal reconstruction and motion compensation

This feasibility study asks whether keeping one previous cloud image earns its memory and complexity. It is isolated from production skies, scientific calculations and scenario files. Every method still traces the current cloud volume in full. Checkerboard rendering, temporal upscaling and per-layer motion buffers remain outside this study.

## See the comparison

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c544b`. With `-- --port 0`, append `?phase=c544b` to the address the server prints. Restart after editing the source. The server serves a snapshot.

1. Choose **CL24 · Side-lit towers**. Open **Adjust → Compare → Play camera pan**. The camera turns and returns over frozen weather. Inspect the smaller tower and the distant horizon separately. Repeat in CL31 and CL18. New input interrupts the pan.
2. Compare the default **Linear** and **Camera** pair first. They start with the same independent image. The difference appears during motion. Select **Smooth** or **Detail** to compare with the best independent alternatives. Drag the divider to expose a different part of the scene. Each side starts fresh after the cut changes.
3. Set **Diagnostic view** to **History weight** and repeat the pan. Black means no prior contribution. White represents 100%. **Rejected history** isolates zero weight. **Change from fresh cloud** reaches white at an absolute change of 0.1 in any cloud light or transmission channel. It isolates blending, so Sequence's sampling offset is already present in the fresh input. Eligibility in the panel is a draw-level decision. A ray can still reject the previous sample.
4. Switch to **Final** and play at 1×. Compare Camera with Wind on CL32, CL03's crossing layers and CL34's moving clearing. Compare Sequence with Linear on the same skies. **Reset history** forgets the previous image and keeps the sky and clock. **Clean comparison** restores the profiles, tuning, strength and split.
5. In CL06 and CL22 choose **Readings → Measure meteor**. Jump to a peak or use **[** and **]** to step. Direct seeks always draw fresh. Replay to inspect the actual moving crossing. CL08 exercises twin fireballs and CL07 checks a moving aurora.

**M** pauses at the key time. **R** replays. **S** toggles the split and **H** hides controls. **B** returns to the selected pair. **C** shows the shared dense Luminous reference, **T** the independent direct beam and **O** the clear sky. Pausing and ordinary paused camera movement use an independent frame. The explicit camera pan is the exception for studying a controlled sequence at fixed UTC. Its final frame is fresh.

## What the six profiles measure

All profiles use Optimized lighting, Contrast air, Combined sampling (64 maximum, 350 m spacing target), 75% blue noise and Luminous glow. The [spatial study](cloud-spatial.md) retains its original controls. The long-side caps below give 512 × 320 and 384 × 240 at 1280 × 800 CSS pixels.

| Profile  | Reconstruction                     | Previous frame                                                          |
| -------- | ---------------------------------- | ----------------------------------------------------------------------- |
| Detail   | 512 px Linear, fixed texel radius  | None. Preferred deterministic reference                                 |
| Smooth   | 384 px Adaptive, angular footprint | None. Smoother alternative                                              |
| Linear   | 384 px Linear, angular footprint   | None. Matched control for each temporal trial                           |
| Camera   | Same as Linear                     | Project the current direction into the previous camera                  |
| Sequence | Same as Camera                     | Add a bounded complementary offset tied to advancing UTC                |
| Wind     | Same as Camera                     | Correct for drift of the dominant deck, using the original sample phase |

### History ownership and limits

Each temporal side alternates [two low-resolution targets](../src/renderer/clouds/index.ts). The retained image contains opacity-weighted diffuse cloud light and transmission. The [shader](../src/renderer/clouds/temporal.glsl) blends with identical weights on all four channels before final spatial reconstruction. On the 8-bit path it decodes light before bilinear interpolation. The celestial image, disks, landscape, visible streaks and scientific measurements never enter the history. Existing source identification and the independent sharp ray still operate on the current frame.

The [eligibility check](../src/renderer/clouds/temporal.ts) requires a compatible projection, settings, resolution, clock and study session. Reject rewinds, time gaps over 80 ms, accelerated playback, hidden-tab transitions, profile and weather edits, source switches, strength changes, resolution or divider changes, rotations exceeding 16% of vertical field of view per draw and field-of-view ratios over 1.12. Flash illumination and active aurora displays suspend history, including the first draw after the transient. Clear, dense and direct displays release the history allocation. Pausing invalidates it without requiring another draw to settle.

Default strength is a 65% maximum, adjustable from 0–85%. It decays for intervals longer than 1/60 second. The shader rejects offscreen samples, uncovered parts of the previous split, clear paths, large changes in brightness or opacity and directions close to the Sun and Moon. The RGB and transmission comparisons taper the accepted weight. A diagnostic uses a separate single-channel draw so its colors cannot enter the next frame.

Wind subtracts horizontal displacement over the simulated interval at the dominant layer's midpoint. A pinned region disables the drift correction on its deck. Directions with appreciable contributions from both moving layers reject history, as do wind corrections above 1.5 cloud texels. This approximation does not estimate independent velocities per voxel or compensate for changes in shape.

An initial full-tile shift produced distracting shimmer. Sequence now moves a sample at most 6% of an interval toward its half-interval partner before the existing jitter scale. A two-second cycle uses UTC and the tile rank, with no dependence on draw count. It operates only on advancing eligible frames with low-layer motion or evolution. The separate Wind trial keeps the fixed placement. Live results can vary with the path taken through time. No previous image is required for a paused or directly sought frame.

## Evidence and recommendation

The offline review contains 506 PNGs across 11 synchronized tracks and 244 live playback windows. The [capture runner](../tools/visual/clouds/reviewTemporal.ts) advances each profile separately through an ordered sequence. The three pans include a matched dense sequence. Other tracks have a dense key image. The moving-weather tracks use 30 Hz simulation steps plus exact bookmarks. Gallery playback is slowed for comparison and does not measure GPU speed.

For frozen pans, the error change below is the mean absolute change in brightness error after subtracting the corresponding dense image and compensating for the camera transform. Units are display codes. The dense reference itself changes sampling and lighting frequency. Always inspect sharpness and bands alongside this score.

| Region               | Linear | Camera | Smooth | Detail | Camera reduction vs Smooth |
| -------------------- | -----: | -----: | -----: | -----: | -------------------------: |
| CL24 towers          |  0.546 |  0.419 |  0.452 |  0.646 |                       7.1% |
| CL24 horizon         |  1.278 |  1.119 |  1.172 |  1.173 |                       4.5% |
| CL31 grazing horizon |  1.250 |  1.133 |  1.137 |  1.334 |                       0.4% |
| CL18 distant banks   |  0.810 |  0.692 |  0.737 |  0.795 |                       6.0% |

Camera reduced tower error change by 23.2% against the matched Linear input. Its advantage over Smooth was much smaller. In CL31 its edge strength was 0.834, compared with 1.007 for Detail and 1.108 for Dense. Smooth also lost definition. The diagonal reversal and zoom clips allow inspection of the response to changing camera direction and the return to a fresh image after the large zoom jump.

**Performance.** The [timing runner](../tools/visual/clouds/timeTemporal.ts) measured normal 1× playback at a fixed camera on an Apple M5 using Chromium through ANGLE Metal. The repeated CL24 and CL31 trials used four balanced rounds. No temporal profile demonstrated a repeatable 15% GPU saving. For CL24, Camera's paired median change against Linear was +0.10 / +1.31 ms at 1× / 2× pixel ratio. For CL31 it was +0.41 / −0.07 ms. The ranges were large relative to the effects. The first-round Detail, Smooth and Sequence timings are exploratory. The disabled CL08 windows measure fallback. Do not infer savings from a negative delta against Clear.

The 384 px half-float history adds 0.703 MiB per temporal side. At 2×, the highest estimated solo texture use was 19.618 MiB for a temporal profile, 18.915 MiB for Linear and 19.462 MiB for Detail. Diagnostic textures, when active, are reported separately. These figures exclude driver memory, programs and shared optical tables. The short desktop runs do not qualify sustained observation or physical phones.

**Recovery.** All recorded starts and stops for the temporal methods matched the corresponding independent frames. Both browsers tested scripted 30, 60 and 120 Hz paths followed by a pause at the same UTC and pose. Within each browser and precision configuration the paused images agreed with an independent seek. All ten CL08 flash poses rejected history and matched Linear. The checks also cover the first frame after the flash and the display-only aurora. CL06 and CL22 retained the measured cloudy peak shifts of −3.25 and −78.15625 ms. The largest offset of a measured peak to its nearest live draw was below 6.55 ms.

**Review decision.** Defer C.5.4.4c. [C.5.4.5](cloud-profiles.md) compares independent frames in the integrated renderer. The study did not demonstrate the desired 20% stability improvement over the strongest independent option across multiple scenes or a reliable performance gain. Keep Detail as the primary independent choice, with Smooth and Linear available for quality-profile work. Leave temporal upscaling deferred. This is a research recommendation, not a production selection.

## Reproduce locally

Run the viewer first. Use a fresh evidence directory, run GPU jobs serially and pass `--url http://127.0.0.1:<port>/` to browser commands when using a different port.

```sh
npm run check:temporal -- --out release-evidence/c544b/check
npm run check:temporal -- --engine webkit --out release-evidence/c544b/webkit
npm run bench:temporal -- --dpr 1 --out release-evidence/c544b/gpu1
npm run bench:temporal -- --dpr 2 --out release-evidence/c544b/gpu2
npm run review:temporal -- --frames 10 --out release-evidence/c544b/motion
npm run report:temporal -- --out release-evidence/c544b
```

Open `index.html` in the evidence root. The [report](../tools/visual/clouds/reportTemporal.ts) checks frame hashes and re-evaluates timing windows and history eligibility. For a smaller camera comparison select `--scenes CL24,CL31 --tracks pan --profiles linear,camera --frames 6` in the review command.
