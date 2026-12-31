# Sun and Moon apparent scale study

Can the Sun and Moon remain recognizable in a wide view and still grow naturally when you zoom? This local study compares three approaches in one sky. Enhanced opens first for research. The [working application](guides/observation.md#sun-and-moon-scale) offers Enhanced (default) and Astronomical. Adaptive, split comparisons, glare controls and ruler calibration stay in the viewer.

## Try the comparison

Run `npm run study:apparent` and open [the local viewer](http://127.0.0.1:5199/). It opens paused over Open Prairie at 19:00 Chicago time on 1 February 2026, with the full Moon in a 72° vertical field.

| Key | Approach     | What to watch                                                                                                                     |
| --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| A   | Astronomical | The original camera projection. Use this for angular relationships.                                                               |
| D   | Adaptive     | Seeks a fixed physical width at the chosen viewing distance, within 1–8×.                                                         |
| E   | Enhanced     | Uses a conservative display estimate at wide angles, up to 6×. Zooming brings the disk back to astronomical scale by a 10° field. |

The first study also compared **B · Moderate** and **C · Strong**, with fixed wide-field gains of 3× and 6×. Enhanced borrows their zoom behavior. The original four-way study remains in commit `a2455c0`.

1. Choose [Split](http://127.0.0.1:5199/?split) (**W**). Adaptive is on the left and Enhanced on the right. Drag the divider across the Moon. Change the left method at the top and the right method below, or swap them. Hold **Q** for the original disk sizes. Switching keeps the camera, time and weather.
2. Press **1**, **2**, **3**, **4** for centered 72°, 32°, 10° and 2° views. On touch screens, tap the disk readout for the same buttons and all three measurements. Compare how much the Moon grows between 72° and 32° while the trees and stars move apart. Press **0** for the original time and framing.
3. Open **Display** to adjust Adaptive’s screen diagonal and eye distance. For a physical check, choose **Calibrate with a ruler** and adjust the end ticks to 20 mm using an ordinary ruler. This replaces the diagonal estimate. Repeat after moving to another display or changing browser zoom. These controls affect D and the millimeter readouts. E continues to use its automatic estimate. Settings last until reload.
4. In [High Sun](http://127.0.0.1:5199/?scene=daylight&split), compare the visible edge with the wider glow. **Reduce glare** temporarily applies a common low-glare filter to both sides so you can isolate size. Turn it off to compare each method's usual response. Never sight the real Sun to calibrate the viewer.

## Compare different skies

Select the scene title or use **[** and **]**. Links support `scene`, `mode`, `left` and `split`, for example [Astronomical beside Enhanced at open sunset](http://127.0.0.1:5199/?scene=horizon&left=astronomical&mode=enhanced&split).

| Scene                           | What to look for                                                              |
| ------------------------------- | ----------------------------------------------------------------------------- |
| Full Moon (`prairie`)           | Compare the disk against the distant trees. Try a phone in both orientations. |
| Crescent and Venus (`crescent`) | Compare the illuminated sliver and the remaining gap to Venus.                |
| Valley moonrise (`rise`)        | Replay the Moon clearing the ridge. Does the change in scale draw attention?  |
| Passing clouds (`clouds`)       | Watch the same prairie Moon disappear behind a low cloud layer.               |
| Ridge sunset (`sunset`)         | Compare the Sun’s edge against an uneven foreground.                          |
| Midnight Sun (`midnight`)       | Follow the low Sun across north through local midnight.                       |
| High Sun (`daylight`)           | Check how much of the perceived size comes from glare.                        |
| Open sunset (`horizon`)         | Compare the low Sun and crescent Moon together.                               |

**Space** plays or pauses. **R** replays the full window at its suggested speed. Scrub the clock or step with **J/L** by one second, or **Shift + J/L** by one minute. **Crossing** jumps to the first whole second when the disk center changes visibility. The landscapes are visual references, independent of the site's geographic horizon. Drag or use the arrow keys to turn, pinch or scroll to zoom, and use **F** to follow the subject. Panning releases Follow. **H** hides the controls. Tap the sky or press **H** again to return. **?** opens help. Focus the sky to use shortcuts after editing a slider or selector.

## How the scale works

The camera projects angular diameter θ at the center of a vertical field V onto a canvas of height H as `H × tan(θ/2) / tan(V/2)`. On a flat screen a distance d away, a disk of width `2 × d × tan(θ/2)` subtends that angle to the eye. Adaptive divides the second width by the first in matching units. This makes it possible to hold a fixed disk width while zooming the surrounding sky. Details reports the centered projection and the current off-axis ellipse separately, before masking and glow.

Enhanced estimates the ratio **once for the 72° field** for a given screen and canvas height. It assumes a 6.1″ phone at 40 cm, 11″ tablet at 45 cm, 13.6″ laptop at 50 cm or 27″ monitor at 60 cm. Screen dimensions in CSS pixels suggest the device class and pixel density. These are design assumptions. No sensors or user calibration are needed.

- At wide angles, the gain eases toward a 6× ceiling. A short landscape viewport can still produce a smaller Moon than portrait.
- From 72° to 10°, the logarithm of gain eases down with the logarithm of the field's half-angle tangent. Its slope stays below one, so the projected disk grows throughout a centered zoom with the sky held still. Below 10°, E and A agree.
- The extra diameter fades smoothly over six physical disk diameters of free space between the real limb and the skyline, a planet or the other disk. The fade is independent of zoom. The two disks share their separation in proportion to their radii. At 6× or less, more than half the free angular gap remains. Contact restores 1×. The terrain envelope is conservative around gaps in trees, and background stars can be covered.
- E compresses bright sky colors close to the enlarged Sun, with a warmer shoulder at lower altitudes. This fades away as the enlargement disappears. A and D retain their original glare. Each side of the split samples the same sky. No changes feed back into the clock, ephemerides, atmospheric attenuation or environmental lighting.

These treatments cannot reproduce the perspective of the entire sky on a small screen. Overlapping solar and lunar disks return to astronomical size. Eclipse rendering and event magnification remain outside this study.

## Verification and results

Run `npm test -- tools/visual/apparent` for scale math, contact sweeps, scene fixtures and renderer integration. With the viewer running, use `npm run check:apparent` for the eight-scene Chromium comparison. Add `-- --out release-evidence/apparent` to save PNGs and measurements. The viewer and browser check both accept `-- --port 5299`.

| Full Moon · projected CSS pixels |     A |     D |     E |
| -------------------------------- | ----: | ----: | ----: |
| Phone 390 × 844 · 72°            |   5.5 |  33.9 |  22.6 |
| Same phone · 32°                 |  13.8 |  33.9 |  30.8 |
| Same phone · 10°                 |  45.3 |  45.3 |  45.3 |
| Same phone · 2°                  | 227.3 | 227.3 | 227.3 |
| Phone 844 × 390 · 72°            |   2.5 |  20.2 |  15.1 |
| Laptop 1440 × 900 · 72°          |   5.8 |  25.4 |  23.1 |
| Same laptop · 32°                |  14.8 |  25.4 |  32.1 |

The opening phone image measured 6, 34 and 22 bright pixels across. Laptop spans were 6, 26 and 24. The A and D controls-hidden prairie PNGs matched the original study byte for byte on both layouts. No compared split pixel differed by more than two RGB levels from the corresponding individual capture.

The three skyline sweeps sampled 6,423 instants one second apart. At an equal requested gain of 6×, Enhanced reduced the largest single-second gain change by at least 30% in each scene versus the Adaptive guard. This measures size transitions in simulation time, independently of frame pacing.

Phone viewports are emulated. A physical check at ordinary viewing distance, including a rotation and a slow zoom, remains the important test of comfort.

## Integration

Phase C.1 uses Enhanced in the absence of a recorded choice. Either explicit preference persists independently of the sky. The app exposes the same control in Sky display, Sun and Moon details, the eclipse preview and expanded clock. Close-ups at 10° and below remain at true angular scale.

In the app, Enhanced blends the study's estimates across adjacent screen sizes. This prevents a one-pixel change in reported dimensions from abruptly switching the assumed device. The app retains slightly more radiance at the solar limb. Above 72°, the application compensates for most of the additional shrinkage with a smooth increase in gain, capped at 6×. Its slope in log tangent space stays below one, so a centered disk grows continuously as the observer zooms in. The study viewer keeps the original 72° gain beyond that angle, device classes and solar response for reproducible comparisons.

The [scale calculation](../src/observer/diskScale.ts) and [presentation controller](../src/observer/diskPresentation.ts) use the current sky, terrain and visible planet layer. The renderer, guide layout, star masks and pointer tests use the displayed radii. A visible star or comet selected through Find can temporarily limit the enlargement. This takes 220 ms, or happens immediately with reduced motion. A physical obstruction keeps its original status.

The local preference is independent of observation and workspace capture. Travel and opening previews calculate the scale for their own sky and field of view. Detached gallery photos and event thumbnails use astronomical scale. The application does not load the study controls or render an additional sky.

Use `npx playwright test e2e/disk-*.spec.ts` for the integrated paths. They cover the scale control, local storage, lunar identification and diameter, selecting Spica beside the Moon, and direct sunlight through a moving cloud. The eclipse-specific interactions are covered by [lunar eclipse checks](lunar-eclipses.md#application-checks).
