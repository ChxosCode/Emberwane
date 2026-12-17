# Milestone 7A.3 · Controlled rendering experiments

**Historical 7A.3 results.** The smaller halo left a more distinct moving point in the opening and fast crossings. It also changed the appearance of the enhanced train. In these historical tables, “current” refers to the 3.5% control. [7B.2](meteor-glare.md) adopted 1% for the head and short wake while keeping the persistent train at 3.5%. Use the V10 **Shared glare** comparison to reproduce the earlier coupled edit.

The [7A.4 assessment and rendering roadmap](visual-roadmap.md) follows up on the V07 residual, separates the visibility and glare decisions, and sets out proposed acceptance tests. This report preserves the original results. New study runs use [7B.1 terrain visibility](terrain-visibility.md), identify the live app lens separately and compare the fixed 7A optics against both sets of reference hashes.

## Run and review

[7E](environmental-contrast.md) adds fixed-direction measurements for both landscapes, a matched 1% Sky only treatment, and two checks after the fireball ends. V08 pairs with V15 when they share a run. V06 compares the two moonlight states. The original 7A.3 values below use the archived terrain and sample boxes.

Current runs use the [7D full-turn landscapes](panorama-production.md) and check the live 1% comparison against [7D](visual-7d.csv) in addition to the historical controls. For a matched set of landscape views, include V11 and V12 in the same run. V13 pairs fixed-time night and dawn pans.

The [7C study](exceptional-meteors.md) adds matched Classic and Spectral comparisons at 1%, two 1° shutter comparisons, a fixed-camera train sequence and individual channel clipping counts. The earlier 3.5% controls remain available.

Use the [baseline prerequisites and profiles](visual-baselines.md#capture). From the project root run any one of these commands.

```sh
npm run study:visual -- --list
npm run study:visual
npm run study:visual -- --scenes V02,V04,V08
npm run study:visual -- --stills --profile landscape --scenes V07,V15
```

The command prints the path to a new `index.html` under `visual-baselines/`. Open it directly in a browser. Keep its files together. No server is needed for review. Allow roughly 220 MiB for a complete desktop run. An optional `--out` takes a new directory path. The runner refuses to replace an existing folder. Use `--stills` to skip motion recordings and timing. The experimental shader comparisons require floating-point WebGL 2 color attachments.

1. **Start with Motion → Play both** on the opening Geminid. Watch at ordinary size, then inspect 4× detail. Try the same change on the fast crossing and the two faint events. The clips start together, but each uses an independent recording clock. Use the lossless frames for simultaneous comparisons.
2. **Change sample** to +138 ms on V02 and select No wake. At the primary sample, follow the comparisons through 50 ms box, 16 ms box and Instant. The left side names the appropriate parent for each change. Selecting the shorter exposure automatically sets up the correct longer exposure on the left.
3. **Check V08 and V15** at the same UTC. Inspect Soft highlights, Wider glow, Sky flash only and No environment flash. Then inspect End +180 ms. V13 has a separate 360° pan with astronomical time held fixed. Open any still at native resolution or choose Matched sky for its no-flight reference.
4. **Read the evidence.** The [desktop CSV](visual-7a3.csv) freezes the measured results. The generated `manifest.json` contains the trial recipes, device, scene, camera, timestamps, image hashes, playback counts, optical measurements and independent lag study. An interrupted run has no complete manifest. Repeated image hashes within one scene can point to the same file.

## Ordinary heads and glare

The [first-pass references](visual-references.md#1-motion-before-shape) prioritize perceived direction and the natural difference between a crossing and a near-radiant event. At fixed brightness, shutter, wake and core width, the glare trial moves 2.5 percentage points from the broad wings into the core. Core, envelope and glare change from **86.5 / 10 / 3.5%** to **89 / 10 / 1%**. No light is added.

| Scene at primary time | +10 footprint, current → 1% | +50 core, current → 1% | Core aspect, current → 1% |
| --------------------- | --------------------------: | ---------------------: | ------------------------: |
| V02 opening           |                   627 → 291 |                77 → 73 |               1.57 → 1.52 |
| V03 faint             |                     77 → 71 |                17 → 17 |               2.19 → 2.19 |
| V04 fast              |                   962 → 589 |              139 → 124 |               1.75 → 1.91 |
| V05 near radiant      |                     75 → 69 |                13 → 13 |               1.17 → 1.17 |
| V06 moonlit           |                    101 → 98 |                22 → 23 |               3.12 → 3.33 |
| V06 Moonlight off     |                   385 → 246 |                58 → 58 |               2.19 → 2.19 |
| V07 prairie           |                 1,006 → 632 |              137 → 122 |               1.48 → 1.58 |

The +10 bounding rectangle shrinks from 28 × 32 to 18 × 26 pixels on V02 and from 34 × 40 to 26 × 36 on V04. At normal playback the outer glow looks less like a circular object moving down the sky. V04’s upper-right trace is easier to distinguish. V02’s brighter core by itself becomes slightly rounder. The evidence for this change is the reduced competition from the outer light. It would be inaccurate to say every core becomes more directional.

V03 and V05 retain their contrasting shapes. Their maximum display increments rise by about one and two levels respectively. Neither develops pure white pixels. The Moon still reduces V06 contrast markedly. Check these judgments with viewers who have not been told when or where the meteor appears. These measurements cannot tell us how many people would notice a given flash.

## Shutter, wake and material lag

The shutter comparison starts at the current 3.5% glare. Each step changes one factor. A second no-wake pair at 1% tests whether the conclusion depends on the optics.

| Treatment                   | V02 core aspect | V04 core aspect | V09 core aspect |
| --------------------------- | --------------: | --------------: | --------------: |
| 50 ms tapered, 12% wake     |            1.57 |            1.75 |            5.72 |
| 50 ms tapered, wake off     |            1.34 |            1.26 |            5.03 |
| 50 ms rectangular, wake off |            1.38 |            1.39 |            6.03 |
| 16 ms rectangular, wake off |            1.02 |            1.06 |            1.71 |
| Instantaneous               |            1.02 |            1.05 |            1.00 |

At +98 ms relative to V02’s primary sample, the +10 area falls from 86 to 21 pixels without the wake. At +138 ms, about 62 ms after physical emission ends, 47 pixels remain with the wake at **either** glare share. Both no-wake cases exactly match their sky. At +258 ms all four agree with the background. Switching the wake off shortens the last visible trace. Shortening the shutter also makes these two moving sources rounder at maximum. Preserve the short trace and reserve the faster shutters for inspection.

**What looks like fragmentation?** Use the [lag calculation](../tools/visual/lag.ts) on the same seeded particle. It compares the V09 split at its own peak with continuous erosion at +1.018 s from entry. These are central 90% angular spans in arcminutes before optical blur, with a level horizon and the same extinction.

| Solution     | Instant |  16 ms | Tracked 16 ms | Tapered 50 ms, wake off | Observation |
| ------------ | ------: | -----: | ------------: | ----------------------: | ----------: |
| Timed split  |       0 | 12.545 |             0 |                  31.997 |      34.744 |
| Late erosion |   3.090 | 12.540 |         3.236 |                  32.600 |      39.100 |

Tracking removes the motion of the coincident split but leaves the physically lagging grains separated. Do not infer fragment spread from an elongated V09 image. Keep particle geometry independent of the apparent trail.

## Highlights, dynamic range and bloom

The full-frame V08 flash extends well beyond the head. For that scene, compare the central area brightened by at least 150 levels. White and clipped counts below use the whole +10 footprint.

| V08 at peak               | Core pixels | Core aspect | Pure white | Any RGB channel clipped | Core RGB spread |
| ------------------------- | ----------: | ----------: | ---------: | ----------------------: | --------------: |
| Classic, current          |       1,393 |        1.13 |        319 |                     989 |           39.72 |
| Classic, 1% glare         |       1,011 |        1.22 |        265 |                     620 |           44.64 |
| Classic, soft highlights  |       1,393 |        1.13 |        101 |                     989 |           55.24 |
| Classic, wider glow       |       2,638 |        1.02 |        285 |                   1,645 |           50.03 |
| Spectral, current         |       1,518 |        1.12 |        712 |                   1,125 |           52.78 |
| Spectral, soft highlights |       1,518 |        1.12 |          0 |                   1,125 |           78.53 |

- **Soft highlights.** Above a meteor gray level of 0.72 the probe uses `0.72 + 0.22 × (1 − exp(−(gray − 0.72)/0.22))` before tint and additive compositing. The white patch shrinks, yet the count of pixels with at least one clipped channel stays the same. In Spectral the center becomes noticeably greener. Compare each treatment within its own color mode, since spectral emission can also change the flash. A smaller white count alone is a poor reason to change the response.
- **Wider glow.** Increasing only the broad Gaussian width by 60% at fixed normalized share nearly doubles the V08 bright core area and makes it rounder. It also expands the V04 +10 area to 1,637 pixels. Reject this direction for the default. This tests the visual effect of wider optical scatter in the existing linear sweep. There is no new thresholded full-screen bloom pass.
- **Clamped sum.** The existing renderer accumulates meteor light in a half-float target. The diagnostic caps its scalar at one after accumulation, scaling the color vector by the same amount before the detector factor. The peak V02, V04 and V08 PNGs match their controls exactly. The present response already compresses that range heavily. This does not simulate per-sample byte quantization, a scene-wide linear pipeline or a physical HDR display. Keep the existing precision. These results give no reason to commit to a scene-wide conversion yet.

## Light beyond the camera

The V15 sky, exposed ridge and dark foreground use the [three fixed 32 × 32 patches](visual-references.md#how-much-of-the-environment-changes). Their signed mean display changes at peak distinguish the separate contributions.

| V15, source behind the camera |    Sky |  Ridge | Foreground |
| ----------------------------- | -----: | -----: | ---------: |
| Sky and terrain flash         | +10.80 | +53.75 |      +0.35 |
| Sky flash only                | +10.80 |  +0.05 |       0.00 |
| Environment flash off         |   0.00 |   0.00 |       0.00 |

With no terrain response the ridge loses almost all its lift while the sky patch keeps its brightness. Looking toward the source in V08, the sky patch stays at +27.53 when terrain lighting is disabled. Preserve the separate responses. V08 and V15 use one 1 kg trial at the same physical times, including a new sample at flight end plus the full 180 ms optical history. At this last sample all V15 pixels match the sky. In V08 no pixel reaches +10, although a smaller difference remains elsewhere in the all-sky image. This tests an optical return to darkness. The scientific observer’s delayed sensitivity response is a separate [Recovery study](recovery.md).

## Cross-checks before changing any default

**Train.** The shared [train renderer](../src/renderer/trains.ts) also consumes glare settings. Lowering glare reduces the +10 footprint at 60 s from 11,776 to 9,688 pixels at fixed 40× gain. The 30 and 120 s images change as well. The dedicated head highlight and wider-glow probes leave the train captures identical. A future ordinary-head adjustment should preserve the train reference or present the train change for separate review.

**Terrain.** The V07 scientific ray is blocked in Mountain Valley on every profile. The residual depends on the projected terrain edge. Counts below are device pixels, comparable only within the same row.

| Capture                     | V04 +10, current → 1% | V07 blocked +10, current → 1% | V07 blocked +50, current → 1% |
| --------------------------- | --------------------: | ----------------------------: | ----------------------------: |
| Desktop, 1280 × 800, DPR 1  |             962 → 589 |                       77 → 33 |                         0 → 0 |
| Retina, 1280 × 800, DPR 2   |         3,241 → 1,776 |                     257 → 110 |                         0 → 0 |
| Portrait, 390 × 844, DPR 2  |         3,268 → 1,806 |                     244 → 103 |                         0 → 0 |
| Landscape, 844 × 390, DPR 2 |         3,115 → 1,594 |                     244 → 127 |                       25 → 24 |

On the short landscape viewport a small spot remains amid the trees just left of center. Its peak increment falls only from 85.47 to 83.19. Glare reduction cannot resolve that issue. Compare terrain filtering, optical spread and the canonical obstruction ray before changing visibility. Preserve the V07 prairie control and the blocked scientific reading. The V13 pan still reveals the repeating terrain every 120°. Leave that asset issue with landscape refinement.

**Quiet sky.** Every tested treatment in V01 and V11–V14 preserves the original no-flight image at each bearing. The pan rotates the observer at 40°/s for nine seconds with the sky paused. It makes the repeated skyline visible without changing the solar direction in the world.

## Reproduction and limits

The recorded desktop run used Chromium 160.0.8195.19 with ANGLE Metal on Apple M5, Node 26.13.1 and a 1280 × 800 viewport at DPR 1. The generated capture page hash begins `be4a2e37ff7e`. It covered 44 sample positions, including the two later fireball frames. There were 44 current-rendering rows and 185 alternatives, plus 17 recordings. After a second complete run the stills, hashes and all 229 rows agreed exactly. All 42 shared samples and their 35 available background frames matched 7A.1. A preliminary build using a uniform to bypass the experiments changed rounding in some control frames. It was discarded. The final runner switches shader source only for the individual diagnostics.

In a fresh 1× playback pass without recording, catalog draws averaged 60.0/s in the quiet interval and 59.9/s around the opening crossing. The 95th-percentile intervals were 17.8 and 18.4 ms. No catalog or meteor draws occurred during the 20 settled paused callbacks. These are submission timings for the current rendering. They do not measure GPU completion, variant costs or thermal stability. Recording cadence varies independently, including 156 versus 162 recorded frames for the V04 control and reduced glare pair.

The [study runner](../tools/visual/study.ts) records each scene in a fresh Chromium page. It derives each [treatment](../tools/visual/variants.ts) from the original lens, holds UTC, camera, terrain, seed and gain fixed, and checks metadata against the flight-disabled control. It also moves the camera and playhead away, restores the initial treatment and requires an exact replay of the primary PNG. The [temporary build plugin](../tools/visual/probes.ts) checks the renderer insertion points and leaves the control shader source unchanged. Ordinary builds do not include these probes.

The [measurements](../tools/visual/diagnostics.ts) use the same display luma and measurement regions as [7A.1](visual-baselines.md#what-the-numbers-mean). +10 and +50 count positive increments. Core aspect divides the major by minor RMS spread of qualifying pixels, with equal weight per pixel. Near one means roughly round. Core RGB spread is the mean difference between the highest and lowest displayed channels inside that threshold. It can be affected by background, exposure and clipping. It is not a composition measurement. The CSV’s `parent` identifies the paired treatment. `equalsControl` always compares against the current rendering at that instant.

A desktop run checks against the historical PNG hashes. Review any reported differences before interpreting a trial. Exact cross-device identity is not expected. Portrait, landscape and Retina here are Chromium viewport and pixel-ratio tests on the same computer. Recordings and submitted-frame timing are separate. Use the matching stills for measurement and the motion clips for visual judgment. No blinded human observation test has been performed.
