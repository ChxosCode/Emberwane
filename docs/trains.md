# Following a Geminid train

For a standalone walkthrough, open **Help → All guides** or read the [Train visitor guide](guides/train.md).

A meteor can leave glowing gas along part of its path. A train can stay in view after the meteor, individual fragments and the camera's short exposure have all ended. This experiment lets you change how that gas moves and emits light. It operates on one selected Thermal solution, including its descendants.

Enter whole eastward and northward speeds from −100 to 100 m/s. Invalid drafts keep the previous wind until corrected. Choose **Restore value** or press Escape to revert an invalid draft. **End experiment** asks before discarding edited train settings. **Back to flight** retains them.

## Compact controls and readings

Tap **Train settings** to edit wind, deposits and light. Fold the heading to see the timeline or reopen it to resume the same tab. **More** offers age jumps, replay, speed and loop controls on small screens. **Back to flight** leaves the train study.

Use **Help → Current view** to capture both light measurements and mean drift. If no measured position is available, drift is unavailable. Even a source above zero can be too faint to contribute to the received signal.

Open **Chart readings** for the afterglow and persistent source values at the cursor. The solid line shows afterglow and the dashed line shows persistent light. **Source light · relative** describes the light produced by the train. **Received light · relative** in **Data** accounts for distance, atmospheric extinction and terrain. Try increasing extinction while paused. The received light dims while the source readings stay fixed.

## Reproduce the Chicago example

Choose **Explore → Follow a persistent train** to start at one minute after the flight. This example uses continuous erosion, synthetic winds and relative light with **Enhanced** enabled. Use **Leave example** to restore your previous observation. To set up the same experiment manually, follow these steps.

1. Pause Emberwane, press **M**, select **Geminids** and choose **Use Chicago preset**. Keep 14 December 2026, set **Start time (UTC)** to **08:01:26** and enable **Show Geminid flights**.
2. Select **Thermal**, **3D reference** and **Breakup → Continuous erosion**. Check the default seed 837294 and minimum mass 0.2 mg in **Advanced shower settings**, then choose **Restart observation**.
3. In **Local entries**, choose **Inspect flight**. On a narrow screen, expand **Geminids** first. The entry at 08:01:26.533 UTC has an initial mass of 110.734 mg.
4. Choose **After flight → Simulate persistent train**. On compact screens, open **Tools** first. The camera frames the train one minute after the last branch finishes. On small screens tap **Train settings** to open the controls. The header identifies the model and shower. The first **Wind** row gives the east and north components at 95 km in m/s.
5. Choose **+2m**, **Fit** and **Enhanced**. The bend near the top comes from the change in wind direction across the layer. **Path** adds the original trajectory. Choose **Fixed** in the camera selector to keep the stars and the moving gas in the same field of view as you switch between **Still**, **East** and **Shear** at this UTC.

Try the same entry with **Breakup → Disabled**. The intact solution releases about 14.31 mg in the 85–95 km band. Erosion releases about 59.79 mg there. The two cases have the same arrival and different histories of evaporation. A different mass cutoff, seed, starting time, material or selected trial can change what you see.

## What changes the result

| Control              | Interpretation                                                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wind                 | **Still** removes motion. **East** sets all three layers to 30 m/s eastward. **Shear** varies the winds with altitude. Edit either component at 85, 90 or 95 km, then press Enter or leave the field. Negative is west or south.                                         |
| Diffusion            | Initial σ sets the starting transverse width. Diffusivity controls how quickly the gas spreads. Try 0 and 500 m²/s at the same time. The peak surface brightness changes while integrated light is conserved.                                                            |
| Deposits             | The bars show the full flight's vapor in 2 km intervals from 70 to 110 km. The tinted band marks the fixed 85–95 km inventory. The curve shows the adjustable altitude response. Center and spread affect both light channels.                                           |
| Light                | Afterglow scales the fast response to energy loss. Persistent scales delayed emission from metals. The ozone proxy scales only delayed emission. Rise and decay times shape the curves. Set both amplitudes to zero to compare with the same empty sky after the flight. |
| Data                 | Inspect the amount vaporized up to this UTC, received light, estimated peak per square degree, source heights, length, angular span, drift and width. A desktop view also shows the live measures beside the sky.                                                        |
| Observing conditions | Extinction changes received light. Moonlight, daylight and the local sky change contrast. Terrain can hide part or all of the train. The reference observer continues to count meteor sightings only.                                                                    |

**Enhanced** applies 40× display gain. Source light, received light and reference detection statistics stay unchanged. The responsive layer, synthetic winds, reaction weights and time constants are experimental. The chart gives relative intrinsic light at a common reference distance, with both curves on one linear scale normalized to the larger peak in the plotted interval. Compare numerical values when changing parameters. An extremely faint positive signal can lie below display precision.

The central 98% of the received light along the original ray defines the measured source layer and path length. The angular span is a diameter centered on the light centroid, including a three-σ margin. Mean drift, RMS width and centroid use all received light. The brightest point estimates the peak by sampling overlapping profiles. See the [physics and conventions](train-physics.md) for definitions and limits.

## Time, camera and scope

- **Emission peak** jumps to the maximum emitted optical power of the whole meteor. **End** is the physical end of its last branch, at zero on the chart. Individual deposits age from their own release times. The head's last shutter samples can remain visible briefly after zero. Negative times are during flight.
- Drag the chart to pause and seek. **First 30 s** magnifies the transition from rapid afterglow to slower light. If the cursor is outside this interval, the button takes it to zero and briefly identifies the jump beside the time. Seeking beyond 30 seconds restores the 15-minute view. The transport buttons and **J / L** move one second in the short view and ten seconds in the full view. **Alt** selects one second and **Shift** one minute.
- **Play** runs at 1× through 120×. Above 1× the selected event plays against the rotating sky while unrelated meteors are suspended. Pausing or returning to 1× requests the background flights at the new UTC. **Loop** includes the incoming meteor and all 15 minutes after it. The endpoint limits the preview. It has no bearing on the measured lifetimes of real trains.
- **Centroid** follows the center of received light. **Brightest** tracks the estimated brightest patch. Dragging the sky or using arrow keys releases tracking. **Fit** or **R** reframes the current distribution. Following keeps the magnification fixed as the gas expands, so fit again after a large time jump. The desktop ruler indicates the angular scale near the center.
- **Back to flight** or **D** returns to the detailed graph, restoring the flight view and speed, paused. From within the short flight interval the UTC carries over. From later times the previous flight cursor is restored. The train stays enabled for this entry. Reopen it at the previous offset. **End experiment** returns to the graph and discards train settings. **Reset** restores only atmospheric defaults.
- The same entry can be examined under **Thermal** or a thermal **Experiment**. Empirical and Classical lack the necessary inventory. **Use Thermal** switches just the selected entry. Selecting one fragment for diagnosis leaves every branch in the train. Changes to the composition recipe affect deposits even with classic head color. Head efficiency, immediate wake, shutter and head color controls do not supply train light.
- A different entry starts with the train disabled. [Restore last experiment](inspection.md#restore-last-experiment) recovers the prior train settings and time offset. **I** returns to the current sky. In **Other exits** or **More**, choose **Back to observation** for an ordinary sky, **View example sky** to stay in a visit or **Leave example** to restore your original sky. **Continue from here** keeps the current UTC and direction in the original sky, paused. Neither carries the experimental train into all-sky simulation.

## Verification

Run `npm run bench:trains` for the paired archive cases, Chicago histories, convergence and CPU measurements. See [validation and observations](train-validation.md) and [WebGL rendering](train-rendering.md). The measured comparison cannot establish which Geminids will produce a detectable train.

Run `npm run test:e2e -- e2e/trains.spec.ts --workers=1` for a same-camera pixel replay, a zero-light control, time navigation, a Thermal comparison over the empirical sky and a touch workflow. These checks use local Chromium.

For a performance check, we looped the Chicago erosion example at 60× with centroid tracking, Enhanced enabled and the panel open. In a production preview on an Apple M5, headless Chromium using ANGLE Metal delivered about 60 animation callbacks per second during each 30-second run. The 95th percentile callback interval was 16.7 ms at both 1280 × 800 and 2560 × 1600 drawing pixels on a 1280 × 800 CSS viewport. Both runs advanced the clock without waiting for sky calculations. These are browser callback timings for one selected event. They do not measure GPU time, simultaneous trains or performance on other devices.
