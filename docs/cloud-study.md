# Atmosphere and clouds · Phase A

**Prototype B selected for cloud development.** [Phase C](procedural-clouds.md) builds the new cloud simulation on this hybrid design and the Phase B atmosphere. [Phase B](clear-sky.md) adds a separate clear-sky comparison. The instructions here describe the cloud methods. The aim is to choose how the moving atmosphere should look from the ground. All three prototypes share the current app's real sky, meteor trajectories, landscapes and camera. Their weather is temporary. This phase leaves the production renderer, sighting reports, saved scenarios and tester site unchanged.

## First comparison

Run `npm run study:clouds` at the repository root. Open `http://127.0.0.1:5196/` and leave the command running. Use `npm run study:clouds -- --port 0` for a free port. The server prints the actual URL. It binds to loopback and serves a compiled snapshot from memory. Restart it after changes. Ctrl+C stops it.

1. Begin with **Golden hour**. Pause with **M**. Press **S** for split view, then use the two method menus and drag the divider. Look at the underside of the low bank and the shape of the wisps. Both sides have the same UTC, camera, seed, air and weather settings.
2. Choose **Wind shear**. Try **B** beside **C**, then play at 10×. Look for depth in the lower formations and the apparent speed of the high streaks. Compare with **A** as the camera turns.
3. In **Moonlit Geminids**, press **M** or the focus icon beside the scene name. Look below and left of the Moon. Select **Adjust → Low → Place clearing** and tap the streak. Resize the gap, close the editor and press **R**. Move the gap over the Moon. The high deck may still be in the way.
4. In **Twin fireballs**, compare the instant of the flash with **Off**. Try the **Overcast** preset and replay. At speeds above 1×, ordinary Emberwane playback omits the brief flights. Pause at the key moment or replay at 1× to see them.
5. Use **Clear atmosphere** to isolate the experimental day and twilight scattering. Put **Off** on one side and **B** on the other. Increase aerosol haze. Compare near the Sun, toward the opposite horizon and overhead.

A new scene restores the reference opening, camera, landscape, weather, seed and 1× speed. It keeps the chosen methods, split position, resolution and whether you were playing. Playback starts paused with reduced motion. A preset within the current scene replaces both layers and any clearing, preserving the clock, camera and seed. The **Clear air** preset retains the experimental atmosphere. **Off** shows the original sky.

## What is being compared

| Choice         | How it works                                                                                                                                                                                                                                    | Question to ask                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Off · Original | Draw the existing sky without experimental scattering or clouds.                                                                                                                                                                                | What do we gain or lose in the open sky?                         |
| A · Layers     | Intersect two curved sheets. Estimate optical depth from the path through each band and approximate directional lighting from nearby cover.                                                                                                     | Does this hold up near the horizon and when looking straight up? |
| B · Hybrid     | March up to 22 samples through the lower volume with two expanding light probes. Keep high ice as a sheet.                                                                                                                                      | Is this enough depth for normal play and close inspection?       |
| C · Volume     | March up to 44 samples through the low layer and 18 through the high one. Add finer erosion, up to five shadow samples, altitude-dependent incident light, high cloud attenuation of low cloud lighting and a broader scattering approximation. | Where do extra depth and shadow detail justify the cost?         |

B is the initial viewing choice and the selected cloud technique. In **Clear atmosphere**, A, B and C should coincide. In **Blue hour**, A and B share the same high sheet. A difference is expected only where the techniques actually diverge.

## Controls

| Control               | Behavior                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A, B, C, O            | Choose a technique or Original. In split view change the left side. Choosing the other side's method swaps the pair.            |
| S                     | Split or return to the left method. Use the center swap button to keep the other one.                                           |
| Divider               | Drag, or focus and use arrow keys for 1% steps. Shift steps by 10%. Home and End move near either edge.                         |
| M                     | Pause at the matched instant. Most scenes use +8 s. The Moonlit crossing and fireballs use their individual event times.        |
| Space, J / L, Home    | Play or pause, move five seconds or return to the scene start. Shift + J / L moves ten minutes.                                 |
| Replay or R           | Review up to 15 s at 1× and resume the previous speed and play state at the original instant. Manual navigation cancels replay. |
| Drag or arrow keys    | Turn from the horizon to the zenith. The sky continues behind the camera.                                                       |
| Pinch, wheel or + / − | Change field of view. Press 0 to restore framing. Browser magnification remains available outside the canvas.                   |
| H, ?, Escape          | Toggle controls, open help or dismiss the current tool. Tap a hidden sky to restore controls.                                   |

The narrow layout moves speed, longer jumps and field of view into **Adjust**. Native select and input controls retain keyboard behavior. Press Escape to restore an invalid seed before closing the editor.

**Layer edits.** Low and High have independent coverage, optical depth scale, drift speed, compass direction of travel, base height, thickness, formation scale and evolution. Coverage is an input to the horizontal field. The visible fraction depends on perspective and overlap. The depth control scales local density, so individual rays need not have that exact optical depth. Set speed and evolution to zero on both layers to hold the pattern. Wind or evolution edits preserve the current pose and change how the whole sequence evaluates around that time. Moving through time does not replay the sequence of slider gestures.

**Clearings.** One feathered opening is available per study sky. Choose a layer with nonzero cover and depth. Tap the sky, or use the arrows and **Place at center** or Enter. The tool projects a cut through the chosen cloud band following the sightline. Its center follows the wind, independent of the camera. A point below the geometric horizon is unavailable. A ridge, other layer or distant haze can still obstruct the result. Use **Move clearing** to re-aim or change layers. Removing it restores the uncut field at the current time.

**Shared inputs.** A six-digit seed range of 0–999999 selects spatial offsets within the deterministic textures. Aerosol haze changes the experimental air and incident illumination. Resolution limits the cloud pass's longest dimension to 420, 768 or 1280 pixels and never enlarges the drawing buffer. These controls never change the shower seed.

## Matched skies

| ID          | Scene                   | Comparison                                                                                      |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------- |
| CL01        | Golden hour             | Open Prairie in late afternoon. Follow the Sun toward sunset at 60×.                            |
| CL02        | Daylight                | Side lighting and shadowed bases. Turn toward the Sun.                                          |
| CL03        | Wind shear              | Opposing wind directions above Mountain Valley.                                                 |
| CL04        | Last light              | High ice can still receive sunlight while low cloud enters Earth's shadow.                      |
| CL05        | Blue hour               | High streaks before sunrise.                                                                    |
| CL06        | Moonlit Geminids        | Chicago, 2024-12-14 at 08:06:07.991 UTC. [Reference meteor](moon-and-atmosphere.md).            |
| CL07        | Northern curtains       | [AF02 Alaska](aurora.md) with a low passing layer.                                              |
| CL08        | Twin fireballs          | Both [authored fireballs](authored-meteors.md#eight-lighting-scenarios) at 08:01:28.297 UTC.    |
| CL09 / CL10 | Rural night / City glow | Identical geometry, camera, time and weather. Sky brightness changes from 22 to 17 mag/arcsec². |
| CL11        | Overcast                | A low continuous layer for clearing placement and shadow testing.                               |
| CL12        | Clear atmosphere        | Same view and UTC as CL01. Zero cloud cover.                                                    |

## Technical scope

[Scene definitions](../tools/visual/clouds/scenes.ts) use validated observer openings. [Shared transport](../tools/visual/useSkyStudy.ts) also drives the [aurora study](aurora.md). A dedicated [Vite transform](../tools/visual/clouds/plugin.ts) supplies study-only hooks. It fails if an expected integration point changes. Split rendering draws the celestial sky once and confines each weather pass to its side plus the filter margin. Terrain is composited last. Settled pauses need no continuous rendering.

[Clear-air tables](../tools/visual/clouds/fields.ts) integrate three density profiles on spherical paths. A 256 × 64 lookup table encodes molecular, aerosol and ozone columns and Earth's shadow. The [sky-view shader](../tools/visual/clouds/dome.frag.glsl) samples 32 points along the view ray at each node of a 320 × 112 table. It uses Rayleigh and directional aerosol scattering with absorption, an approximate ambient fill and a display response. The table depends on solar elevation and aerosol amount. A camera turn reuses it. The broad solar term replaces the legacy gradient while the native sky supplies stars, disks and other astronomical content.

[Weather](../tools/visual/clouds/weather.ts) uses two height intervals above the site, a seeded 512² map of ranked noise fields, and a 64³ periodic cellular texture for billows. The [cloud shader](../tools/visual/clouds/cloud.frag.glsl) evaluates displacement from elapsed UTC and explicit phase anchors. Each volume integrates thickness front to back with exponential transmission. A small spatial filter reduces noise at slant angles without retaining historical frames.

**Limits.** These are optical appearance studies. Absolute luminance, droplet and ice microphysics, cloud shadows on individual terrain features, true multiple scattering and source-to-cloud paths for finite fireballs remain open. The composite uses linearized display values from the existing renderer. Nighttime glow approximates the response to the existing lunar, artificial, auroral and transient light fields. The scientific observer still sees the original clear-air conditions. Do not infer probabilities or received magnitudes from study pixels. Fine detail, high streaks and near-horizon softness are visual questions for review.

## Research references

The comparison adapts ideas from [Nubis](https://www.guerrilla-games.com/read/nubis-authoring-real-time-volumetric-cloudscapes-with-the-decima-engine) and [Procedural Cloudscapes](https://diglib.eg.org/items/b21d012a-0de6-4a20-b448-986755dca608) for separating authored distribution from small-scale shape. Aerial light uses the lookup-table approach described by [Hillaire](https://diglib.eg.org/items/8a3e5350-18b3-46bd-9274-3add5af88c75) and the atmospheric profiles discussed by [Bruneton](https://ebruneton.github.io/precomputed_atmospheric_scattering/). These are design references. The study uses its own shaders, generated noise and existing Emberwane assets. It does not reproduce either complete scattering model.

For subsequent scientific work, compare direct and diffuse light separately against [libRadtran slab examples](https://www.libradtran.org/doku.php?id=basic_usage). Test the sign of the rural and urban changes against [observed differences under overcast skies](https://pubmed.ncbi.nlm.nih.gov/25673335/). An opaque source, faint foreground scatter and an observer missing a still-visible source are different outcomes. They need distinct measurements before clouds affect Flight, Train, Recovery, searches or scenario files.

## Verification

Keep the viewer running and use fresh output directories for each attempt.

```sh
npm test -- tools/visual/clouds tools/visual/aurora
npm run review:clouds -- --mode check --out release-evidence/cloud-check
npm run review:clouds -- --mode capture --out release-evidence/cloud-stills
npm run review:clouds -- --mode timing --out release-evidence/cloud-timing
npm run review:clouds -- --mode timing --dpr 2 --out release-evidence/cloud-timing-2
```

Pass `--url http://127.0.0.1:<port>/` for another local port. The check uses Playwright Chromium, WebKit and Firefox, optionally one via `--engine`. It checks live switching and replay, exact paused crops in split view, clearing placement and removal, seed and resolution changes, re-seeking the Moon, aurora and fireballs, phone touch controls and keyboard focus. Capture records the four views for each scene with the same UTC and settings. Timing uses the existing stellar submission probe and separate WebGL GPU timer queries in Chromium.

### Local results

Playwright Chromium 160, WebKit 27.2 and Firefox 162 passed the interaction checks. Paused B and C crops matched their standalone views within each engine. Rewinds recovered identical pixels in the tested cases. Chromium captured 48 matched frames, including the original sky. The dedicated aurora viewer's Chromium checks also passed.

The table shows **sky submissions per second / median GPU milliseconds**. The viewer ran on an Apple M5 with ANGLE Metal in Chromium 160. Each camera stayed fixed at a 1280 × 800 CSS viewport with standard cloud resolution. The larger drawing buffer doubles the device pixel ratio. Each case warmed up for 290 ms, sampled submissions for 1.55 seconds and timed GPU work over a separate two-second replay. Every 220 ms settled pause recorded zero draws.

| Drawing buffer | Scene |    Original |           A |           B |            C |
| -------------- | ----- | ----------: | ----------: | ----------: | -----------: |
| 1280 × 800     | CL01  | 59.9 / 4.38 | 60.0 / 5.54 | 60.0 / 7.48 | 52.3 / 37.37 |
| 1280 × 800     | CL03  | 59.9 / 5.27 | 59.9 / 5.44 | 59.9 / 6.15 | 38.7 / 49.13 |
| 1280 × 800     | CL08  | 59.9 / 6.63 | 59.9 / 6.10 | 59.9 / 6.78 |  60.0 / 8.29 |
| 1280 × 800     | CL11  | 59.9 / 6.17 | 60.0 / 7.43 | 59.9 / 7.42 |  60.0 / 8.06 |
| 2560 × 1600    | CL01  | 59.9 / 1.23 | 59.9 / 4.33 | 60.0 / 9.05 | 51.0 / 45.83 |
| 2560 × 1600    | CL03  | 59.9 / 3.30 | 59.9 / 5.09 | 59.9 / 4.26 | 40.6 / 63.28 |
| 2560 × 1600    | CL08  | 60.0 / 4.28 | 60.0 / 3.96 | 60.0 / 4.84 | 54.2 / 37.96 |
| 2560 × 1600    | CL11  | 60.0 / 3.08 | 59.9 / 5.46 | 60.0 / 5.69 | 60.0 / 10.03 |

**Interpretation.** B maintained about 60 submissions per second across these short cases. C showed its largest slowdown with both layers moving above the mountains. At the higher resolution, its Wind shear GPU time reached 72.35 ms at the 95th percentile. Timing varied between passes. A separate preliminary Wind shear run at the smaller buffer recorded 59.9 submissions per second for C, compared with 38.7 on the repeat. Treat these as short observations and retain slower runs. GPU timers include scheduling variation. These figures do not measure physical display cadence, sustained thermals, split-view speed, native Safari or phone performance.

For review, compare **A with B** on sky coverage at low elevation and **B with C** on depth and lighting. Check motion as well as stills. A sheet may suffice for thin high cloud. The volume may justify its cost for some views. These comparisons informed the choice of the hybrid technique.
