# C.5.4.2 · Adaptive volumetric sampling

**Implemented in the research viewer.** The comparison asks where to spend the next density sample. Both views use [Linear reconstruction](cloud-reconstruction.md) on floating point and 8-bit targets. They share the same atmospheric profile, two cloud layers, weather edits, light, camera and simulation time. The production sky and saved observations remain unchanged.

## Try the comparison

Run `npm run study:clouds`, then open `http://127.0.0.1:5196/?phase=c542`. With `-- --port 0`, append `?phase=c542` to the address the server prints. Restart after changing the viewer. The server serves a local snapshot.

1. Choose **CL24 · Side-lit towers**, then press **M**. Compare **Fixed** on the left with **Combined** on the right. Move the divider across the formations just above the prairie. Switch sides to follow the same bank. **S** switches between the split and the left view.
2. Open **Adjust → Sampling**. Compare **Sample count**, **Skipped distance** and **Transmission error**. Return to **Final**. Lower **Maximum samples** from 64 to 36 and look for gaps in the distant bank. Try 96, then **Reset sampling**.
3. In **CL18 · Distant banks**, set both samplers to Fixed. Compare Screen with Direction, World or Midpoint. Pause and pan to isolate the effect of sample placement. Swap moves the pattern with its sampler. In **CL03 · Wind shear**, use **Adjust → Shape → Sculpted** to assess a connected underside.
4. In **CL33 · Isolated wisp**, compare Fixed and Skip while the cloud drifts. Generated coverage is zero. In **CL34 · Narrow opening**, watch the center as a clearing passes through the overcast. **M** jumps to the opening at +8 seconds.
5. In **CL06 · Moonlit Geminids** and **CL22 · Passing window**, use **Adjust → Readings → Measure meteor**. Inspect each peak. **[** and **]** step by the selected interval. Check the streak against the moving edge as well as the direct result.

**B** restores the selected sampling quality. **C** shows the same denser Fixed reference on both sides. **T** shows the independent 64-step direct beam. **O** bypasses clouds and releases their textures. **R** replays up to 15 seconds and **H** hides the controls. The earlier studies remain at `?phase=c541` and `?phase=c53`.

## The five paths

[Sample placement and integration](../src/renderer/clouds/traverse.glsl) affect the low volume only. Standard uses a 512 × 320 diffuse target at a 1280 × 800 viewport, a 350 m spacing target and a 64-sample ceiling for the variable methods. Specialized is the default generator. The lighting defaults are Analytical and Phase B air.

| Sampler      | How it traverses the low layer                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed        | Retains the C.5.4.1 distribution, up to 18 evaluations at Standard. The existing profile reduces the count on extremely distant paths.                                      |
| Distance (A) | Divides the path length by the target spacing. Retains at least two thirds of the native count where the budget allows.                                                     |
| Adaptive (B) | Estimates potential cloud material from broad weather, layer shape and proximity to edits. Subdivides within the group, keeping at least one sample in each uncertain cell. |
| Skip (C)     | Retains Fixed positions and rejects spans that the conservative bounds identify as empty.                                                                                   |
| Combined     | Rejects empty spans and distributes available refinements among the remaining cells.                                                                                        |

**Light and density have separate budgets.** Keep the original physical group boundaries, including a partial group at the far end. Standard permits at most three low cloud lighting evaluations. An occupied group uses the centroid of its contribution. Refinement can reveal a previously missed group, so the actual count can change. High ice retains its separate single sample. The reference increases lighting frequency too, making it a visual comparison rather than an independent measurement of sampling accuracy.

Distance, Adaptive and Combined use rounded cumulative shares of the total budget. A group reserves its minimum samples before dividing the remaining allowance in proportion to refinement requests. A short path with no low regions can bypass this allocation if even the highest priority would require only one sample per original cell. A preliminary density estimate can request extra detail but cannot declare a span empty. The integral weights every subinterval by its actual length. The existing early exit at less than 0.0001 remaining transmission is separate from empty space rejection.

**Placement.** Screen retains the original pixel hash and stratified offset. Midpoint uses the center of each interval. Direction uses bounded waves of the world direction and interval index. World uses the world position at the interval center and its index. These last two placements are deterministic and do not require previous frames. Changing the camera or zoom can still affect reconstruction. Motion of the procedural field is independent of these patterns.

### Conservative skipping

[Geometry checks](../src/renderer/clouds/bounds.glsl) handle the minimum base, weather fronts and the expanded horizontal envelopes of placed formations. A zero-coverage layer can be rejected in one test only when every possible addition misses the ray. Clearings still apply inside overlapping formations. They never serve as evidence that an entire interval is empty.

The optional [maximum hierarchy](../src/renderer/clouds/bounds.ts) stores the greatest broad coverage texel in each block, starting with 2 × 2 blocks of the 512 × 512 source. Its nine R8 levels total 87,381 bytes. The bound includes interpolation neighbors, wrapping, the maximum possible fine contribution, displacement and height-dependent lean. At 90% generated coverage and above, the shader leaves the generated material eligible because of the mask's fill behavior. Uncertain spans fall back to sampling.

The hierarchy is shared by both sides. Its source map is static. Wind, evolution and manual edits change the coordinates and envelopes used in each draw. **Use occupancy hierarchy** switches between geometry alone and geometry plus maximum data. The renderer releases the texture when neither side needs it. At 2× the Analytical solo estimate rises from 19.375 to 19.458 MiB when active. Split view with two floating point targets reaches 20.708 MiB.

## Reading the diagnostics

The maps show the display sampler's work. White represents the top of each scale. Maps undergo display reconstruction and terrain masking. The measurement tool reads the integral before display filtering.

| View                  | Meaning                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Sample count          | Number of full low density evaluations, scaled to 96. Excludes priority, bounds and secondary lighting calculations.          |
| Sample spacing        | Largest low interval actually sampled. White at 2 km or more.                                                                 |
| Occupancy             | Fraction of the entire low path represented by samples with nonzero density.                                                  |
| Skipped distance      | Fraction of the low path certified empty. Excludes the remaining distance behind an opaque exit.                              |
| Rendered transmission | Transmission from the selected traversal through both layers.                                                                 |
| Transmission error    | Absolute difference from a separate GPU beam with 256 low samples and one high sample. White at 25 percentage points or more. |
| Budget exhausted      | White where requested refinement exceeded the available allocation. The remaining path still receives coverage.               |
| Lighting evaluations  | Occupied low groups that would be shaded in Final, scaled to the profile's maximum.                                           |

The numerical comparison below isolates the **low layer**. It uses 2,560 CPU samples. The viewer's **T** and the meteor worker retain their own direct paths. They cannot establish whether the diffuse sampler missed a cloud.

## Stress cases

- **CL31 · Grazing horizon.** The center ray travels about 18.18 km through a layer only 700 m thick.
- **CL32 · Fragmented fair weather.** Small crowns and narrow separations reveal false joins.
- **CL33 · Isolated wisp.** A single drifting cloud with a nominal radius of 150 m occupies an otherwise clear layer.
- **CL34 · Narrow opening.** A 100 m radius clearing crosses the camera center at +8 seconds.
- **CL35 · Layer extremes.** A 3 km thick low bank sits below a 200 m thick sheet of high ice.

## Local findings

### Transmission

The [numerical comparison](../tools/visual/clouds/measureSampling.ts) calls the [GPU traversal probe](../tools/visual/clouds/marchProbe.ts) at Standard pixel centers nearest a 96 × 16 grid in each crop. It excludes directions below the geometric horizon. Each ray is checked against the same weather at 2,560 CPU midpoints. The 640-sample cross-check differed by up to 0.165 percentage points in scene mean and 5.12 points on an individual ray. The denser estimate is a convergence reference, not ground truth. These figures use the actual screen pattern instead of the evenly spaced midpoints from early exploration.

| Scene                          | Fixed mean error | Distance | Adaptive | Combined | Missed rays, Fixed → Combined |
| ------------------------------ | ---------------: | -------: | -------: | -------: | ----------------------------: |
| CL02 · Daylight                |            1.779 |    1.675 |    0.786 |    0.786 |                        13 → 1 |
| CL18 · Distant banks           |            4.062 |    2.808 |    0.881 |    0.881 |                        31 → 0 |
| CL24 · Side-lit towers         |           15.740 |    6.120 |    3.306 |    3.257 |                       214 → 9 |
| CL31 · Grazing horizon         |           22.998 |   11.760 |    6.836 |    6.836 |                      210 → 19 |
| CL32 · Fragmented fair weather |            3.719 |    5.989 |    3.326 |    3.326 |                         7 → 3 |

Mean errors are absolute differences in percentage points. A miss means transmission above 95% where the reference transmits less than 50%. Across 28,896 rays in 19 scenes, misses fell from 529 to 38. These selected crops include deliberately difficult skies. The fraction is not a general probability of missing clouds or seeing meteors.

In CL24, increasing Combined's limit from 36 to 48, 64 and 96 reduced mean error from 6.75 to 4.57, 3.26 and 2.51 points. In CL18, 48 already reached 0.93. At 64 the average full density count in the CL24 crop increased from 17.0 to 49.1 per ray. In CL33 the count fell from 18.0 to 0.4, although one sightline still met the miss criterion. The wisp itself remained visible.

**Validation.** Skip matched Fixed at the 16-bit readback precision and matched all 23 saved Standard frames exactly. The additional GPU safety sweep tests 17 points in each nominal interval classified as empty, even behind an opaque exit. This tests the bound independently of actual traversal, which can also skip a group or whole ray. The stress run includes all four generators, eight overlapping edits, maximum experimental shear and three wind times. No tested rejection contained a positive sample. The 5,820 constant slab cases covered three qualities and four caps, including grazing rays. Maximum absolute transmission error was below 0.000008.

### Motion and image quality

The frozen camera pans use the [C.5.4.1 crops and alignment](cloud-reconstruction.md#motion-and-detail). The table reports mean aligned brightness changes in display codes and compares edge errors with the same dense control.

| Scene | Fixed · Screen | Fixed · Midpoint | Fixed · Direction | Fixed · World | Combined · Screen | Edge error, Fixed → Combined |
| ----- | -------------: | ---------------: | ----------------: | ------------: | ----------------: | ---------------------------: |
| CL02  |          1.712 |            1.474 |             1.478 |         1.461 |             1.245 |                0.566 → 0.452 |
| CL18  |          2.548 |            1.478 |             1.460 |         1.537 |             1.437 |                0.976 → 0.679 |
| CL24  |          2.405 |            1.817 |             1.899 |         1.931 |             1.540 |                1.006 → 0.818 |

Combined lowered the residual on all 69 transitions. In CL18, Direction alone came close on motion, but its edge error was 0.965. In CL24, Combined softened the edges more than the reference. Some vertical columns and grazing-angle bands persist. Do not select a pattern on smoothness alone. The Fixed control agreed within one RGB code per channel with the 15 archived C.5.4.1 Linear images.

### Rendering cost

Apple M5, Chromium on ANGLE Metal. Mean of nine scene medians for Standard using Analytical, Phase B and Linear. Each cell gives 1× / 2× pixel ratio in milliseconds. These are the C.5.4.2 study scenes, so compare within this sweep.

| Sampler  | Isolated cloud volume | Live GPU cost over Clear |
| -------- | --------------------: | -----------------------: |
| Fixed    |           3.85 / 3.60 |              5.75 / 7.38 |
| Distance |           4.98 / 4.80 |              6.40 / 7.48 |
| Adaptive |           5.36 / 5.40 |              7.19 / 8.08 |
| Skip     |           4.67 / 4.34 |              6.42 / 8.25 |
| Combined |           4.90 / 4.91 |              7.56 / 8.96 |

**The 20–35% volume cost reduction target was missed.** Preliminary bounds and allocation work can outweigh the full density evaluations they save. The grid is least helpful where most spans remain possible. The clearest quality gains occur on long paths that require additional work. In CL33 the 1× median paired difference favored Combined by 2.04 ms, but the range was wide and the 2× result was nearly level. Only the CL18 1× slowdown of 3.29 ms cleared the repeated comparison variability check.

The timing sweep alternates matched runs for Fixed and Combined in CL18, CL24 and CL33. Other cases are exploratory. Pacing runs and paused pass timings are separate. CL06 and CL22 retain 1× playback windows around the measured crossing and exact captures at the three peaks. Direct peak shifts remained −3.25 and −78.15625 ms. Phone viewport checks on the Mac do not qualify physical phone performance.

**Review decision.** Adopt Combined with 64 samples maximum, 350 m spacing, Screen placement and Linear reconstruction as the [C.5.4.3](cloud-optimization.md) baseline. Keep Fixed as a cost control. Compare Midpoint with Screen in motion and evaluate the hierarchy against geometry alone and Adaptive. Keep the existing direct meteor calculations. Selection for production remains open.

## Reproduce the evidence

Start the viewer first. Use fresh local output directories and run GPU jobs serially. Browser commands accept `--url http://127.0.0.1:<port>/`.

```sh
npm run check:sampling -- --out release-evidence/c542/check
npm run check:sampling -- --out release-evidence/c542/webkit --engine webkit
npm run measure:sampling -- --out release-evidence/c542/science
npm run bench:sampling -- --out release-evidence/c542/gpu1 --dpr 1
npm run bench:sampling -- --out release-evidence/c542/gpu2 --dpr 2
npm run review:sampling -- --out release-evidence/c542/stills
npm run review:sampling -- --mode motion --out release-evidence/c542/motion
npm run report:sampling -- --out release-evidence/c542
```

Open `index.html` in the final folder. The offline review contains 147 stills and 542 lossless motion frames in ten clips. Use the diagnostic images in the CL24 disclosure and the numerical table for different levels of detail. The raw probe data stores each transmission as an integer divided by 65,535, with pixel addresses encoded as 4096 × row + column from the bottom left. The motion gallery inserts extra frames at the measured peaks. Its playback rate does not measure GPU performance.
