# Observing a numerical Geminid sky

For a standalone walkthrough, open **Help → All guides** or read the [Observation visitor guide](guides/observation.md).

## Find your first meteor

Watch near the center for the first seven seconds. After the streak fades, **Watch again** restores the camera and starts playback at 1× three seconds before light begins. **Inspect** pauses the featured Geminid at its Empirical emission peak. Both actions remain in **Sky → Meteors → Meteor activity** if you miss the prompt. **Rewind 10 seconds** is a relative step that keeps your current direction.

**Explore → Watch Geminids** starts the Chicago sky at 08:01:20 UTC on December 14, 2026. Face north for the next few seconds. The meteor comes from the same seeded population as a custom observation. **Explore → Inspect a Geminid** opens the same particle using Thermal, while **Explore a fireball** replaces its mass with a hypothetical 1 kg. **Follow a persistent train** models atmospheric emission after erosion. Choose **Leave example** to restore your earlier view.

Open **Observation settings** from the observation title, **Explore → Custom observation** or **M**. The examples below use Geminids. Follow the [Perseid guide](perseids/observing.md) for the August sky.

- Choose a shower, location and UTC start. **Use peak date** changes only the date in the selected year. **Use Chicago preset** sets the site to Chicago and the draft start to 08:00 UTC on December 14, 2026 for Geminids or August 13, 2026 for Perseids.
- Check **Meteor activity**. When streaks are off, choose **Enable flights** in the preview. Entry markers indicate modeled crossings at 120 km. Turn both layers off for a sky-only view.
- Scroll to **Landscape**, **Sky conditions**, **Advanced shower settings** (seed and mass cutoff) and **Display**. These choices apply to the new sky. For live adjustments, open **Sky** and choose a subject.
- Check the preview. Open **Details** if space is limited. Activity compares the unfiltered incoming rate with the modeled peak. Even near the peak, daylight, a low radiant or bright moonlight can limit visibility. A different UTC time or location can help. Out-of-season and daylight observations are valid.

**Restart observation** returns to the configured UTC at 1× even if the fields are unchanged. It preserves zoom and play or pause, and clears featured replay. During an example, **Start custom observation** uses the visible settings and ends the visit. From the direct demo, choose **Start observation**. Cancel a saved-work warning to continue editing, or close settings to return to the previous sky.

From **Sky → Meteors → Meteor activity → Local entries**, **Find a meteor** searches the current minute and up to ten adjacent minutes for the next all-sky sighting by the simulated reference observer. The search starts from the current simulation time, including when the camera faces another direction. It opens the selected flight paused at best contrast in the reference field. **Cancel search** stops the search. **Last meteor** recalls the most recent qualifying event in your view, which may be a faint neighbor of the one you noticed.

In the opening minute, **08:01:20–08:02:20 UTC**, Open Prairie and the original Empirical settings give 24 local atmospheric entries and 73 all-sky candidates. Distant flights count in **All sky** even when they entered outside the local region. The north-facing **Fixed reference field** shows 1.42 **Expected detections** and one **Simulated detection**. These figures describe the same minute from different perspectives.

- Expected detections add the probabilities of noticing each flight within the fixed field. The observer watches 50° above the horizon with a field radius of 52.5°. Turning or zooming the camera leaves that field unchanged.
- Diamonds identify individual detections for one simulated observer. Change the **Observer seed** under **Sky conditions** to repeat the observation with a different set of detection draws. Changing the **Simulation seed** generates a different population of meteors.
- For comparison, **Use Chicago preset** starts at **08:00 UTC**. With the same Empirical settings its first minute has 63 candidates, 1.28 expected detections and zero simulated detections. **Brightest received** finds a +1.73 mag meteor outside the reference field.

## Comparing the same shower

Pause playback, press **M**, select **Geminids** and choose **Use Chicago preset**. Enable **Show Geminid flights**, select a **Sky model** and choose **Restart observation**. Changing the model in the activity panel beside playback preserves the exact UTC while paused, along with pointing, field of view, incoming particles and observing conditions. The initial model is Empirical, calibrated against observations. Classical and Thermal are experimental numerical comparisons.

| Sky model                    | Flight behavior                                                                |
| ---------------------------- | ------------------------------------------------------------------------------ |
| [Empirical](flight-model.md) | Constant-speed paths with observationally informed pulse shapes and magnitudes |
| [Classical](entry.md)        | Drag and mass loss governed by an effective ablation coefficient               |
| [Thermal](thermal.md)        | Drag, surface heating, radiation and evaporative mass loss                     |

The numerical models use a single shrinking body with the [selected material](materials.md) (3D reference defaults to 2,000 kg/m³), luminous efficiency 0.7% and a zero point of 1,210 W. They share the standard density profile and stay independent of the selected camera, foreground, local observing conditions and Natural or Enhanced display gain. The assumptions are provisional. In particular the [measured comparison](observed-thermal.md) shows excessive pulse widths and late peaks in faint video Geminids. The [paired study](population.md) measures differences without retuning the flux to a desired hourly rate.

### Reproduce a bright event

1. Use **Thermal** with **3D reference** at Chicago on December 14, 2026, starting at **08:00:00 UTC**, seed **837294**, minimum mass **0.2 mg** and default observing conditions. Open the activity panel beside playback.
2. Choose **All sky**. With Open Prairie the terrain-masked first minute has 61 candidates, 1.36 expected detections and zero simulated detections. Select **Sighting**. The simulator searches into the second minute and opens a familiar 110.73 mg entry at 08:01:27.715 UTC, the best contrast in the reference field. The first report and adjacent-minute search can each take several seconds.
3. Turn on **Compare** and select Thermal’s **Emission peak**. At 08:01:27.711 UTC it emits about 1,480 W at 79.32 km, while Classical emits about 609 W and the Empirical head has already ended. Select **Enhanced** for 40× display gain. Physical readings and detection estimates stay unchanged. Switch individual models at fixed UTC. The **Sky** label identifies the original observation model. Changed thermal conventions and experiments apply only to the selected flight.
4. **Continue from here** keeps the inspected UTC and direction, restores observation zoom and pauses under the original sky model. Press **I** to inspect the recovered head. **Back to observation** restores the parked observation including its clock and play state. For a quicker route straight to this particle, start at **08:01:26** and choose **Local entries → Inspect flight**.

### Timing and readiness

Numerical observation runs at 0.01× through 1×. At faster speeds **Time navigation** advances the sky clock, stars and entry markers while suspending the numerical meteor layer and sighting calculations. Pause at any speed or slow to 1× to restore the requested exposure. Empirical flights continue at all playback speeds, with reports available while paused or at up to 60×. In [mixed observations](authored-meteors.md#combined-observation-in-9c4) these reports include scheduled authored flights while their light is hidden above 1×. The generated model never overrides a prepared Thermal experiment.

While **Preparing thermal sky** or **Preparing classical sky** is visible, the requested time is held. The camera and other controls remain available. The sky background can draw while awaiting the complete exposure. The worker never fills a missing numerical page with empirical meteors. Interrupted exposures offer **Retry sky**. If no progress arrives for 30 visible seconds, **Restart sky** starts a fresh worker. Independent pending jobs are resubmitted. **Retry ranking** and **Retry sightings** repeat their respective operations. **Retry search** resumes the failed minute in the original direction, provided the navigation and settings still match. A failed or canceled calculation cannot publish partial totals. **Calculating sightings** refers to the independent minute report. Progress tracks the fraction of eligible arrivals processed, so the remaining time depends on flight complexity. Repeated percentages do not extend a stalled operation. A restarted request measures its own progress from zero. A genuine empty candidate list is shown only after completion.

Switching [landscapes](landscapes.md) retires visibility reports and cancels active searches. Requests for physical exposure windows and local geometric rankings continue with the same worker and seed.

## Two clocks for the same particle

**Local entries** groups particles by when they cross 120 km altitude, within 150 km of the point directly above your site at that altitude. Taller ticks indicate more mass. **Brightest geometric peak** compares brightness at each local flight’s emission peak, including observer distance and excluding atmospheric extinction. Sky brightness and field direction do not affect entry counts.

**All sky** assigns each particle to the half-open minute containing the selected sky model’s emission peak. Minute boundaries are relative to the configured observation start. A crossing at 08:00:59.111 in the Chicago example peaks at 08:00:59.889 with Empirical and 08:01:00.026 with Thermal. Its ID is unchanged. The report sorts by peak and entry ID, then scores each complete flight with the [reference observer](sightings.md), including portions outside that minute.

Each all-sky candidate has a nonzero detection probability somewhere along its path. Ticks mark emission peaks. The height and picker percentage represent the chance of noticing the flight when watching its best path. Selecting a tick, choosing a candidate or using **Most detectable** opens the flight at best contrast. **Brightest received** seeks maximum light reaching the site. This can work even when all received light is below the modeled detection threshold. **Sighting** seeks the best contrast in the reference field for the next positive observer draw. Changing the sky model preserves the random draw for each physical entry. Navigation remains anchored to the original sky peak while inspecting an alternate prediction. A manual time jump, a change in search inputs or closing the activity panel cancels a pending search. The × closes the panel without disabling flights or entry markers. Reopen it with the activity button beside playback.

## Execution and memory

- [Discovery](numerical-region.md) starts with regional seeded crossings. Bounds cover atmospheric exits, deceleration, long grazers and an observer who first sees a previously hidden particle. The exposure query includes the previous 180 ms of simulated light. Peak queries retain candidates whose visible part falls outside the report interval.
- [The sky engine](../src/simulation/flights/numericalSky.ts) produces [compact trajectories](numerical-motion.md) for one fixed model per worker. It retains the most recently used traces up to 96 MiB of knot buffers or 8,192 objects, plus up to 32,768 endpoint and peak records. Site, model, material profile or shower seed changes replace the worker. Mass filters and optical changes leave reusable trajectories intact. The [report service](../src/observer/skyTasks.ts) retains up to 16 completed reports keyed by time, mass threshold and conditions.
- [Worker scheduling](../src/observer/visibility.worker.ts) prioritizes the displayed second. The following second can use three turns before a waiting ranking or report receives a turn. Extra lookahead follows requested work. As playback advances, an existing request can move up in priority. Discovery yields between time blocks and within dense blocks. A single long solve or regional search may take longer than a batch. Canceling drops the remaining work. The worker retains the original knots and clones only traces absent from the browser's playback buffer. No trajectory arrays are sent with report ticks.
- [The playback buffer](../src/observer/skyBuffer.ts) indexes one-second intervals including earlier wakes. It shares trajectories across pages and prepares up to three seconds ahead while playing. Its 16 MiB history budget also drops pages beyond 12 seconds. The current and immediately following pages are kept even if they exceed the budget. Direct seeks outside coverage regenerate the required neighborhood.
- [Inspection](inspection.md) uses its own worker and a 16 MiB diagnostic cache. It calculates full measurements on demand for the selected particle only. The original sky remains active around it. The renderer replaces every exposure sample of that ID once, including the wake. Cached buffers, current pages, inspection, temporary solver allocations, regional entries, cloned messages, Vue and GPU resources all contribute to total memory. The buffer budgets do not cap process memory.

A complete page must contain one usable trajectory for each identifier. The [playback buffer](../src/observer/skyBuffer.ts) checks new traces and shared references before replacing any history. A failed neighboring page leaves the current second intact. A report checks its shower, observer conditions, terrain revision and minute. Its peak determines the reporting minute. Other sighting times can fall outside that minute but must lie within the same flight.

## Benchmarks and verification

For the experimental Perseids, see the [8B.4 benchmark and replay guide](perseids/numerical-sky.md). The commands below reproduce the Geminid baseline.

Run from the project root.

```sh
npm run bench:runtime -- --cycles=3
npm run bench:numerical-sky
npm run bench:numerical-sky -- --seconds=70
npm run bench:numerical-sky -- --classical --chicago
npm run bench:population
npm run check
npm run test:e2e -- --workers=1
```

The [numerical sky benchmark](../src/simulation/flights/numericalSky.bench.ts) samples 60 exposures per simulated second, then rewinds to the first instant and requires the same integrated light. The following reference run used Thermal, Node 26.13.1 on the development MacBook Air, seed 837294, 0.2 mg, 70 seconds from 08:00 UTC on December 14, 2026. Cold preparation includes the initial history. Later timings cover one second of additional sky. CPU measurements exclude worker messaging, UI, landscape and GPU rendering.

| Site          | First page | Later page p95 | Exposure p95 | CPU for 70 s | Final worker knots | Largest page |
| ------------- | ---------: | -------------: | -----------: | -----------: | -----------------: | -----------: |
| Chicago       |     451 ms |         114 ms |      1.31 ms |      10.58 s |          95.95 MiB |     5.46 MiB |
| Equator, 2° W |   2,140 ms |          61 ms |      0.74 ms |       5.67 s |          81.91 MiB |    10.59 MiB |
| Equator, 7° E |   2,037 ms |          54 ms |      0.38 ms |       3.84 s |          67.49 MiB |     7.81 MiB |

Chicago evicted 562 trajectories before rewind. The same initial exposure was recovered at all three sites. The low-radiant sites needed a longer search for earlier grazing bodies. Hardware, power mode, scene, site and simultaneous report requests affect latency. Use the [browser regression](../e2e/numerical.spec.ts) to check the actual worker and rendered pixels through turning, switching models, recall and rewind.

See [material profile studies](material-study.md) for the matching mixture checks. Pass `--profile=mixture` or `--profile=variable` to the benchmark after npm's `--`. Set `--realization=N` for an alternate material draw at fixed entry IDs.

### Browser playback check

The production build ran at 1× for 75 seconds in headless Chromium, 1280 × 800 CSS pixels at device scale 1, with the Apple M5 Metal renderer selected through ANGLE. The Chicago Thermal sky started at 08:00 UTC after initial preparation. All sky was open during playback. An independent animation-frame callback recorded 4,502 frames, median 16.7 ms and 95th percentile 16.8 ms between callbacks. The preparation notice was absent at every sampled frame. The clock reached 08:01:15 and the reference report changed from 1.36 expected and 0 seen to 1.45 expected and 1 seen. These intervals describe browser animation callbacks, not individual GPU presentations. In a separate 24-second check at the same resolution using the SwiftShader software renderer, the cadence was about 46 frames per second. Neither run establishes performance in Safari, on battery, at Retina resolution or for other hardware.
