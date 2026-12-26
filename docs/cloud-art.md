# Phase D.1.5 · Volumetric cloud artistic redevelopment

**Review complete. Evolved at Balanced 448 is the D.2 baseline.** Run `npm run study:clouds` and open [D.1.5](http://127.0.0.1:5196/?phase=d15). If you choose another port, append `?phase=d15` to the address the server prints. A new server takes a snapshot of the source. Restart after edits.

The study opens paused on CL02 Daylight at +8 s over Open Prairie. Look just above the tree on the left, where the low bank rolls overhead. It starts on Evolved. Press **1** for Original B, **4** for Evolved and **S** to compare them. The main app still uses its existing skies.

## Compare the skies

| Key | Candidate  | What changes                                                                                                                                                |
| --- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Original B | The [Phase A hybrid](cloud-study.md) keeps its native atmosphere, weather and seed. Some original scenes include high ice. The opening has only low clouds. |
| 2   | Current    | The [D.1 renderer](cloud-direct.md) uses Specialized, or Sculpted on CL03, with the study’s shared low weather.                                             |
| 3   | Revived    | The original low cloud shapes, wind and seed mapping run under Phase B air with D.1 direct transmission.                                                    |
| 4   | Evolved    | A connected volume has more relief underneath, varying crown height, selective edge detail and softer shadow transitions.                                   |

- **Play and switch.** The camera, clock, rate and ongoing replay stay shared. Original B parks modern settings and edits. Wait ten seconds in the reference and a drifting bank will be ten seconds farther along on return. **H** hides the controls. **R** replays up to 15 seconds.
- **Pause and split.** Press **S** or choose **Compare candidates**. Each side gets its own complete render, including the light that reaches the observer. Drag the handle or focus it and use the arrow keys. Swap to inspect the right candidate. Closing or playing keeps the left sky.
- **Measure.** Choose a modern candidate and open **Adjust → Readings**. In a split the readings belong to the left side. Use CL06, CL22 or CL43 to measure the Geminid. Visit each peak, then use the brackets to step. **M** returns to the modern cloudy peak there, or the scene key moment elsewhere. Measurements are independent of display quality.
- **Compare quality live.** Close the candidate split, select a modern sky and open **Adjust → Lab → Compare quality live**. The two profiles now share the same physical field. Choose Balanced 448, Linear 384, Detail 512 or High 640 at the top. Return to one view for GPU timing. **T** shows transmission, **C** a dense reference, **O** clear sky and **B** the selected profile.

### After the review

**High 640** is available under **Adjust → Lab → Rendering** on all three modern candidates. It uses the same fixed texel filter as Detail 512. Only the cloud buffer cap changes. At 1280 × 800, High renders 640 × 400 cloud pixels, compared with 448 × 280 for Balanced. Smaller drawing buffers stay at their native size. The 64 sample cap, direct light calculation, seed, cloud geometry and scientific readings stay the same. The earlier four profile benchmark and historical viewer menus retain their settings.

Evolved keeps its wider lighting probes and foreground folds. The extra modulation of indirect light fades toward Revived’s softer fill, by up to 20% in dense interiors. This is an artistic adjustment. It does not change the direct beam or the weather. CL21 uses the same placed clouds across the modern candidates and is useful for judging this difference.

## Weather and placement

Use **Adjust → Weather** to select Clear, Sparse, Scattered, Broken or Heavy broken. Change coverage, formation size, development, wind speed or the direction the wind travels. Regenerate changes the seed. The [control mapping](../tools/visual/clouds/artWeather.ts) derives thickness, base altitude, optical depth, evolution, clustering and erosion. Larger coverage values have a lower ceiling for small, tall formations that overlap along shallow sightlines. The coverage label describes artistic intent. It is not a percentage of visible sky.

**Regions** allows up to eight placements. Tap the sky, click or press Enter to place at the center. Resize, adjust strength, pin or move a cloud or clearing. Clearings take priority. Clouds you place still appear at zero generated coverage. Wind and preset changes preserve the position of drifting edits at the moment of the change. Selecting another scene or resetting the scene replaces the weather and edits.

Full overcast is reserved for diagnostics. In scenes outside the everyday ranges, choose a preset to use the ordinary sliders. Original B always retains its own weather. Two modern skies use the same inputs, but reshaping the density can move an opening and change the received peak.

## Review route

| Scene                                                | What to inspect                                                                                                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CL02 · Daylight                                      | The reference bank and open sky. Revived uses the Phase A low inputs and seed 153. The still gallery also includes consecutive modern seeds 154–156.        |
| CL03 · Valley banks                                  | The line of shadow over the ridge and the size of the opening. Only the original has upper streaks.                                                         |
| CL17 · Overhead cells and CL39 · Drifting canopy     | Look up at the joins between billows. Run at 10×, then pause and turn.                                                                                      |
| CL40 · Heavy broken sky                              | Follow the largest opening across the sky. Look for longer closures after regeneration.                                                                     |
| CL04 · Last light and CL42 · Approaching sunset      | Try 60×. Compare the light on the low bank with the original high ice at dusk.                                                                              |
| CL41 · Moonless passage and CL07 · Northern curtains | Notice missing stars and the silhouette crossing the aurora.                                                                                                |
| CL06 · Moonlit Geminids and CL43 · Moonlit bank      | CL06 retains modern seed 126. CL43 uses the original low settings and seed 2, which puts the Moon at the edge of a cloud.                                   |
| CL22 · Passing window                                | The moving gap through full cover is a controlled modern fixture. Original B has its own unedited weather.                                                  |
| CL21 · Authored group and CL24 · Side-lit towers     | Inspect local additions against the generated bank. The modern candidates share the local placement model.                                                  |
| CL36–38                                              | The star, fragment and train examples use low placements. The [original D.1 examples](http://127.0.0.1:5196/?phase=d1) retain their high veil and openings. |

## How the comparison works

The [study renderer](../tools/visual/clouds/artRenderer.ts) reuses one observer. The paused comparison renders the right candidate independently, copies the finished pixels to a temporary canvas, restores the left inputs and draws the left sky. A divider move changes only the visible fraction of the copy. Camera or weather changes redraw both. Ordinary playback removes the copy. Live quality comparisons retain D.1’s single source path.

[Revived and Evolved](../src/simulation/clouds/artistic.ts) evaluate density from world position, seed and simulation time. The [GPU field](../src/renderer/clouds/field.glsl) mirrors the CPU and uses the same texture bytes. The original used steps of 1/255 and the modern volume uses 1/256. The new paths account for this and preserve Phase A’s octave offsets through long seeks. Evolved lets thick billows descend, varies development with age and reduces fine erosion in dense interiors.

[Underside lighting](../src/renderer/clouds/advanced.glsl) spreads the two sky probes farther apart near the base. Coarse billows and smaller folds moving with the same wind modulate indirect fill. A direct ray still traverses the physical volume once. The [skip test](../src/renderer/clouds/bounds.glsl) allows cloud down to the floor, includes lean and uses the new warp frequencies and conservative mask limits. The extra shader branches compile only for the artistic study.

## Local evidence

The original comparison below predates the softer fill and High 640. It used the four candidates at the reviewed settings. The updated checks also verify the Evolved opening, 640 × 400 solo buffer, both orders of the 640 / 448 split and the unchanged CL22 peak after a quality switch. The timing runner now includes High 640 in addition to the original cases.

Chromium and WebKit compared each half of a paused pair with its standalone capture in CL02 and CL06. They also exercised edit recovery, a three-hour round trip, reading invalidation, the live quality split and compact layouts. On Chromium at 1280 × 800 the opening matched the archived CL02 Prototype B PNG byte for byte. This result applies to the tested Mac.

Each new generator had 192 CPU and GPU sample comparisons and 1,536 rays comparing fixed sampling with empty intervals skipped. No sampled transmission changed with skipping. The largest CPU and GPU transmission difference was 0.155 percentage points. Tests compare finite samples and do not prove that every ray converges.

| Received peak relative to clear |   Current |   Revived |   Evolved |
| ------------------------------- | --------: | --------: | --------: |
| CL06                            |  −3.25 ms | +23.06 ms | +22.69 ms |
| CL22                            | −78.16 ms | −82.84 ms | −76.78 ms |
| CL43                            | +49.56 ms |  +3.50 ms |  +0.16 ms |

The same meteor emitted the same light in all nine trials. The 320-step measurement with a 0.5 ms sweep differed from its own 1,280-step, 0.2 ms comparison by at most 0.551 ms and 0.00014 mag. A positive shift means the received peak moved later.

### Open sky

The [offline sweep](../tools/visual/clouds/assessArtWeather.ts) tested 16 uncurated seeds at six one-minute intervals starting at zero. Each snapshot used 768 equal-area directions and 32 samples per ray without terrain or local edits. Here a clear ray transmits at least 95% of direct light. The viewer’s existing coverage snapshot separately counts directions losing at least 9.52% and excludes blocked terrain.

| Heavy broken | Mean clear sky | Mean largest opening above 20° | Snapshots with no clear ray |
| ------------ | -------------: | -----------------------------: | --------------------------: |
| Current      |          19.5% |                          15.7% |                      0 / 96 |
| Revived      |          16.6% |                          13.7% |                      0 / 96 |
| Evolved      |          18.3% |                          14.9% |                      0 / 96 |

Both columns use the whole hemisphere as denominator. The largest opening counts neighboring clear samples on the sky grid. Evolved had seven snapshots with no connected opening larger than 1% above 20°, including a run of four sampled minutes. At maximum size and development, Revived had one snapshot without a clear ray. The 15–20% target applies to the average heavy preset. No camera, wind or meteor triggers an automatic clearing.

### Live playback

Short Chromium runs on Apple M5 through ANGLE Metal used a 1280 × 800 viewport at both pixel densities. Each of 48 combinations had separate half-second windows for pacing and GPU time. Across these windows the viewer submitted 59.89–60.12 frames per second. The longest 95th percentile interval was 17.7 ms. This measures submissions on a warmed desktop, not sustained playback or phone performance.

| Scene                  |      Current |       Revived |       Evolved |
| ---------------------- | -----------: | ------------: | ------------: |
| Daylight               | 8.07 / 10.18 | 12.64 / 11.03 | 13.26 / 10.55 |
| Moonlit Geminids       |  6.22 / 6.13 |  6.34 / 12.57 |  5.98 / 10.99 |
| Heavy broken           | 7.23 / 10.68 |  6.40 / 12.31 | 11.72 / 10.89 |
| Heavy with eight edits | 12.56 / 9.30 | 12.00 / 12.23 | 11.59 / 12.94 |

Values are whole draw GPU medians in milliseconds at 1× / 2× with Balanced 448. The edited case maximizes size, development and wind. The runner also includes a clear control, Linear 384 and Detail 512. These are single windows with different amounts of visible cloud. Evolved sometimes cost more than Current, especially in daylight at 1×. A general speedup has not been demonstrated.

### Reproduce the study

Use a fresh evidence directory. Run the browser jobs serially with the study server running. If needed, append `--url http://127.0.0.1:<port>/` to each browser command.

```sh
root=release-evidence/cloud-d15
mkdir -p "$root"
npm test -- src/simulation/clouds src/renderer/clouds tools/visual/clouds
npm run verify:art -- --out "$root/science"
npm run verify:direct -- --out "$root/archived-science"
npm run assess:art -- --out "$root/openness.json"
npm run check:art -- --out "$root/chromium"
npm run check:art -- --engine webkit --out "$root/webkit"
npm run review:art -- --mode capture --out "$root/stills"
npm run review:art -- --mode motion --out "$root/motion"
npm run review:art -- --mode timing --out "$root/playback"
```

Open `stills/index.html` or `motion/index.html` with the images alongside. The 21 comparisons include three consecutive uncurated daylight seeds. The synchronized recordings include a frozen weather pan, a canopy drifting at 60× and a 1× Geminid crossing with additional precise peak frames. The gallery offers scrubbing and quarter speed.

The study selection is complete. [D.2](cloud-interaction.md) combines environmental illumination, background brightness, detection and Recovery in the study. [E.1](cloud-integration.md) integrates presets and persistence into observations. This study does not publish a build.
