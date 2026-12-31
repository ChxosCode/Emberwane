# Sun and Moon apparent scale study

Can the Sun and Moon feel as large as they would at arm’s length while the rest of the sky stays in a wide field? This viewer compares four presentation choices in the same renderer. All four remain research options. The application, saved observations and public site retain their existing behavior.

## Try the comparison

Run `npm run study:apparent` and open [the local viewer](http://127.0.0.1:5199/). The first sky is paused over Open Prairie at 19:00 Chicago time on 1 February 2026. The vertical field is 72° and Adaptive is selected.

1. Press **A** or choose **Astronomical**. Switch back with **D**. Hold **Q** to check the original briefly. These keep the clock, weather and camera unchanged.
2. Choose **Split** (**W**) and drag the divider over the Moon. The selector changes the left side. The scale buttons change the right side. Swap to reverse the comparison. **H** hides the interface while preserving the comparison. Tap the sky or press **H** again to return.
3. Choose **Display** (the ruler icon) and set the display diagonal and eye distance. The phone, tablet, laptop and monitor presets are estimates. For a physical check, choose **Calibrate with a ruler** and adjust the distance between the end ticks to 20 mm on an ordinary ruler. This replaces the diagonal estimate. Repeat after moving to another screen or changing browser zoom. Nothing persists after reload.
4. Select the Sun or Moon **Details** readout. Compare the projected widths, change the framing to 32°, 10° or 2°, then return to the opening with **0**. If the daylight disk washes out, try **Reduce glare**. It compresses the bright sky around the Sun identically on both sides and starts off. Use only the on-screen ruler for calibration. Never aim at the real Sun.

| Shortcut | Approach     | What changes                                                                              |
| -------- | ------------ | ----------------------------------------------------------------------------------------- |
| A        | Astronomical | The original camera projection at every zoom.                                             |
| B        | Moderate     | 3× at 72° or wider, easing down to 1× at 10°.                                             |
| C        | Strong       | 6× at 72° or wider, with the same zoom transition.                                        |
| D        | Adaptive     | Aims for the physical disk width at your eye distance. It eases into limits of 1× and 8×. |

## Compare different skies

Select the scene title or use **[** and **]**. Links can also set the initial scene, mode and split, for example [a split view of the open sunset](http://127.0.0.1:5199/?scene=horizon&mode=strong&split).

| Scene                           | What to look for                                                        |
| ------------------------------- | ----------------------------------------------------------------------- |
| Full Moon (`prairie`)           | Does the Moon feel convincing above distant trees? Is it too prominent? |
| Crescent and Venus (`crescent`) | Compare the illuminated sliver and the apparent gap to Venus.           |
| Valley moonrise (`rise`)        | Watch how enlargement returns as the Moon clears the ridge.             |
| Passing clouds (`clouds`)       | Compare the prairie Moon under a moving low layer.                      |
| Ridge sunset (`sunset`)         | Compare the Sun’s edge against an uneven foreground.                    |
| Midnight Sun (`midnight`)       | Follow the low Sun across north through local midnight.                 |
| High Sun (`daylight`)           | Check how much of the perceived size comes from glare.                  |
| Open sunset (`horizon`)         | Compare the low Sun and crescent Moon together.                         |

**Space** plays or pauses. **R** replays the full window at its suggested speed. Scrub the clock or step with **J/L** by one second, or **Shift + J/L** by one minute. **Crossing** jumps to the first whole second when the disk center changes visibility. The landscapes are visual references, independent of the site's geographic horizon. Drag or use the arrow keys to turn, pinch or scroll to zoom, and use **F** to follow the subject. Panning releases Follow. **?** opens help. Focus the sky to use shortcuts after editing a slider or selector.

## Interpreting the measurements

The camera projects an angular diameter θ at the center of a vertical field V onto a canvas of height H as `H × tan(θ/2) / tan(V/2)`. On a flat screen a distance d away, a disk of width `2 × d × tan(θ/2)` subtends that angle to the eye. Adaptive divides the second width by the first in matching units. It uses CSS pixels per millimeter from the screen diagonal or ruler, independently of GPU pixel ratio. Details shows the centered projection and the off-axis ellipse separately. Both exclude masking, glow and glare.

For example, on a screen 140 mm tall at 600 mm, a 0.5° disk projects to 0.84 mm in a 72° field. The eye-distance target is 5.24 mm. A camera field of around 13.3° would match the screen's physical field. Enlarging just the two disks keeps the wider context, but changes their apparent relationship to stars and foreground objects. Adaptive can miss the target near the limits, at close encounters or away from center. It cannot make the entire wide field optically equivalent to looking through a window.

The isolated study build adjusts disk drawing, lunar surface sampling and visual masks. The clock, ephemerides, physical light sources, atmospheric attenuation and landscape illumination retain their original inputs. The extra radius eases away near the horizon, the upper envelope of foreground obstructions, planets or the other disk. This is conservative around gaps in trees. An enlarged disk can cover background stars. Use Astronomical for angular comparisons. The study does not simulate eclipses or establish an eclipse presentation policy.

## Verification

Run `npm test -- tools/visual/apparent` for the scale math, obstruction guards, scene fixtures and renderer integration. With the viewer running, `npm run check:apparent` visits all eight scenes in Chromium at 390 × 844 and 1440 × 900, checks time and controls, measures the opening lunar image, and compares the two halves with their independent frames. Add `-- --out release-evidence/apparent` to save PNGs and measurements. Both scripts accept `-- --port 5299` for a different local port.

| Opening at 72°                  | Astronomical | Moderate | Strong | Adaptive |
| ------------------------------- | -----------: | -------: | -----: | -------: |
| Phone preset, predicted CSS px  |          5.5 |     16.4 |   32.8 |     33.9 |
| Phone, measured bright span     |            6 |       16 |     32 |       34 |
| Laptop preset, predicted CSS px |          5.8 |     17.5 |   34.9 |     25.4 |
| Laptop, measured bright span    |            6 |       18 |     34 |       26 |

The span is the widest contiguous bright run on the full Moon at one device pixel per CSS pixel. It tests rendering, not human perception. In these captures the wipe had no pixels differing by more than two RGB levels from the matching side. Browser emulation cannot establish perceived size on a physical phone. Compare with a real ruler at your ordinary viewing distance before choosing a preferred approach.
