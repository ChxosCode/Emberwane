# Milestone 7A.1 · Visual baselines

For the first hosted release, use the [pre-Gold comparison procedure](gold/reproducibility.md#visual-comparison) and [desktop measurements](gold/pre-gold/measurements.csv). They include the corrected Mountain Valley trees. The 7-series captures and example comparison commands below document earlier stages of development.

Use this set to compare the same sky before and after changes to meteor optics, landscapes or lighting. The [scene definitions](../tools/visual/scenes.ts) fix the subjects and camera. The [desktop reference](visual-7a1.csv) preserves the first measurements and SHA-256 hashes in the repository. A capture run produces lossless images, short real-time videos and machine-readable settings locally.

The [7G.2 desktop baseline](visual-7g2.csv) covers the painted panoramas. The optional `--landscapes` set adds two daylight checks to the landscape review without changing the 15 reference scenes.

The [7D desktop baseline](visual-7d.csv) uses the full-turn valley and refined prairie. Older PNG hashes include the prior terrain. Compare revisions with the same event, UTC and camera.

The [7B.1 desktop control](visual-7b1.csv) uses corrected terrain visibility and 3.5% glare. The [7B.2 baseline](visual-7b2.csv) retains the same visibility correction with [1% head glare and 3.5% train glare](meteor-glare.md). The [change record](terrain-visibility.md) explains the four intentional differences from 7A.1 to 7B.1. For the design goals and comparisons with real observations, see [7A.2 visual direction](visual-direction.md) and [the reference collection](visual-references.md).

## Capture

From the repository root, use the project Node version and install dependencies with `npm ci` if needed. The runner uses the same Chromium headless shell as the browser tests. Install it once with `npx playwright install chromium --only-shell`.

```sh
npm run baseline -- --list
npm run baseline
```

The command builds into a temporary folder, starts a loopback Vite preview, opens a fresh Chromium context per scene and prints the output location. There is no need to start a development server. The ordinary production build excludes the capture page. The default destination is a new timestamped subdirectory of `visual-baselines/`, ignored by Git and Prettier. Allow about 70 MiB for a complete desktop run. Only a completed run has a `manifest.json`. Keep the output folders you want to compare.

```sh
# Reproduce the complete desktop measurements in a new directory.
npm run baseline -- --stills --out visual-baselines/desktop-review
diff -u docs/visual-7b2.csv visual-baselines/desktop-review/measurements.csv

# Capture the opening and two similarly bright meteors at different angular speeds.
npm run baseline -- --scenes V02,V03,V05

# Check the Moon and the southern horizon on a compact display.
npm run baseline -- --scenes V06,V07 --profile portrait --stills
```

Use a fresh path with `--out`. Existing directories are protected. `--scenes` takes comma-separated IDs. `--stills` skips both video and the separate timing pass. Otherwise a subset includes each selected scene's available movie and the same opening timing pass. `--profile` accepts one of the following presets.

| Profile           | CSS viewport | DPR | Capture dimensions |
| ----------------- | ------------ | --- | ------------------ |
| desktop (default) | 1280 × 800   | 1   | 1280 × 800         |
| retina            | 1280 × 800   | 2   | 2560 × 1600        |
| portrait          | 390 × 844    | 2   | 780 × 1688         |
| landscape         | 844 × 390    | 2   | 1688 × 780         |

Portrait and landscape use a touch-capable Chromium viewport. The performance figures still describe the host computer. Keep profiles separate. Pixel footprints and automatic landscape texture quality can change with resolution and input type.

## What to look at

Start with the WebM clips at 1× and avoid prompting yourself with a cursor or marker. Then inspect the full-size primary PNGs, the frames either side of peak and the corresponding `-sky.png` controls. A plus or minus suffix gives the offset from the primary image in simulation milliseconds. The primary time for V10 is one minute after the physical flight end. The UTC in the manifest preserves fractional milliseconds for the numerical solutions.

The standard observation uses Chicago's coordinates, December 14, 2026, dark rural conditions, extinction 0.20 mag per air mass, shower seed 837294, observer seed 1 and a 0.2 mg cutoff. The full-canvas view has no instrument markers, camera tracking or inspector deck. All scenes use Natural stars, twinkling, planets, Milky Way, Classic meteor color, Refined optics and the 50 ms Observation shutter. Enhanced is off except for V10. V06 uses December 14, 2024. V14 uses July 14, 2026 at 30° S, 70° W, 1800 m. Camera angles below are azimuth, elevation and vertical field of view in degrees.

| ID  | Subject and timing (UTC)                | Camera              | Review                                                                                       |
| --- | --------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| V01 | Quiet winter sky, 08:01:27.462          | 349 / 45 / 72       | Stellar hierarchy. This frame should match the V02 sky control.                              |
| V02 | Opening Geminid, 08:01:27.462           | 349 / 45 / 72       | Fourteen samples at +7.100 to +7.720 s of Watch Geminids. Check head, motion and short wake. |
| V03 | Faint Geminid, 08:01:04.196             | 350 / 49 / 72       | +4.49 mag at 12.9°/s. Compare V05.                                                           |
| V04 | Fast crossing, 09:45:49.035             | 120 / 54 / 72       | −0.22 mag at 15.7°/s. Includes ±200 ms.                                                      |
| V05 | Near radiant, 08:03:04.293              | 205 / 79 / 72       | +4.41 mag at 0.94°/s. Similar brightness to V03 with little movement.                        |
| V06 | Moonlit Geminid, 08:06:07.991           | 261 / 40 / 42       | Replay with Moonlight disabled at the same instant.                                          |
| V07 | Low southern Geminid, 08:03:48.871      | 180.28 / 12.44 / 40 | Compare Open Prairie and the same view behind Mountain Valley's trees.                       |
| V08 | 1 kg Thermal experiment, peak           | 349 / 36 / 72       | Physical illumination on sky and landscape at −200, 0 and +100 ms.                           |
| V09 | Eight equal fragments, trial peak       | 349 / 45 / 18       | Breakup at +1.15 s from entry. Check the same trajectory at ±25 ms.                          |
| V10 | Erosion and persistent train, end +60 s | 349 / 45 / 12       | Synthetic winds, 40× presentation. Compare ages 30, 60 and 120 s.                            |
| V11 | Open Prairie, 08:03:48.871              | 180 / 8 / 72        | Quiet terrain and horizon.                                                                   |
| V12 | Mountain Valley, 08:03:48.871           | 180 / 8 / 72        | Same sky and camera as V11.                                                                  |
| V13 | Mountain Valley at dawn, 12:54:00       | 120 / 14 / 72       | Also 0° and 240°. Check the repeated terrain against the changing sky.                       |
| V14 | Galactic center, 00:00:00               | 100 / 51 / 72       | Subtle Milky Way structure in the southern sky.                                              |
| V15 | Same 1 kg experiment as V08             | 180 / 4 / 36        | Look away from the source. Check the flash on the ridge and in the air.                      |

V02–V07 resolve real IDs from the simulated Empirical stream. V08–V10 and V15 reuse the opening particle through the existing inspection examples, worker solutions and experiment controls. The 1 kg trial, breakup and wind parameters describe hypothetical experiments. V08 and V15 explicitly enable both the sky and terrain response. The train uses the application's enhanced train example. Frame selection for a trial follows its calculated peak or end. Check `settings.targetMs` and the physical settings when comparing different builds.

## What the numbers mean

- **manifest.json** records the platform, Chromium and Node versions, viewport, renderer and floating-point capability, recipe, actual settings, UTC, surface revisions, camera, motion, obstruction and image data. Each image overrides the recipe's base Moonlight, view and landscape settings where applicable. Video entries include the requested UTC interval, wall duration and playback frame count.
- **measurements.csv** gives one row per primary or supporting image, including hashes of that PNG and its paired sky control. An empty measurement means it does not apply or the threshold was never reached. A zero count means a comparison ran and found no qualifying pixels.
- **Sampling** uses the final composited screenshot. For V02–V07, a square centered in the frame spans 40% of the display height to reduce contamination from unrelated meteors elsewhere in the sky. All other scenes use the whole frame. The CSV records the region in device pixels from the upper left. Bounds and centroids in the manifest are relative to that region.
- **Brightness** uses 8-bit screen codes with weights 0.2126 R, 0.7152 G and 0.0722 B. Clipped means any RGB channel reaches 255. White means all three do. For each meteor image the runner disables the flight layer and repeats the same time, view, atmosphere and terrain. It checks the paired metadata before measuring.
- **Difference** counts pixels brightened by at least 10 and 50 levels. The +10 set defines the inclusive bounding box, centroid and major/minor RMS spread. These pixel statistics include all overlapping light, glare and any environmental flash in the measured region. They cannot establish physical meteor size, radiance or human visibility. The independent `blocked` value records the scientific line of sight to an active Empirical head.
- **Motion** uses silent VP9 WebM recordings of actual 1× canvas playback for V02 (3.6 s), V04 (2.7 s) and V08 (1.9 s). Each clip is decoded to check playback, dimensions and duration. Encoding can change dark tones and skip frames. Use the lossless samples for measurements.
- **Timing** runs separately in the regular application without recording, screenshot readback or a mocked clock. It checks the opening UTC, pauses, hides controls, disables flights for the quiet interval and restores flights at +5.2 s. It records both animation callbacks and actual 8,870-star catalog submissions. Meteor draw counts include other active flights. The timing pass measures browser submission cadence, with no claim about completed GPU frames or sustained thermal performance.

## First desktop run

Chromium 160.0.8195.19, Apple M5, ANGLE Metal, floating-point accumulation, Node 26.13.1. The full run produced 42 sampled images, 35 sky controls and three clips. All 77 PNG hashes and all sampled measurements matched a separate stills-only run. V02 matched a direct capture from the normal application with controls hidden. Browser, driver, platform, device scale and color management can all affect the results. Compare like-for-like runs and inspect differences before updating a reference. The CSV is a historical record, never an automatic pass threshold across machines.

| Measurement              | Result                                                                      |
| ------------------------ | --------------------------------------------------------------------------- |
| V02 primary footprint    | 627 pixels at +10, 77 at +50, 9 pure white, 28 × 32 px bounds               |
| V02 +138 ms              | 47 pixels at +10, 4 × 14 px bounds. At +258 ms the control and image match. |
| V06 Moonlight on / off   | 101 / 385 pixels at +10                                                     |
| V07 prairie / valley     | 1,006 / 77 pixels at +10. The valley blocks the ray, with 0 pixels at +50.  |
| V15 peak                 | 452,773 pixels at +10 with the meteor outside the camera field              |
| Paused over 20 callbacks | 0 catalog and 0 meteor draws                                                |
| Quiet, +1 to +5 s        | 60.0 catalog submissions/s, 18.1 ms p95, 21.3 ms maximum interval           |
| Opening, +7 to +8 s      | 60.2 catalog submissions/s, 19.4 ms p95, 20.0 ms maximum interval           |

The V07 residual is worth revisiting when evaluating the optics. The [scientific mask](landscapes.md) tests a ray, while the [display](appearance-rendering.md) composites filtered terrain over a spread of light. Keep the blocked comparison even if the two images later become identical. No mask or rendering changes are part of this baseline.

Use `npm test -- tools/visual` for fixture and measurement tests. The [numerical appearance study](appearance-validation.md) independently verifies the underlying integration and optics.
