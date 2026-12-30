# Comets · Phase B — Interactive rendering prototypes

**December 28, 2026 · Reviewed · Hybrid selected.** The [M14 study](history/roadmap.md#14-comets) runs on the local comets branch. The three candidates share the observer, sky, camera, clock and foreground. The [historical viewer](comet-catalog.md) carries C forward. The [Phase A book](comets.md) remains available offline. The main app and its saved observations stay separate.

## Open the viewer

From the project root, with the locked dependencies installed, run the following.

```sh
npm run study:comets:live
```

Open `http://127.0.0.1:5197/?phase=b` in a WebGL 2 browser. The root opens [Phase D](comet-visibility.md). Use `?scene=M3` for a specific starting view. If the port is busy, append `-- --port 0` to the command and use the printed address. Leave the terminal running during review. Control+C stops it. Restart the command after changing a study file. Each launch builds a temporary local snapshot without publishing anything.

## A short comparison

1. **Hale-Bopp H1** opens paused at 32° over Open Prairie. Look at the dark space between the blue plasma and the warmer dust. Press **A**, **B**, **C** and **O** for the sky alone. Try 12° to see where the tails emerge from the coma. Return to the original camera with **0**.
2. **Split** shares one exposure. Pick any two methods or include the unmodified sky. Drag the handle across the tails. Choosing the other side’s method swaps them. **X** swaps explicitly. **H** removes the controls and divider while keeping the comparison active. Tap the sky or press **H** to return.
3. Choose **NEOWISE N3** in the upper left. Use the **N4** timeline mark to advance 45 minutes without reframing. Repeat with **Sky → Hold comet at N3** to isolate twilight. This deliberately holds the head, orientation and internal detail in local coordinates. Release it to recover the historical geometry. At N1 try 72° before turning on **Locate head**.
4. Try **McNaught M2** for the broad fan. Then open **M3**, select **600×** and play. The M4 time passes after three seconds of viewing. Drag back or choose **M4** for the exact instant. The head is now 1.63° below the geometric horizon. Trace the part of the fan that remains. Pan and zoom into the tail until the head is outside the frame.
5. In **Sky**, compare Open Prairie and Mountain Valley, toggle local sunlight and moonlight, and try Sparse, Scattered or Broken clouds. **Clear at head** pins one 1.3 km clearing to the current local direction. A moving head can leave the clearing. **Remove gap** reverses it. The transmission reading applies to the head direction alone. The local light switches leave the comet’s source strength intact.
6. **Phase A** temporarily pauses the sky to present the dated illustration. Close to resume the previous state, including a replay. **Match reference** leaves the sky paused at the plate’s UTC, camera and field, releases a hold and keeps the current environment and methods. N4, H1 and M2 have 72°, 32° and 12° plates. Other anchors have 32°. The original plates use 16:10 framing. The live field is vertical, so the horizontal crop depends on the screen.

The scene chooser opens a fresh environment at the selected date and site. Methods and divider follow you. Timeline marks move only the clock within the same window. **Restore scene** reopens the original scene. No edits are written to the scenario library.

### Controls

| Action                             | Input                                                                 |
| ---------------------------------- | --------------------------------------------------------------------- |
| Single method or left side         | A, B, C, O. Hold Shift for the right side                             |
| Compare or swap                    | S, X. The divider is also a keyboard slider                           |
| Pan and zoom                       | Drag or arrows, pinch or wheel, + or −. Try 72°, 32°, 12° and 2°      |
| Center the head or restore framing | F or 0. Centering is unavailable below the geometric horizon          |
| Play or pause, replay              | Space on the sky, R. Speeds are 1×, 10×, 60× and 600×                 |
| Step or seek                       | J / L for a minute, Shift for ten. Home / End reach the window limits |
| Help, hide, dismiss                | ?, H, Escape. Native fields keep their keyboard behavior              |

Replay looks back up to 15 seconds of viewing at the chosen speed, limited by the start of the window. It returns to the exact paused frame or continues if the sky was playing. Seeking cancels replay. Playback stops at the end of the window. Play there starts again from the beginning. N2 begins at its earliest sample, so advance before replaying it.

## What changes between renders

| Method         | Construction                                                                                                                                        | Question for review                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A · Analytical | Smooth curved dust with continuously varying width and a quiet plasma branch                                                                        | How well does the simple silhouette read at 72°? Where does the smoothness look artificial? |
| B · Particles  | Projected distribution of grain releases with different ages, launch velocities and responses to radiation pressure, plus a separate plasma profile | Are the irregular edges and natural gaps worth the narrower inner stream?                   |
| C · Hybrid     | Combines the projected map with a broader analytical envelope, an offset stream and soft variation across the fan                                   | Is the added structure convincing in McNaught? Does it stay restrained in NEOWISE?          |

The [study shader](../tools/visual/comets/comet.glsl) uses angular separation from the head for each sky direction. The head is a soft concentration inside the coma. A projected anti-solar axis orients the plasma independently of the curvature of the dust. In B and C fine strands evolve with simulation time. The same compact center, visual extinction response and per-scene exposure are used for each method. The N3–N4 and M3–M4 pairs retain the same intrinsic source through each sequence.

The [dust calculation](../tools/visual/comets/dust.ts) samples 512 release ages and 288 grain responses per age with additional releases for McNaught. A deterministic 512 × 512 single-channel map allocates extra resolution near the head. The map is built on scene changes and filtered for zoom. The projected release history is fixed during a given observing window. The parameters describe the appearance of the plume. They do not reconstruct a measured ejection history, a solar wind forecast or the gravitational dynamics of individual grains.

The [study build](../tools/visual/comets/plugin.ts) inserts the shared light model into Emberwane’s existing astronomical background. Both halves use the same draw. The direction-dependent sky contrast and extinction response precede the Moon, foreground cloud composite and landscape. The cloud transmission displayed in Sky is diagnostic. Applying it to the entire comet would double the attenuation and erase independent gaps along the tail. Meteor flights, moving grass and star twinkle are off to isolate the comparison. Both landscapes and the weather are illustrative.

## Historical bounds

The [sample table](../tools/visual/comets/motionSamples.ts) uses the [Phase A NASA/JPL Horizons sources and solutions](comets.md). The eight windows contain 52 points, including the ten original marks. The [position calculation](../tools/visual/comets/motion.ts) interpolates apparent topocentric equatorial coordinates of date, distances, elongation and anti-solar position angle. It rotates into the local sky at the requested instant. Coordinates remain airless. No track extends between nights or transfers to another site.

| Marks  | Site                     | UTC coverage                              |
| ------ | ------------------------ | ----------------------------------------- |
| N1     | Duluth                   | 2020-07-07 08:45–10:15                    |
| N2     | Duluth                   | 2020-07-13 03:30–05:00                    |
| N3, N4 | Duluth                   | 2020-07-15 02:30–04:30                    |
| H1     | Kelso Dunes              | 1997-03-30 02:28–04:28                    |
| H2     | East of Twentynine Palms | 1997-04-06 02:48–04:48                    |
| M1     | The Entrance             | 2007-01-18 09:30–10:50                    |
| M2     | The Entrance             | 2007-01-19 09:30–11:30                    |
| M3, M4 | Paranal                  | 2007-01-17 23:20 through 2007-01-18 01:30 |

A local comparison against 90 rows of the six archived observer tables, including 38 withheld rows, found maximum absolute discrepancies under 0.001° in both azimuth and altitude. This tests interpolation and frame conventions against the same source. Brightness and surface detail are artistic estimates. No detection limit or historical photometric accuracy is implied.

## Verification and next decision

With the viewer running and Playwright Chromium installed, run the following in another terminal.

```sh
npm run review:comets
```

The [review](../tools/visual/comets/review.ts) writes PNG frames and a JSON report to a new directory under ignored `release-evidence/`. Optionally supply `-- --url http://127.0.0.1:5197/ --out <new-directory>`. Pairwise RGB differences detect missing or identical output. They do not rank the techniques. The [motion](../tools/visual/comets/motion.test.ts), [dust](../tools/visual/comets/dust.test.ts) and [transport](../tools/visual/comets/transport.test.ts) tests run with the normal unit suite.

The local Chromium review distinguished A, B, C and sky alone at all ten instants. The H1 split matched standalone A and C on the respective sides away from the divider. It also checked the reference return, weather, light switches, pinned gap, cropped head and the setting sequence. A replay could stop with the sky still showing the preceding frame. The study clock now forces a redraw at the endpoint. Separate Chromium and WebKit checks matched direct seeks with replayed frames at 1×, 10× and 600× within each engine. Firefox passed a smaller check covering live switching, swapping sides and the M4 horizon state. Browser viewport checks covered portrait and short landscape. Physical devices and sustained performance remain unqualified.

The engineering check passed 2,145 unit tests across 315 files, lint, formatting, license checks, strict types and the production build. All 80 production files matched the M9 P5 inventory byte for byte. Vite still reports the existing entry chunk size warning.

The review selected C with A’s softer outer envelope and B’s irregular dust distribution. Preserve the prominence of McNaught’s striae and vary their spacing. Refine NEOWISE’s short plume and Hale-Bopp’s plasma filaments and inner coma during C.2. [Phase C.1](comet-catalog.md) uses one fixed Hybrid illustration per comet while measuring the new geometry. Production visibility, star-like picking, Find and information cards remain later [roadmap work](history/roadmap.md#14-comets). The viewer has no comet editor.
