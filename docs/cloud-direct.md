# Phase D.1 · Celestial visibility and direct light transmission

**Available in the dedicated study.** Run `npm run study:clouds` and open [D.1](http://127.0.0.1:5196/?phase=d1). For a free port use `npm run study:clouds -- --port 0` and append `?phase=d1` to the address it prints. Restart after source edits. The [C.5.5 viewer](http://127.0.0.1:5196/?phase=c55) keeps its previous opening and 35 scenes. Ordinary observation, saved scenarios and the private workspace have no weather activation.

## Follow a meteor through the weather

CL22 opens paused at 08:06:07.91332 UTC on 14 December 2024. The head of a Geminid is near the lower edge of a moving opening. Select **Replay crossing** for one second on either side of the measured cloudy peak at 1×. The replay ends paused. **M** returns to the cloudy peak, recomputed for the current field. **R** retains the existing longer replay.

- **D.1 direct** evaluates stars, planets, individual meteor contributions and train packets separately from the surrounding sky. **C.5.5** uses the earlier image-based approximation. **Clear** bypasses the weather and releases its render targets. Switching preserves the clock, camera and edits. **B** returns to D.1 and **O** shows Clear.
- **S** compares quality on the same sky, initially Balanced 448 and Linear 384. The split shares one treatment. Detail 512 remains available. Comparing the two source methods simultaneously is an offline operation so ordinary viewing only needs one celestial capture.
- In **Adjust → Readings**, select **Measure meteor** in CL06 or CL22. Visit the emission, clear and cloudy peaks. Use **[** or **]** for fine steps. The weather can move the received peak without moving the emission peak. A short exposure can still contain light that reached the eye earlier.
- Choose **Read direct light** for a snapshot at the camera center, the Sun, Moon, a planet, a named star or another HIP catalog entry. **Center object** changes the camera. A result describes the time printed on it, including whether the target was in the frame. It always evaluates the configured weather, even while previewing Clear. These are direct readings. An open path alone cannot establish that someone noticed the object.

| Scene                            | Try this                                                       | Local result                                                                                                                                    |
| -------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| CL22 · Passing window            | Switch between the clear and cloudy peak bookmarks             | At the original peak only 0.091% of direct light passes. At the earlier cloudy peak 96.26% passes. The shift is −78.15625 ms.                   |
| CL06 · Moonlit Geminids          | Follow the same meteor through the broken layer                | The shift is −3.25 ms.                                                                                                                          |
| CL36 · Veiled stars              | Read Castor and Pollux at 8 and 32 s under Compare             | Castor goes from 26.65% to 100% transmission. Pollux goes from 100% to 23.85%.                                                                  |
| CL37 · Fragments at a cloud edge | Read the event at +7.551 s and replay the crossing             | Five grain groups are open and the remnant transmits about 0.18%. The 1 ms shutter integrates their contributions separately.                   |
| CL38 · Drifting train            | Read the train at +67.933 s and a minute later                 | About 54.87% of the clear train flux reaches the observer initially and about 0.10% later. The 40× display enhancement affects neither reading. |
| CL23 and CL27                    | Compare the disks at 8 s with their open and covered bookmarks | Solar center and mean are 40.82% and 40.95%. Lunar center and sunlit mean are 44.31% and 45.91%.                                                |
| CL07 and CL08                    | Compare extended and transient sources                         | The visible curtain is behind the weather. The fireballs retain their existing broad environmental response.                                    |

## How the light paths work

The [direct sampler](../src/simulation/clouds/direct.ts) evaluates a weather snapshot at fractional UTC. For a finite emitter, convert observer-relative kilometres from east, north, up to the weather field's east, up, south basis. Normalize the direction while keeping the original distance. Stop the optical integral at that distance, so a deck behind the emitter contributes no extinction. Infinite celestial rays cross all intervening layers.

Direct cloud transmission is `exp(−τ)` where τ is the sum of both cloud depths. Multiply the existing received flux by this extra fraction exactly once. For magnitudes, add `2.5 τ / ln(10)` to the clear received magnitude. This preserves finite losses even when the direct fraction rounds to zero. The D.1 peak calculation uses the full optical column. Earlier study routes retain their historical cutoff. The two reference Geminid scenes use 0.20 mag per air mass.

- **Moving light.** The optional [direct beam](../src/simulation/flights/transmission.ts) is evaluated for each emitting branch along the [shutter](../src/simulation/flights/shutter.ts), before tracking, optical spreading and gain. Refine slices when the fraction changes rapidly, and respect terrain clipping. The [train sampler](../src/simulation/trains/sample.ts) uses each packet's advected position at observation time. Emission, accumulated material and transport remain independent of the line of sight. A received centroid can move even when physical drift is unchanged.
- **Cost.** The [display sampler](../src/renderer/clouds/displayBeam.ts) uses 32 low-cloud steps and a bounded 4,096-slot cache. A hit requires identical UTC and all three physical position components. Weather changes invalidate the cache. Refined, untracked draws can reject an entire straight history outside the same padded view plane. Fragment systems and tracked exposures keep their full histories. Offscreen physical events remain in the simulation.
- **Stars and planets.** The [direct layer](../tools/visual/clouds/directLayer.ts) samples a 96-step low-cloud column and the high sheet per potentially visible vertex. It adjusts magnitude and contrast before applying the stellar optics. The existing clear-air extinction and reddening stay separate. Stellar and meteor contributions are drawn over the diffuse result, ahead of terrain. Keeping them out of the initial capture avoids a second weather loss, including during flashes.
- **Extended sources.** The Milky Way, visible aurora and broad sky remain in the diffuse path. Each Sun and Moon disk pixel gets a separate ray. A 37-point projected solar mean controls the compact glare instead of a single central ray. Broad illumination retains the C.5.5 approximation. In D.1 the source coverage map marks disk rays. It excludes the separate stellar, meteor and train passes.
- **Measurement.** The independent readings use 320 low-layer samples. Disk readings integrate 129 projected-area points, with a cosine approximation for lunar illumination. Cloud and air means use unblocked emitting rays and total transmission includes the skyline. A spread of five percentage points or more is labeled uneven cloud cover. The label does not switch off the underlying light.

Sampling is finite. Very small gaps can fall between samples. The display and measurements use different integration densities and the existing model approximates high ice as a sheet. The renderer cannot provide calibrated radiance from the final image. [D.2 and D.2.5](cloud-interaction.md) address scattered light, background and surface response, detection and Recovery in the study. [E.1](cloud-integration.md) brings weather into production controls and storage.

## Evidence and validation

The [numerical comparison](../tools/visual/clouds/directEvidence.ts) checked 120 uniform paths plus 800 finite and 480 infinite procedural rays. The maximum transmission difference between 320 and 1,280 steps was 0.263 percentage points. Seven disk bookmarks differed from 513 points at 640 steps by at most 0.011 percentage points in mean cloud transmission. The compact solar estimate differed by at most 0.499 points. At six Geminid sample instants the largest difference between the visual beam and the 1,280-step beam was 0.726 points. These are convergence checks on the tested scenes.

Chromium and WebKit tested the opening, crossing replay, HIP validation, direct snapshots, terrain, forced 8-bit rendering and touch layouts. The original image returned after a three-hour seek, camera turn and quality change. The empty scene matched Clear. The C.5.5 switch reproduced the archived route in CL06, CL07, CL08 and CL22. Neither browser needed a second full-resolution sky texture.

The local Apple M5 timing sweep used Chromium through ANGLE Metal, 1280 × 800 CSS pixels, three paired rounds per scene at each pixel density and separate GPU and pacing runs. Across the 16 comparisons, median D.1 rates ranged from 59.98 to 60.09 submissions/s. The longest D.1 pacing gap was 18.8 ms. Fifteen paired GPU differences were inconclusive under the [existing variability rule](cloud-reconstruction.md#timing-protocol). CL27 cost an extra 0.55 ms at 1×. Do not infer a general speedup. These are short desktop checks. Full-duration qualification and physical phones remain pending.

### Reproduce the offline review

Use a fresh evidence root. Run the browser jobs serially with the viewer running. Pass `--url http://127.0.0.1:<port>/` to browser commands for a different port. No step publishes the build.

```sh
root=release-evidence/direct
npm run verify:direct -- --out "$root/science"
npm run check:direct -- --engine chromium --out "$root/browser-chromium"
npm run check:direct -- --engine webkit --out "$root/browser-webkit"
npm run bench:direct -- --dpr 1 --scenes CL22,CL06,CL36,CL23,CL37,CL38,CL07,CL27 --out "$root/gpu1"
npm run bench:direct -- --dpr 2 --scenes CL22,CL06,CL36,CL23,CL37,CL38,CL07,CL27 --out "$root/gpu2"
npm run review:direct -- --quick --out "$root/motion"
npm run report:direct -- --out "$root"
```

Open the resulting `index.html` alongside its sibling folders. The short run contains ten synchronized clips at 208 matched instants and 624 lossless images. Omit `--quick` for more samples. Both source methods and Clear use the same UTC, camera and weather configuration. The disk clips use a closer common field of view. The gallery follows the labeled time scale, preserves irregular meteor bookmarks and offers quarter speed.
