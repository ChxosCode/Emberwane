# Phase C · Procedural clouds

In the local study, place a bank over the Moon, open a gap under it and watch the same Geminid pass through. The clouds follow the clock, including when you turn away or rewind. These are invented weather conditions. No historical weather service or forecast is involved.

## Open the study

For the later [C.5.1 visual assessment and diagnostics](cloud-diagnostics.md), use `?phase=c5` on the same server. The original twelve scenes remain available below.

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c`. Add `-- --port 0` to the command to choose a free port. Append `?phase=c` to the printed address. The server binds to loopback and serves a snapshot. Restart it to pick up changes.

The original [Phase A viewer](cloud-study.md) stays at the root. Its **B** button selects the archived hybrid with its original air. The [Phase B viewer](clear-sky.md) stays at `?air`. **Help** in Phase C links to both in separate tabs. Phase C uses the Phase B atmosphere in all four views.

| View         | Key | What to look for                                                                                           |
| ------------ | --- | ---------------------------------------------------------------------------------------------------------- |
| Clear        | O   | Hide the weather, preserving all edits. The sky and ground use the current Phase B air.                    |
| Clouds       | B   | See both cloud layers. Choose Light, Standard or Fine under Adjust.                                        |
| Reference    | C   | Use the same field, lighting assumptions and UTC with denser sampling. Expect slower playback.             |
| Transmission | T   | Black means no direct light through the clouds. White means full transmission. The terrain stays in front. |

Press **S** to compare two views. Drag the divider or focus it and press the arrow keys. Shift increases the step. Changing sides preserves the camera and time. **M** pauses at the reference moment. **R** replays up to 15 seconds and restores the previous playback state. **H** hides the controls. Tap the sky or press H to show them. Press **?** for help.

The study keeps edits in memory. Choosing a different reference scene or resetting the scene replaces the current weather. No study settings are written to the scenario library, files or private workspace. For the production implementation see [Phase E.1](cloud-integration.md).

## Three experiments

### Shape the sunset

1. In **Golden hour**, press **M**. Open **Adjust → Weather**. Try Fair weather, Rolling banks and Overcast. The layer buttons show the target area of each layer. Explore wind speed, direction of travel and evolution independently. Setting speed and evolution to zero freezes the selected layer.
2. Choose Clear in the **Weather preset** selector. Open **Regions**, select Low and choose **Add cloud**. Tap above the horizon or aim with the arrow keys and press Enter. This creates a formation even at 0% generated coverage.
3. Select **Clear a gap**. Aim it at the formation. Change its radius, strength or feathering. Raise the layer or change its thickness at the placement instant. The opening keeps its aim through the entire layer. The other layer remains independent.
4. Play forward. The opening moves with the layer. Disable **Follow layer wind** to pin a region over the ground. Change weather seed or preset to try another distribution around your edits. **Reset local edits** keeps the generated weather. **Undo reset** restores the regions before the next local addition.

There are eight region slots per sky. Select by name to adjust, move or remove an existing region. The selected layer determines new placements. A region always belongs to its original layer. Stronger additions take precedence where two additions overlap. Clearings apply last within their layer. A full clearing opens its center even if you add another bank later. Setting the layer's optical depth to zero removes all its optical effects without deleting anything.

### Follow the Moonlit Geminid

Select **Moonlit Geminids** and press **M**. Compare Clear and Clouds in split view. Choose **Adjust → Readings → Measure meteor**. The independent worker examines the complete flight. Compare again after aiming a clearing at azimuth 256.15°, elevation 34°, a little below and to the left of the Moon. A gap in only the low layer may leave an upper veil.

The Chicago guide uses the existing Empirical entry `GEM.1.v1.837294.stream.2v8wx0.1.10.0` on 14 December 2024, shower seed 837294 and local extinction 0.20 mag per air mass. The new reference scene uses **weather seed 126** to put an edge across the streak. Golden hour and its clear control use weather seed 25. The archived scenes retain their original seeds.

| Direct light case         | Clear peak | Cloudy peak | Time shift | Fraction at clear peak | Fraction at cloudy peak |
| ------------------------- | ---------: | ----------: | ---------: | ---------------------: | ----------------------: |
| Controlled moving edge    | +1.716 mag |  +1.957 mag |  −58.38 ms |                 40.92% |                  96.03% |
| Broken clouds, seed 126   | +1.716 mag |  +2.426 mag |  −72.72 ms |                 29.08% |                  68.62% |
| Same weather, finer sweep | +1.716 mag |  +2.426 mag |  −72.59 ms |                 29.08% |                  68.55% |

The [controlled edge](../tools/visual/clouds/measurements.test.ts) is a separate flat layer at 1,500 m with a 120 m transition drifting east at 10 m/s. During the streak, the sightline travels about 423 m across it while the wind moves about 5 m. A single transmission reading at the old peak misses the earlier maximum.

The [measurement](../tools/visual/clouds/measurements.ts) uses actual range, direction and UTC at 0.5 ms intervals, with 320 low layer samples per ray and independent refinement around the brightest clear and cloudy instants. The finer check uses 0.2 ms and 640 samples. Short openings between opaque endpoints are included in the sweep. Gaps narrower than the sampling interval can be missed. The worker reports no measurable peak if terrain hides the flight or the cloud fraction transmitted stays below 10⁻⁸. Reported UTC shows completed milliseconds. The shift uses the unrounded times.

These values describe **direct received light**. They leave the original emission, flight dynamics and random draws intact. The diagnostic excludes display gain, exposure, creative air multipliers and changes to the observer’s sensitivity. Estimating a sighting requires separate validation of the cloudy background.

### Compare two nights

Select Rural night and City glow. They use the same weather with different artificial lighting. Try **Air** to isolate sunlight and moonlight. Under **Readings**, choose **Read sky at center**. A snapshot shows cloud transmission on the central ray independently of terrain. The sky estimate samples 1,536 directions of equal solid angle, excludes those hidden by the current landscape, and counts the remaining directions with combined cloud optical depth greater than 0.1. This is an optical proxy. It can differ considerably from the horizontal coverage slider, and overlapping layers count once.

## How the simulation works

- [Weather state](../src/simulation/clouds/weather.ts) uses generator revision 1. Local distances are kilometres east, up and south. Heights refer to the observer site. Angular placement uses a spherical intersection with the Phase B site radius. Layer offsets and shape changes are evaluated directly from UTC. A velocity edit preserves the current pose and changes the motion around that instant. A rewind uses the new wind throughout. Presets restore their own motion and recompute region anchors from the placement time.
- [Noise](../src/simulation/clouds/noise.ts) supplies the same ranked 512² map and periodic 64³ cellular texture to TypeScript and WebGL 2. Independent seed offsets vary the deck, spatial scale and evolution. Wrap texture offsets in double precision before uploading them. The weather stream never consumes meteor draws.
- [Cloud density](../src/simulation/clouds/field.ts) combines regional distribution, formation size, changing vertical profiles, billows and edge detail. Cumulus, stratocumulus and stratus occupy the lower volume. Cirrus and cirrostratus use a curved upper sheet. Approaching front modifies the regional mask. Storm clouds adds vertical structure and optical thickness. Neither preset creates precipitation or lightning.
- Coverage controls the average unmodified horizontal mask. The [area check](../tools/visual/clouds/benchmark.ts) measures seven targets for each family, with four seeds and 65,536 samples per target. The largest deviation was 0.69 percentage points after rounding up. Local edits, vertical structure and the advancing front can change the resulting amount.
- Integrate density along the intervening chord, stopping at the source. The depth control scales a nominal vertical column. Evaluate the high sheet at the midpoint of its intersected interval. Direct fractions multiply across layers. Only the [display pass](../src/renderer/clouds/light.frag.glsl) uses spatial jitter and reduced resolution. A quality change leaves CPU measurements untouched.
- [Cloud lighting](../src/renderer/clouds/index.ts) borrows Phase B's incident and indirect light tables, including the planetary shadow. It estimates low layer self shading, sunlight and moonlight through the high sheet, urban glow, aurora and flashes. The [composite](../src/renderer/clouds/composite.frag.glsl) retains an estimate of foreground air, uses sharper attenuation for bright features, and combines contributions in linear display light. Keep the panorama in front. Its response is broad because it has no scene depth.
- Reference samples the same field more densely. It is a convergence comparison. Absolute scattered brightness, ice microphysics, local terrain shadows and light paths from individual fragments through clouds remain uncalibrated. The study does not change detection searches, Flight, Train or Recovery.

## Performance and limits

Short paired samples used the Apple M5 and Chromium 160 with ANGLE Metal. Each scene began from the same camera, UTC and atmosphere with the controls hidden. A 1.55 second interval counts submissions of the stellar catalog. An independent two second pass measures GPU work. Submissions and actual display refresh are different measurements. The following numbers compare the complete sky in Clear and Clouds at Standard quality. Delta columns are added GPU time in milliseconds.

| Scene            | 1280 × 800 median Δ | p95 Δ | 2560 × 1600 median Δ | p95 Δ | 2560 × 1600 whole frame GPU p95 |
| ---------------- | ------------------: | ----: | -------------------: | ----: | ------------------------------: |
| Golden hour      |                3.19 |  3.68 |                 3.25 |  3.96 |                            6.61 |
| Wind shear       |                3.32 |  3.90 |                 3.73 |  4.78 |                            7.32 |
| Last light       |                3.38 |  3.75 |                 4.01 |  4.71 |                            7.55 |
| Moonlit Geminids |                2.97 |  4.07 |                 4.61 |  5.01 |                           10.70 |
| Twin fireballs   |                2.15 |  4.23 |                 2.23 |  1.01 |                           14.04 |
| Overcast         |                1.71 |  1.96 |                 3.08 |  3.34 |                            5.63 |

All twelve cases submitted 59.9–60.0 frames/s at 1×. The longest gap was 20.7 ms. Each settled 220 ms pause had zero draws. All cases met the 7 ms added p95 target. Last light and Moonlit Geminids exceeded the 4 ms median target on the larger buffer. The difference for Last light is small relative to run variability. The initial version spent 11.02 ms on the full Golden hour frame at 1280 × 800. Reducing repeated light queries and using a smaller diffuse buffer brought this to 3.67 ms.

Light, Standard and Fine cap the longest dimension of the diffuse buffer at 420, 512 and 1152 pixels. They use up to 12, 18 and 36 volume samples. Grouping light queries at the extinction weighted mean of occupied steps preserves finer sampling of loss. Reference uses up to 80 steps, with lighting at each occupied step, at most 1280 pixels across. The Transmission view samples a separate unjittered beam. Thin edges can look softer or grainier at lower quality. Direct readings in the worker are independent of all these choices.

Standard used 7.66 and 19.38 MiB of added texture payload at the two tested sizes. The estimate includes the intermediate full size celestial frame, field textures and occupied cloud targets. It excludes driver overhead, the existing clear atmosphere and CPU buffers. The renderer releases the spare target after a split and all cloud targets in Clear. Physical phone performance remains unqualified.

At 2560 × 1600, a separate Golden hour run measured these costs. Timings can vary between passes. In particular, the higher sample reference exceeded 16.67 ms per frame on the GPU. Its submission rate cannot establish smooth presentation.

| Configuration                      | GPU median |  GPU p95 | Cloud texture payload |
| ---------------------------------- | ---------: | -------: | --------------------: |
| Light                              |    5.38 ms |  6.11 ms |             18.97 MiB |
| Standard                           |    6.14 ms |  7.62 ms |             19.38 MiB |
| Fine                               |    9.73 ms | 13.98 ms |             24.45 MiB |
| Reference                          |   18.62 ms | 26.55 ms |             25.94 MiB |
| Clouds and Reference in split view |   11.89 ms | 13.83 ms |             27.19 MiB |
| Standard at 60×                    |   11.00 ms | 14.06 ms |             19.38 MiB |
| Standard at 600×                   |   10.85 ms | 14.26 ms |             19.38 MiB |

A 60 second run at 60× traversed an hour of simulated sunset with 3,600 submissions. The 95th percentile interval was 17.7 ms, the longest gap was 19.9 ms and tracked allocations at the beginning and end agreed. This short run does not establish long term thermal behavior.

## Verification record

The [viewer checks](../tools/visual/clouds/reviewClouds.ts) compare the [TypeScript sampler](../src/simulation/clouds/field.ts) and [GPU field](../src/renderer/clouds/field.glsl). The dedicated probe checks density and unjittered direct transmission, independently of final display pixels. Cases include curved layer intersections, finite emitter distances, seams, north, zenith, grazing rays, advancing weather, manual regions and low elevation openings.

The maximum absolute transmission error across 21 uniform slab paths was 0.00000745 rounded up, within 0.001. Across 392 procedural probes the largest difference in transmission was 0.000481 and the largest density difference was 0.00410, both within 0.01. These are numerical checks of the model. They do not establish real weather or human detection accuracy.

## Reproduce the checks

```sh
npm run bench:clouds
npm test -- src/simulation/clouds tools/visual/clouds
npm run study:clouds
```

With the server running, use a second terminal and a new output folder for each attempt. To use a different port, pass `--url http://127.0.0.1:<port>/`.

```sh
npm run review:clouds -- --phase c --out release-evidence/cloud-check
npm run review:clouds -- --phase c --engine chromium --byte --out release-evidence/cloud-byte
npm run review:clouds -- --phase c --mode capture --out release-evidence/cloud-frames
npm run review:clouds -- --phase c --mode timing --out release-evidence/cloud-timing
npm run review:clouds -- --phase c --mode timing --dpr 2 --out release-evidence/cloud-retina
npm run review:clouds -- --phase c --mode stress --dpr 2 --out release-evidence/cloud-stress
```
