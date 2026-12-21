# 9F · Aurora simulation and rendering

[Milestone 9](milestone-9.md#9f-verification) · [Original visual comparison](aurora-study.md) · [Matched scenes](../tools/visual/aurora/scenes.ts) · [Rendering](../src/renderer/aurora.ts)

**Local visual review.** Run `npm run study:aurora` from the project root with the locked dependencies installed. Open `http://127.0.0.1:5195/`. Use `npm run study:aurora -- --port 0` for a free port. The server holds a compiled snapshot in memory. Restart it after code changes. Ctrl+C stops it.

Emberwane opens over Alaska with two green curtains crossing above the prairie oak. The landscape illustrates the foreground. The observing coordinates determine the sky. Playback starts at 1× or waits for Play if reduced motion is requested.

For the live editor, environmental lighting and saved skies in the regular application, see [9G · Aurora controls](aurora-controls.md). The instructions below refer to the dedicated study.

## Try the display

| Action                            | Behavior                                                                                                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F                                 | Native 9F simulation. The label shows **Oval** or **Creative**.                                                                                                                     |
| B, A, O                           | Approved 9E curtain reference, earlier directional shader, or the original clear sky. Keep the current sky, framing and clock. A and B always use staged placement.                 |
| Space, R                          | With focus on the sky, pause or play. Replay up to 15 seconds at 1×. A paused replay stops at the exact original instant. A live replay continues. Both restore the previous speed. |
| J / L, Shift + J / L, Home        | Seek five seconds, ten minutes or back to the opening. A deliberate seek pauses playback.                                                                                           |
| Drag or arrows, pinch or + / −, 0 | Turn, zoom or return to the reference framing.                                                                                                                                      |
| Adjust                            | Inspect UTC, site and magnetic latitude. Try the two placements, activity, brightness, motion, seed, form and quality. Small layouts also keep the time controls here.              |
| H, ?                              | Hide the controls or read the shortcut guide. Tap the sky to bring the controls back.                                                                                               |

The speed selector offers 1×, 10×, 60× and 600×. Speed advances the entire sky. **Motion** changes the aurora's internal rate around a fixed reference instant and can change the current pose. **Activity** changes folding and local excitation. **Simulated Kp** changes the position and strength of the oval. At a quiet midlatitude site the oval can be out of sight. Try Creative to place a display near the opening direction. Selecting a new scene resets the time and scene settings while retaining the selected rendering method.

Open `/?legacy` for the original AU02 comparison. The local `/overlay.html` test page mounts the regular controls over a bright creative display with manual checkpoints. Neither page adds an editor to normal startup. The dedicated viewer never creates library records. Its settings are temporary and excluded from scenario files and private checkpoints.

### First viewing

| Scene                     | What to look for                                                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AF01 · Quiet Arctic night | A low, pale arc, visible above a dark northern horizon.                                                                                                                             |
| AF02 · Northern curtains  | Watch the two bands move over the oak at normal speed. Compare the draped shapes with B.                                                                                            |
| AF03 · Active Alaska      | Follow the pink leading edge past the firs. Look for movement within the fold.                                                                                                      |
| AF04 · Overhead corona    | Turn a full circle. The rays converge by perspective. Their center stays fixed in the sky.                                                                                          |
| AF05 · Southern lights    | Look south from near Macquarie Island in July. Try the same sky above both landscapes.                                                                                              |
| AF06 and AF07 · Chicago   | Same UTC, observer, sky, seed, shape and camera. Only simulated Kp changes, from 1 to 9. Compare the clear sky with Off.                                                            |
| AF08 · Mountain horizon   | Change to Open Prairie to see what the ridge hides.                                                                                                                                 |
| AF09 · Moonlit aurora     | Compare the local contrast near and away from the nearly full Moon.                                                                                                                 |
| AF10 · Evolution          | Run at 10× for a minute, then replay or seek. Watch individual bands develop and recede over ten simulated minutes.                                                                 |
| AF11 · Geminid crossing   | The faint Geminid near the center peaks at +4.196 s. Aurora seed 61 puts the crossing against a bright curtain. Seed 311 opens a dark gap. Replay the same meteor at both settings. |
| AF12 · Creative storm     | An intentionally exaggerated display. Compare the brightest folds with the dark sky between them.                                                                                   |

The original [AU01–AU10](aurora-study.md#what-to-watch) remain available, including the overlapping fireballs in AU08. F uses creative placement in those scenes to keep the original sight lines useful. A comparison with B tests artistic continuity. Geometry, seed mapping and motion differ between B and F. Only comparisons within the same method are deterministic replays of that method.

## Model and limitations

**Placement.** The [magnetic frame](../src/simulation/aurora/magnetic.ts) uses the [NOAA WMM2025 centered dipole](https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles), with a fixed north axis at geocentric 80.79° N, 72.76° W. Positions use the existing WGS 84 Earth frame. We use [NOAA's rough relationship](https://www.spaceweather.gov/content/tips-viewing-aurora) of 66° − 2° × Kp in absolute magnetic latitude as an equatorward reference. The Sun's Earth-fixed direction gives a magnetic midnight meridian. Individual sheets shift poleward and dim toward the dayside. The offsets and brightness response are illustrative. There is no historical drift, solar wind input, space-weather feed or prediction of a real display.

**Structure.** The [simulation](../src/simulation/aurora/curtains.ts) places up to four folded sheets on a global longitude grid. It evaluates the potentially visible part of the nearer oval, with a conservative margin beyond the distance fade. The fixed grid keeps the same portion of the band in place when the site changes. Columns begin on the 80 km shell and follow the outward local field tangent to an approximate 420 km upper boundary. Perspective produces the [corona](https://www.gi.alaska.edu/monitors/aurora-forecast). Long rays alone cannot guarantee a corona. Creative geometry uses a fixed geographic anchor, bearing, distance, synthetic tilt and local curvature approximation. Changing the camera never relocates a curtain.

The calculation uses a tangent approximation over the height interval and an artistic contrast cutoff at 1,540 km. The sky contribution fades at the local horizon and the landscape masks it. The model omits refraction and the small dip of a geometric horizon seen from high elevations.

**Evolution.** The [revision 1 settings](../src/simulation/aurora/types.ts) carry a seed independent of the shower. The [clock and envelopes](../src/simulation/aurora/evolution.ts) sample directly at fractional simulation UTC. There is no frame history to replay. At 100% motion the sample ignores the motion anchor. The viewer explicitly supplies the scene start as the fixed reference for nonstandard motion. Motion at zero freezes that display. Regional growth, sheet development, local pulses and ray texture have independent timescales. The GPU receives bounded phases. Fast transport reduces fine detail, and pausing restores it even with 600× selected.

**Light.** The [emission shader](../src/renderer/shaders/aurora.frag.glsl) uses [oxygen and nitrogen as color references](https://www.spaceweather.gov/content/aurora-tutorial). The lower green region sits near 100 km, violet follows faster pulses at its edge, and red emission has a softer upper profile centered near 260 km. These are artistic approximations in relative units. The colors and altitude profiles do not reconstruct spectra or measured luminance.

The [directional sampler](../src/simulation/aurora/sampling.ts) intersects the same finite triangles from either side, adds overlapping sheets and returns relative green, violet and red contributions in any above-horizon direction. It omits GPU filaments, display glow, atmospheric contrast and local terrain. A point query scans the strips. The [9G field](aurora-controls.md#broad-directional-light) projects those triangles onto a directional grid. Neither the numerical observation nor the thermal or perception models use these weights in 9F.

**Native rendering.** Both the prepared opening and the ordinary observer pass the optional display to [setSceneTime](../src/renderer/renderer.ts). Vue owns only the current selection. The WebGL context owns the mesh, noise texture, filtered target and composite. The factory travels with the optional layer so an ordinary startup can omit the simulation and shaders. Off releases the native resources. The review build separately retains the two historical techniques for quick comparison.

The renderer reuses the cached backdrop and existing flash pass. It adds the projected sheets in linear display space, then draws direct meteor light and the terrain in their usual order. The light target fits within 1600 × 1200 at Standard or 900 × 720 at Low. The projection matrix controls the angular glow, including offset inspection views. A half-float target is preferred, with a less precise byte fallback. Quality never changes the simulated paths. A taper softens folds seen edge-on. Narrow tips can still appear in tightly folded or magnified views.

**9G integration.** The [regular application](aurora-controls.md) now has permanent controls, portable configurations, automatic detection, stellar threshold changes and terrain illumination. The separate study retains its baseline comparison.

## Reproduce verification

Run `npm run check` and `npm run check:authored`. With the viewer running on its default port, run these passes separately in another terminal. The runner refuses to overwrite existing evidence.

```sh
study=http://127.0.0.1:5195/
folder=$(mktemp -d)
node tools/visual/aurora/review.ts --url "$study" --out "$folder/check" --mode check
node tools/visual/aurora/review.ts --url "$study" --out "$folder/review" --mode capture
node tools/visual/aurora/review.ts --url "$study" --out "$folder/perf" --mode performance
```

- **Check** covers Chromium, Firefox and WebKit. Use `--engine chromium` for one browser. Chromium also checks the north seam, a full turn, irregular frame schedules, recovery, off-camera flashes, the real controls and a forced byte target.
- **Capture** writes 96 matched stills across 32 scene and landscape pairs, six WebM clips and seven samples from a continuous ten-minute simulated interval. Use `--stills` to omit motion capture.
- **Performance** compares Off, B and F under the same framing at two drawing densities. Keep other GPU work idle. The [study runner](../tools/visual/aurora/review.ts) measures WebGL submissions and GPU time separately. Add `--legacy` to repeat the 9E protocol.

See the [verification record](milestone-9.md#9f-verification) for results and remaining limits.

### Frame cost

The 9F measurement uses the local review viewer in Chromium 160 on an Apple M5 with ANGLE Metal. The CSS viewport is 1280 × 800. The two buffer sizes use device pixel ratios of 1 and 2. Each method warms for 240 ms before a 1.5 second submission sample. GPU queries run separately for two seconds. The panning case turns 24° per second.

Off uses the ordinary sky, B uses the approved staged geometry and F uses the new renderer. AU scenes align the general placement. The AF scenes deliberately compare geographic placement to the staged reference. Different coverage and overlap change the cost, so these readings characterize these shots only. GPU columns below show milliseconds per frame. The added cost subtracts the Off median from the F median.

| Scene                    | Drawing buffer |     GPU Off / B / F | Added GPU F | GPU F p95 | CPU F median |
| ------------------------ | -------------- | ------------------: | ----------: | --------: | -----------: |
| AU02 · Fixed             | 1280 × 800     |  1.17 / 4.47 / 2.96 |        1.79 |      4.94 |         2.25 |
| AU02 · Panning           | 1280 × 800     |  2.32 / 4.96 / 3.91 |        1.59 |      5.71 |         3.50 |
| AU08 · Pair of fireballs | 1280 × 800     |  3.43 / 5.73 / 4.60 |        1.17 |      6.06 |         4.60 |
| AU10 · Creative storm    | 1280 × 800     |  0.57 / 5.02 / 3.20 |        2.62 |      4.67 |         3.25 |
| AF02 · Alaska curtains   | 1280 × 800     |  1.31 / 4.21 / 2.55 |        1.24 |      3.97 |         2.20 |
| AF03 · Active Alaska     | 1280 × 800     |  1.60 / 4.22 / 3.48 |        1.87 |      5.02 |         2.05 |
| AU02 · Fixed             | 2560 × 1600    |  4.29 / 7.35 / 7.73 |        3.44 |     10.51 |         2.20 |
| AU02 · Panning           | 2560 × 1600    |  6.54 / 8.89 / 9.30 |        2.76 |     12.96 |         3.40 |
| AU08 · Pair of fireballs | 2560 × 1600    | 6.72 / 10.35 / 9.57 |        2.86 |     13.29 |         4.70 |
| AU10 · Creative storm    | 2560 × 1600    |  4.43 / 8.02 / 6.47 |        2.04 |     10.08 |         4.35 |
| AF02 · Alaska curtains   | 2560 × 1600    |  3.86 / 6.62 / 6.72 |        2.86 |     10.58 |         3.90 |
| AF03 · Active Alaska     | 2560 × 1600    |  4.57 / 7.27 / 6.25 |        1.68 |      9.80 |         3.35 |

All 36 windows recorded 59.88–59.99 stellar catalog submissions/s. Every settled 200 ms pause issued zero draws. The highest 9F p95 GPU time was 13.29 ms for AU08 at 2560 × 1600. Estimated native layer resources peaked at 16.70 MiB, excluding the retained study references, driver overhead and shader programs.

The 1280 × 800 fixed curtain and creative storm met the initial targets of 3 ms and 5 ms additional median GPU time. The 2560 × 1600 cases have less margin, especially during simultaneous fireballs. These are short, warmed desktop samples. They do not establish sustained display cadence, native Safari behavior or the phone performance target.
