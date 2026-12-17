# Milestone 7F · Prairie grass motion

**The prairie starts still.** Grass motion adds a gentle breeze to the nearest part of Open Prairie. In the night view the difference is easy to miss. It is clearer in daylight. The matched frames establish that the sky and horizon remain unchanged. Whether the breeze draws attention away from a faint meteor is a judgment for each observer, so the effect is optional.

## Try it

1. Open the date panel and choose **Sky conditions** (called **Observing conditions** by screen readers). Select **Open Prairie**.
2. Expand **Landscape details** and check **Grass motion**. Close the panel and set playback to **1×**.
3. Point the camera near the horizon with a field of view around 72°. Try **Shift + Down** until altitude reaches 0°. Watch the grass at the bottom of the view. The distant trees stay fixed.
4. Pause, advance ten seconds with **L**, then return with **J**. The same instant restores the same grass position with the same camera and speed.

The choice lasts for the session across terrain switches, image quality changes and inspections. Mountain Valley stays stationary. The system's reduced-motion setting temporarily disables grass motion and preserves the user's previous choice. Stellar twinkling has its own control.

## What moves

The [terrain shader](../src/renderer/shaders/terrain.frag.glsl) samples the original procedural grass artwork. It projects each downward ray onto a horizontal plane relative to the observer. Three traveling waves at different scales produce a horizontal wind vector. The shader projects its lateral and depth components back into the panorama. The field is anchored to the world and stays continuous across the south join when the camera turns.

Only opaque grass below −8° is eligible. The effect reaches full strength at −24°. The offset is bounded by 0.20° before the close-up adjustment. The original alpha, texture gradients, broad material shading and canonical obstruction mask stay fixed. The effect uses the existing terrain pass and texture. There is no new simulation layer, geometry, texture download or independent animation loop.

This is a visual approximation of grass moving together in patches. It does not solve for individual stalks or model local weather. It has no relationship to the high-altitude winds used by Train.

## Clock and replay

The [phase sampler](../src/renderer/grassMotion.ts) reduces the fractional simulation UTC in double precision for periods of 6.1, 11.3 and 2.7 seconds. Only bounded angles and a gain reach WebGL. Skips, loops, reverse seeks and resumed playback use the same calculation. A held clock holds the breeze, including when hidden or waiting on numerical work.

- Through **10×**, all speeds use the same displacement at a given UTC and zoom. The clock already applies the playback rate.
- Between **10× and 30×**, the amplitude eases toward zero to prevent fast-forward flicker. At 30× and above, the grass uses the original still texture. Restoring the previous rate restores its phase at the current UTC.
- Below 24° vertical field of view, amplitude scales with the field of view to keep tiny physical angles from dominating a close inspection.

## Compare the frames

The tables below document the 7F artwork. The current capture command uses the [7G.2 painted textures](panorama-production.md) with the same world-space motion and horizon protection.

```sh
npm run study:grass
npm run study:grass -- --stills --profile retina
npm run study:grass -- --stills --profile portrait
npm run study:grass -- --stills --profile landscape
```

Open the generated **index.html** with its files together. **Play both** starts two six-second recordings at 1×. Check the full view first, then use **3× grass detail** during playback or on stills. The sky advances in both clips. The independent recordings can differ slightly in timing and compression. Only the paired lossless frames are used for pixel comparisons.

| Scene   | Desktop test                                          | Changed pixels at or above −8° | Mean absolute luma change below −8° |
| ------- | ----------------------------------------------------- | -----------------------------: | ----------------------------------: |
| V11     | Night over the southern prairie                       |                              0 |                                0.69 |
| V11-day | Daylight, camera level at 16:00 UTC                   |                              0 |                                5.45 |
| V03     | Faint Geminid, 350° azimuth, 12° elevation, 92° field |                              0 |                                0.69 |
| V07     | Low southern crossing, entire field above −8°         |                              0 |                  No eligible pixels |
| V12     | Mountain Valley with the session preference enabled   |                              0 |                                0.00 |

The [measurements](visual-7f.csv) cover 20 matched pairs across the four profiles. For each pixel the [comparison](../tools/visual/grassDifference.ts) independently reconstructs the elevation from camera pitch and perspective. It counts any difference in RGB and measures absolute Rec. 709 luma change in 8-bit display levels. No protected pixel changed in any profile. Both control scenes stayed identical over the full frame. The runner also seeks forward and back and checks the PNG digest. The two meteor views must differ from their no-flight controls.

With motion off the full [7D desktop baseline](visual-7d.csv) reproduced exactly across 42 frames and 35 no-flight controls. The [browser tests](../e2e/prairie-motion.spec.ts) cover pauses, hidden tabs, reverse seeking, acceleration, live reduced-motion changes and touch controls.

An additional V15 check used the illuminated prairie at the 1 kg trial peak. With both regular and forced 8-bit meteor accumulation, 102,550 foreground pixels changed at 1280 × 800 and none changed at or above −8°. Turning across south and north, seeking 200 ms earlier, and returning to the peak reproduced the original frame for both settings.

## Playback cost

Build the production app, start a local preview, then use its URL in a second terminal.

```sh
npm run build
npm run preview
npm run --silent bench:panoramas -- http://localhost:4173/ --motion
```

The [12 timing runs](visual-7f-timing.csv) alternated the setting across three paired runs at each density. Each trial used a fresh Chromium 160 page with ANGLE Metal on Apple M5, 1280 × 800 CSS pixels, Open Prairie High, 349° azimuth, 10° altitude and 90° vertical field. The opening Geminid crosses the upper part of this wider view. The quiet window covers +1–5 s and the crossing window covers +7–8 s.

| DPR | Grass  | Median submissions/s, quiet / crossing | Median p95 interval, quiet / crossing |
| --- | ------ | -------------------------------------: | ------------------------------------: |
| 1   | Still  |                            60.0 / 59.9 |                        18.3 / 18.4 ms |
| 1   | Moving |                            60.0 / 59.9 |                        18.3 / 19.0 ms |
| 2   | Still  |                            60.0 / 60.0 |                        18.1 / 18.4 ms |
| 2   | Moving |                            60.0 / 59.9 |                        18.2 / 18.6 ms |

All trials showed zero catalog, meteor and indexed draws over 20 settled paused callbacks. The longest interval was 22.2 ms. The probe times draw submissions with recording disabled. It cannot establish GPU completion time, sustained thermals or physical phone performance. Portrait and landscape checks use browser viewport emulation.
