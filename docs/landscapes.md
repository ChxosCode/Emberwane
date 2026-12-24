# Comparing landscapes in Emberwane

## See one meteor through both landscapes

Choose **Explore → Compare landscapes**. The camera faces south over Open Prairie, paused at 08:03:48.871 UTC on 14 December 2026. Switch to **Mountain Valley**. The trees hide the whole luminous flight. Switch back to **Open Prairie** to see it again. On phones the buttons read **Prairie** and **Valley**. The selected meteor and its emitted light graph stay available. Replay the event in either landscape. **Leave example** restores the previous session.

This is a seeded Empirical flight over the Chicago observation, using simulation seed 837294 and observer seed 1. The reference field faces south. The [guide](../src/observer/examples.ts) resolves entry `GEM.1.v1.837294.stream.2z03km.2.7.1` in the physical all-sky stream. The atmospheric crossing is 354.33 km from the local region's center, outside the 150 km local list. Filtering by detectability before lookup would lose it in the valley.

| Measurement                  | Open Prairie | Mountain Valley |
| ---------------------------- | -----------: | --------------: |
| Intrinsic peak UTC           | 08:03:48.876 |    08:03:48.876 |
| Brightest received magnitude |       −0.924 |        Obscured |
| Modeled chance if watching   |       96.92% |              0% |
| Reference observer           |         Seen |        Obscured |

The example opens at the best unobstructed contrast, about five milliseconds before peak emission. The meteor is then at azimuth 180.28°, altitude 12.44° and range 356.62 km. The observer's field is independent of the camera. Turning the camera does not reroll the detection.

[Phase B](clear-sky.md) retains this contrast and obstruction comparison. A change in sky color does not move the horizon mask.

## Choose or change a landscape

1. In **Observation settings**, review the thumbnail, the fraction of sky visible above the terrain and the highest obstruction. Changing **Landscape** keeps your coordinates and UTC. Starting or restarting loads the selected panorama before replacing the current observation. If loading fails, retry or return to your draft. Closing settings keeps your original sky.
2. Choose **Sky → Observation → Landscape** to change the live surroundings. In Flight, Train and Recovery use **Observing conditions**. Use **Sky brightness preset** to change the atmospheric background independently. During observation, find it in **Sky → Atmosphere → Sky conditions**.
3. Open **Landscape details**. Tap the profile or focus its slider and use the arrow keys to turn toward a bearing. The profile shows the highest obstruction per bin. The simulation also checks gaps below that outline.
4. In either landscape, choose **Landscape quality** under **Landscape details**. The preference lasts until reload. The text underneath reports the active tier. A 4K fallback preserves every observer measurement.
5. With Open Prairie selected, enable **Grass motion** under **Landscape details** to animate the nearest grass. At the low meteor's original 40° field the moving area is below the frame. Tilt down and widen the view to about 72°. [The 7F study](prairie-motion.md) shows the result at night and in daylight.
6. **Illumination → Landscape** controls the flash response. **Frame landscape** explicitly points the camera toward terrain opposite the source. The reference surface is an independent measurement plane.

Both landscapes are illustrative. The site supplies the astronomical coordinates and time. No terrain is inferred from the latitude or longitude. The default astronomical observation and fictional demo both start on **Open Prairie**.

| Action                                 | Result                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Live change                            | Hold the displayed time while loading, then resume if previously playing. Preserve the camera and field of view. |
| Back to observation / View example sky | Restore the landscape, time and camera parked before inspection.                                                 |
| Continue from here                     | Keep the current terrain and inspected time. Resume observation paused.                                          |
| Back to flight                         | Keep the landscape selected during Train or Recovery.                                                            |
| Switch A/B, reset or restore a meteor  | Both slots use the active landscape. Experiment records are independent of the terrain.                          |
| Leave example                          | Restore the prior landscape, settings and saved experiment.                                                      |
| Failed or interrupted load             | Keep the last working sky. Retry the requested change or cancel it.                                              |

A switch asks what **the same event** would have looked like through the new terrain throughout its history. Direct light, sighting probabilities, visible train samples, stars and earlier Recovery exposure can change. A blocked target stays selected. Sky scattering can survive an obstruction, and terrain near the observer does not establish shadows on distant slopes.

## How the comparison works

The [registry](../src/landscapes/registry.ts) and [asset sources](../src/renderer/skyAssets.ts) describe the visual assets and obstruction revisions. Ground framing, illumination assumptions and north orientation are separate from the astronomical site. The world azimuth at image center is 0° for both landscapes. Each landscape covers a full turn. The valley spans −54° to +36° and the prairie spans −56° to +16°. See [production and texture budgets](panorama-production.md).

| Scientific mask | Dimensions | Open hemisphere | Highest obstruction | Packed bytes |
| --------------- | ---------: | --------------: | ------------------: | -----------: |
| Mountain Valley | 8192 × 816 |          91.90% |              26.74° |      835,584 |
| Open Prairie    | 8192 × 364 |          97.07% |               7.12° |      372,736 |

The [mask reader](../src/observer/terrain.ts) converts alpha of at least 128 to an opaque bit. Display filtering can soften the same silhouette. All devices query the same canonical mask. Open area integrates the difference of the sines of each blocked interval's elevation bounds over azimuth. A large open fraction does not guarantee high meteor counts in a particular field.

The [switch controller](../src/observer/useLandscape.ts) rejects obsolete loads, validates the mask, and commits a successfully uploaded texture. Terrain changes retire old sighting requests and reports. The [shared worker](../src/observer/visibility.worker.ts) retains trajectory computations and local geometric rankings. The graphics lifecycle retains the active source for context restoration. The private **Clear Horizon** control used by tests has no above-horizon obstruction.

## Visibility refinement and reproducibility

Changing the silhouette can change the report even though the underlying entries and physical trajectories are identical. In the Chicago 08:00 UTC minute on December 14, 2026 with default conditions, seed 837294 and the 0.2 mg cutoff, Open Prairie gives 63 Empirical candidates and 1.28 expected reference sightings. Thermal gives 61 and 1.36. Mountain Valley gives 60 and 1.27 for Empirical, 58 and 1.31 for Thermal. Both landscapes report zero seen. The archived valley gave 59 in each model, with 1.28 and 1.36 expected respectively.

The [terrain boundary search](../src/landscapes/obstruction.ts) checks potentially mixed angular regions on each straight segment, using column bounds to skip open and solid regions. It subdivides uncertain intervals down to 0.01 ms and probes both sides of a change in visibility. The [sighting model](sightings.md) continues to derive a single chance from best contrast. This method improves the numerical search. It does not calibrate human perception through momentary gaps in foliage.

For the [archived valley mask](../src/landscapes/fixtures/ridgeline-v1.png) and the event entering at 08:34:28.624 UTC, the former search found a best received magnitude of +5.017 and a chance of 4.21%. A later opening near 08:34:29.540 UTC produces +0.267 and 86.08% under the same perception model. The refined assessment agrees with the 0.01 ms reference to within 0.001 magnitude for this flight. Sub-resolution features and field boundaries remain approximations.

In obstruction revision 4, a 52 ms opening near 08:43:34.335 UTC raises the calculated probability for `GEM.1.v1.837294.stream.2z03r9.13.4.0` from about 0.03% with the coarse search to 8.18%. The intrinsic peak falls behind a branch. A 0.01 ms sweep agrees on the best time to within 0.01 ms.

Run `npm run bench:landscapes` to compare 91,659 identical Empirical flights for Chicago, 08:00–09:00 UTC on 14 December 2026, with the above seeds, default atmosphere, 0.2 mg cutoff and south-facing field.

| Case                             | All-sky candidates | Expected in field | Seen in field |
| -------------------------------- | -----------------: | ----------------: | ------------: |
| Clear Horizon                    |              3,828 |             88.33 |            93 |
| Mountain Valley, previous search |              3,638 |             81.65 |            89 |
| Mountain Valley, refined         |              3,640 |             82.00 |            90 |
| Open Prairie, refined            |              3,804 |             87.75 |            93 |

The refined valley search recovered two additional positive candidates found in a 1 ms check. Counts refer to one simulated hour. They are not universal rates. [Projection tests](../src/landscapes/obstruction.test.ts) and [browser checks](../e2e/landscape-replay.spec.ts) also cover masks at seams, partial flight visibility, comparable views, resuming playback, failed downloads and graphics restoration.

Both masks recovered every positive case in the 1 ms check of 3,828 clear-horizon candidates. The largest brightness deficit was 0.000072 magnitude.

## Additional replay checks

Use these comparisons to distinguish a visibility change from a change to the physical solution.

1. In **Compare landscapes**, start on Open Prairie, jump to the **Thermal** peak, then select **After flight → Study recovery**. Jump to **+5s**. At this time the flash has ended. Switching to Mountain Valley still changes the earlier exposure integrated by the observer. In the default study the integrated exposure changes, and the original target is blocked. Returning to Open Prairie restores its margin and star counts.
2. Return to Flight and choose **After flight → Simulate persistent train**. At **+1:00**, the southern trees in the valley obscure the entire train. Switching back restores the received light. The train age, wind settings and intrinsic curves stay fixed.
3. Choose **Explore a fireball**. At 08:01:28.297 UTC, the hypothetical 1 kg meteor is high enough for both landscapes to receive the same direct beam. **Illumination → Sky** reads 11.44 MW emitted and 8,728 µlx on a horizontal surface in either landscape. Under **Landscape**, enable **Sky + landscape** and use **Frame landscape**. Comparing with **Sky only** reveals the distinct terrain response to an off-camera source.

The [switch tests](../src/observer/useLandscape.test.ts) cover superseded requests and resource cleanup. [Browser controls](../e2e/landscape-controls.spec.ts) cover staging, the profile and compact layouts. [Renderer tests](../e2e/prairie-rendering.spec.ts) inject a failed texture allocation and exercise repeated round trips.
