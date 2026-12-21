# 9E · Aurora visual study

[Milestone 9](milestone-9.md#9e-aurora-visual-research-and-artistic-direction) · [Visual direction](visual-direction.md) · [Matched study scenes](../tools/visual/aurora/scenes.ts) · [Verification](milestone-9.md#9e-verification)

**Prototype B approved.** The folded three-dimensional curtains are the artistic reference for [9F · Aurora simulation and rendering](aurora.md). This document records the original 9E comparison. Its two techniques and ten reference scenes remain available in the updated local viewer.

## Open the viewer

From the [project root](../README.md#run-locally) with the locked dependencies installed, run `npm run study:aurora`. Open `http://127.0.0.1:5195/?legacy` on the same machine. Leave the terminal running until you finish. Press Ctrl+C to stop it. For a free port, run `npm run study:aurora -- --port 0` and follow the printed link. Restart after code changes.

With `?legacy`, the viewer opens on **AU02 · Draped curtains** over Open Prairie. Playback starts at 1× or waits for Play if the device requests reduced motion. The auroral placements are fictional, including the directions chosen for Chicago and northern Chile. The clock, stars, landscapes and meteor solutions come from Emberwane. The study creates no library entries or checkpoints.

| Action             | How to try it                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Switch techniques  | Press **A** for the sky shader, **B** for 3D curtains or **O** for Off. Keep the current time, camera and settings.                                                |
| Look around        | Drag or use arrow keys. Scroll, pinch or press **+** and **−** to zoom. Press **0** to restore framing.                                                            |
| Compare motion     | Use Play or Pause, **J** and **L** for five seconds back or forward, and **R** for Replay. Space toggles playback from the sky. Inputs keep their native keys.     |
| Change the scene   | Use the upper left picker. Each scene loads its own time, framing, form, landscape and aurora seed. The selected rendering method stays active.                    |
| Explore variations | **Adjust** changes landscape, form, brightness, activity, motion and seed. **Restore reference settings** resets the scene. These are temporary artistic controls. |
| Watch unobstructed | Press **H** or use Hide controls. Tap the sky or press **H** again to return. Use **?** for the shortcut guide.                                                    |

**Replay.** The endpoint is the last displayed simulation instant. If you pause at 00:42 and look up, Replay plays 00:27–00:42 at 1× from that camera and pauses at exactly 00:42. Switch to A or B to repeat the comparison. If you were playing, replay continues past that instant. A switch during replay leaves the endpoint alone. A deliberate seek or change of scene cancels it. Only the available interval replays during the first 15 seconds. At the opening, Replay is disabled.

## What to watch

Check the first pass at 1× with controls hidden. Try the same sequence with each method before comparing stills. Look for the shape of a fold, the dark sky that separates neighboring curtains and the moment the rays seem to converge. Decide whether the same display would still be comfortable after several minutes.

| Scene                  | Reference view | Review cue                                                                                                                                                                        |
| ---------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AU01 · Quiet arc       | Prairie        | A low, pale arc and a distinct lower edge. Look for subtle motion without a pulse across the whole screen.                                                                        |
| AU02 · Draped curtains | Prairie        | Follow the overlapping folds above the oak. Pause near eight seconds and switch techniques.                                                                                       |
| AU03 · Between ridges  | Valley         | Trace the band behind the trees on both sides of the saddle. Let it run for a minute.                                                                                             |
| AU04 · Active bands    | Valley         | Watch the bright lower edge travel independently of higher, softer light.                                                                                                         |
| AU05 · Overhead corona | Valley         | Pan around the convergence point, look straight up and turn through north. Repeat above the prairie.                                                                              |
| AU06 · Milky Way       | Prairie        | Look for the Galactic dust lanes through the darker spaces.                                                                                                                       |
| AU07 · Faint Geminid   | Prairie        | Near 4.196 seconds compare seed 311 with seed 5. The same faint meteor passes against a bright fold or a darker gap.                                                              |
| AU08 · Twin fireballs  | Prairie        | At about 4.264 seconds the two [9D fireballs](authored-meteors.md#eight-lighting-scenarios) light the ground. Turn east and replay to see the effect with both heads out of view. |
| AU09 · Moonlight       | Valley         | Compare the lower contrast near the Moon. The Geminid is near peak at 7.991 seconds.                                                                                              |
| AU10 · Auroral storm   | Valley         | A deliberately bright stress case. Look for color detail and dark openings between layers.                                                                                        |

Natural sky, ordinary meteor gain, Classic color, Refined optics and a fixed 72° vertical field are the usual controls. AU05 uses 84° and AU09 uses 42°. The reference views hold grass and twinkling still. AU01 and AU06 isolate sky structure with flights disabled. The other scenes include meteor playback. AU07 and AU09 preserve the identities, times and cameras of [V03 and V06](visual-baselines.md). AU08 keeps the original D02 observation epoch and opens 4.033 seconds later so that relative and fixed entry times still overlap.

## References and artistic choices

| Reference                                                                                                                                                                                            | Decision for the study                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Göran Strand · Green Aurora over Sweden](https://science.nasa.gov/image-article/apod-2024-may-22-green-aurora-over-sweden/)                                                                         | Use the broad arc, the defined lower boundary and visible stars as cues. This panorama combines six fields. Judge the viewer at its recorded field of view.                                        |
| [Harald Albrigtsen · Auroral Corona over Norway](https://science.nasa.gov/image-article/apod-2014-october-14-auroral-corona-over-norway/)                                                            | Let long rays converge by perspective as the observer looks along the field. Keep the apparent center independent of camera direction.                                                             |
| [Giulio Cobianchi · Aurora and Milky Way over Norway](https://science.nasa.gov/image-article/apod-2023-december-12-aurora-and-milky-way-over-norway/)                                                | Preserve separate bands of luminous air and Galactic structure. Keep dark lanes legible.                                                                                                           |
| [Aurora Service Tours · Finnish Lapland](https://vimeo.com/148569610)                                                                                                                                | The filmmaker describes a rare active sequence at real speed. Use this as a pacing reference for active bands. Photographs and time lapse alone cannot establish normal motion.                    |
| [University of Alaska Fairbanks · Forms, colors and altitude](https://www.gi.alaska.edu/monitors/aurora-forecast) and [NOAA · Aurora tutorial](https://www.spaceweather.gov/content/aurora-tutorial) | Favor green light, local violet fringes and a softer red contribution higher up. Cameras can emphasize colors that are faint to the eye. These display colors and timing choices are illustrative. |
| [Lawlor and Genetti · Interactive Volume Rendering Aurora on the GPU](https://www.cs.uaf.edu/~olawlor/papers/2010/aurora/lawlor_aurora_2010.pdf)                                                     | Separate the broad path of a curtain from its changing height profile. Use a cheaper approximation for this fixed observer.                                                                        |

These sources are linked for review. The study uses original shaders and the existing Emberwane assets. It includes no downloaded aurora images, footage, external shader code or additional dependencies.

## How the two methods work

The [study build](../tools/visual/aurora/serve.ts) uses Vite to compile the viewer and a separate test page. It serves only built files over loopback. The [study plugin](../tools/visual/aurora/plugin.ts) checks its insertion points in the observer and renderer. The production entry, shaders, scientific model, storage formats and landscape artwork remain unchanged.

**Shared structure.** The [footprint and emission functions](../tools/visual/aurora/curtains.glsl) use a fixed noise table, independent aurora seed and time measured from the scene opening. Curved paths drift slowly. Local concentrations move along them. Finer rays vary in height and brightness. The scale is roughly 100 km per unit with a tilted, parallel field and an approximate curvature adjustment. The artificial placement and palette provide visual comparison only.

**A · Directional shader.** The [sky shader](../tools/visual/aurora/direction.frag.glsl) projects each viewing ray into the local frame and samples a height on each layer. It has one distance per bearing per layer. This keeps distant arcs smooth but limits how far one fold can curl back over another.

**B · 3D curtains.** The [vertex shader](../tools/visual/aurora/ribbon.vert.glsl) bends up to four translucent sheets, each with 2,048 segments. The [fragment shader](../tools/visual/aurora/ribbon.frag.glsl) shades each emitting point. Multiple folds can cross one line of sight. The first pass showed hard vertical cuts at tangents. A taper now reduces the contribution of unresolved folds before additive blending. Narrow cusps remain worth reviewing in motion.

**Light.** Both methods use a [shared rendering pass](../tools/visual/aurora/render.ts) and [display response](../tools/visual/aurora/composite.frag.glsl). The sky remains cached independently. A filtered light texture adds softness and combines with the sky in linear display space before the display response. The normal terrain mask clips the view. Stars remain visible through faint regions. Off bypasses the extra drawing and retains the original fireball material. Existing fireballs still light the scene. The aurora itself changes only the image. Its color and brightness do not enter detection estimates, scientific readings, Recovery or landscape lighting.

**Time.** Both methods use the same simulation clock. Time is reduced relative to the scene in JavaScript before upload. Motion scales elapsed time around the eight second reference pose, so changing it can shift the visible phase. Zero holds that pose. Seeking recomputes the same structure under the current settings. A scene switch restores its reference settings. This experiment does not calculate an auroral oval or import live space weather.

## Results and recommendation

**Selected B for production.** In AU02 the lower edge folds back toward the oak. In AU04 the left fold curls in front of a second sheet while other parts of the band move more slowly. In A the same region has a smoother outline and stays easier to follow edge on. Both produce a corona when looking upward. B gives more separation between neighboring sheets, although the narrow tips can still look pointed. A remains a useful reference for quiet arcs. The [9F study](aurora.md) revisits these folds with geographic geometry.

**Fairness.** Compare each image with Off at the same time and framing. Across 15 pairs, the ratio of B to A in mean added display brightness was about 0.92–1.06. The area brightened by at least five display levels differed by at most 3.5 percentage points. This compares broad appearance, without assuming equal physical luminance or identical individual folds.

**Motion and continuity.** Six clips paired A and B for AU02, AU04 and AU05. Playback checks decoded 414–480 video frames over about eight seconds per clip. Recording cadence varies. Use the live viewer and matched stills for exact comparisons. Seven samples over 60 seconds in AU03 showed changes to individual folds while the ridgeline stayed fixed. The one minute sample cannot rule out repetition over longer periods.

**Meteor comparison.** In AU07 at 4.196 seconds, the same 32 × 32 patch around the faint Geminid brightened about 9–10 display levels with seed 5 and 96–102 levels with seed 311. At the AU08 peak with both heads outside the view (230° bearing, 6° elevation, 52° field), both methods changed the sky while preserving every pixel of a 980 × 175 grass patch under the existing flash. This separates the prototype’s sky light from 9D’s terrain response.

### Frame cost

Chromium 160, Apple M5, ANGLE Metal, 1280 × 800 CSS pixels. Each row compares separate runs with the same scene, clock interval and camera behavior. GPU columns are median milliseconds per frame from the timer query pass. CPU columns are median milliseconds in the submitting callback, measured separately. Added time is the difference from the corresponding Off median. All 24 windows ran at 59.88–59.96 catalog submissions/s.

| Scene          | Drawing buffer | GPU Off / A / B      | Added GPU A / B | CPU A / B   |
| -------------- | -------------- | -------------------- | --------------- | ----------- |
| AU02 fixed     | 1280 × 800     | 2.58 / 4.71 / 5.10   | +2.13 / +2.51   | 3.40 / 3.60 |
| AU02 turning   | 1280 × 800     | 3.17 / 5.15 / 5.24   | +1.98 / +2.07   | 3.50 / 3.50 |
| AU08 fireballs | 1280 × 800     | 4.54 / 4.77 / 5.59   | +0.23 / +1.05   | 4.50 / 4.15 |
| AU10 storm     | 1280 × 800     | 1.77 / 6.69 / 5.56   | +4.91 / +3.79   | 2.75 / 2.60 |
| AU02 fixed     | 2560 × 1600    | 5.32 / 8.00 / 8.25   | +2.68 / +2.94   | 2.50 / 3.60 |
| AU02 turning   | 2560 × 1600    | 7.06 / 11.37 / 11.77 | +4.31 / +4.71   | 2.55 / 2.90 |
| AU08 fireballs | 2560 × 1600    | 8.27 / 11.66 / 12.52 | +3.39 / +4.25   | 4.50 / 4.50 |
| AU10 storm     | 2560 × 1600    | 2.13 / 9.99 / 7.76   | +7.86 / +5.63   | 2.45 / 1.10 |

Both methods meet the proposed 3 ms added GPU target in the standard AU02 view. In the storm, B draws only the projected sheets and was faster at both densities. The highest density leaves little headroom for simultaneous effects. AU08 had 95th percentile GPU times of 16.61 ms for A and 16.12 ms for B at 2560 × 1600. These short windows measure submissions and execution cost. They cannot guarantee displayed frames or mobile performance.

The viewer retains both choices for switching. Off skips the extra pass and retains its buffers. Estimated extra storage for the light target, filtered levels, noise and ribbon data was 10.95 MiB at 1× density and 16.81 MiB at 2×. The light target fits within 1600 × 1200 and keeps the original aspect ratio. The estimate excludes application assets, driver overhead and compiled programs. Devices without floating point color targets use a less precise byte target. That fallback has no separate hardware qualification.

### Reproduce the checks

After starting the study, use a second terminal. These commands assume the default port and a fresh directory for each run. Add `--legacy` as shown to repeat the original Off, A and B comparison. The runner protects earlier evidence by refusing an existing output directory. Install the project’s pinned Playwright browsers before checking.

```sh
study=http://127.0.0.1:5195/
folder=$(mktemp -d)
node tools/visual/aurora/review.ts --url "$study" --out "$folder/check" --mode check --legacy
node tools/visual/aurora/review.ts --url "$study" --out "$folder/perf" --mode performance --legacy
node tools/visual/aurora/review.ts --url "$study" --out "$folder/review" --mode capture --legacy
```

- **Check** exercises Chromium, Firefox and WebKit. Use `--engine chromium` for one engine. The checks compare A, B and Off on the same device. Chromium also covers the zenith, the north seam, irregular samples, WebGL recovery, a replay of AU08 and the real controls over a bright aurora on the isolated test page.
- **Performance** measures Chromium with recording off. Each comparison warms for 240 ms before a 1.5 second interval. The separate GPU pass lasts two seconds. A moving camera turns 24° per second. Missing GPU timings must remain unverified. All 24 settled pauses in the recorded study issued zero draws over 200 ms each.
- **Capture** writes 45 stills, the matched WebM recordings, the continuous sequence and JSON measurements in Chromium. Add `--stills` to skip recordings and the minute study. Check the corresponding manifest for completion. Screenshots and clips stay outside the application.

The [review script](../tools/visual/aurora/review.ts) uses the existing visual recorder and Gold probes. See the [milestone record](milestone-9.md#9e-verification) for the development checks and limitations. [9F](aurora.md) introduced the native renderer and geomagnetic placement. [9G](aurora-controls.md) added permanent controls, diffuse terrain light, observation estimates and saved aurora settings to the ordinary app.
