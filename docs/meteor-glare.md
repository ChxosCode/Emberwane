# Milestone 7B.2 · Meteor heads and persistent trains

**Refined now assigns 1% of head and prompt wake light to broad glare. The persistent train retains 3.5%.** At ordinary scale the moving tip is clearer in the fast crossing and the opening meteor loses much of its round halo. The narrow trace on the fading side remains. This is a presentation choice based on the recorded sequences and matched stills. We have no blinded human result establishing that the setting improves detection.

## Watch before comparing

With the [baseline dependencies](visual-baselines.md#capture) installed, run the following command.

```sh
npm run study:visual
```

Open **first-pass.html** from the printed folder in a browser with VP9 WebM support. Leave the tab visible and use a comfortable display brightness. Some clips include a bright flash. Press **Play clip** once per trial. Record what appeared, which way it moved and what remained. There are no markers, time cues or treatment labels during playback. The results reveal the settings after the last answer. Answers stay in the tab unless you choose **Save results** to write a local JSON file.

Open **index.html** afterward. Compare **Head glare · 1%** with the frozen **7A optics · 3.5%** at 1× first. Then check the exact same UTC in stills. In V10, select **Shared glare · 1%** to see what would have happened if the same change had been applied to both layers.

<details>
<summary>Trial design and scoring</summary>

The [session builder](../tools/visual/firstPass.ts) interleaves three trials for each of V02, V03, V04, V05 and V08. Two show the same flight at 3.5% or 1% head glare. The other disables the flight layer for the same UTC interval, scene and view. Each scene appears once per round. Where multiple scenes are available, the last scene in a round never starts the next. Presentation order varies independently of the seeded sky. A generated session retains its order, including on restart.

The two primary crossings and the faint pair are each checked against their expected screen motion. The V04 diagonal is shallow relative to vertical, so either down or down-left counts. V05 moves only about 0.3° and allows a nearly stationary flash or rightward motion. A missed light and an incorrect direction are separate outcomes. The no-flight group measures false reports. Uncertain and interrupted trials have their own counts. Free text and the description of the trace remain qualitative.

Playback uses independent wall-clock recordings, so frame cadence and compression can differ. Conditions repeat and a viewer can recognize the background. Treat the results as a personal first impression. Automated form tests use scripted choices and supply no observer evidence.

</details>

A focused run can use `npm run study:visual -- --scenes V02,V04,V05,V08`. Only scenes with matched clips enter the first pass. A stills-only run or a selection without those scenes produces the comparison page alone. The original 7B.2 study contained 237 measured rows and 22 recordings, including five no-flight clips and the V13 pan. [7C](exceptional-meteors.md) adds color, shutter and train comparisons. The glare test keeps the same trial selection. Keep the generated files together.

## How inheritance works

[Appearance version 4](../src/simulation/appearance/index.ts) redistributes the original 2.5 percentage points from broad glare to the core. Head and wake weights are 89% core, 10% envelope and 1% glare. The 0.72 px core width, 50 ms tapered shutter, 12% wake share and 32 ms decay are unchanged. Selected and background sources use one optical profile per frame at all brightnesses. No new render pass, shader threshold or physical model is needed.

The [train renderer](../src/renderer/trains.ts) uses its own 3.5% default until the active slot records an explicit glare edit. Refined still shares core width and envelope. Editing **Glare** applies that choice to both layers, even at zero or when returning to 1%. The effective train setting appears below the light allocation bar. Reference retains the original train optics and leaves the user's Refined settings available on return. The 40× boost, spectral source and Recovery eye glare stay independent.

[A/B slots](../src/observer/useAppearance.ts) carry the optional train override with their immutable settings. Copy and experiment restoration preserve it. Reset restores inheritance along with that slot's original shutter and lighting. The [comparison instructions](appearance.md) explain how to return to 3.5% with five keyboard steps.

## What changed in the captures

The [7B.1 control](visual-7b1.csv) and [7B.2 live baseline](visual-7b2.csv) each match all 42 corresponding desktop samples in the separate study. All 35 sky controls match across builds. The study uses the same corrected [terrain visibility](terrain-visibility.md) and fixes the train share at 3.5% in both head treatments. A separate V10 trial deliberately changes the train alone. The old 7A results remain available.

| Desktop scene        | Pixels ≥ +10, 3.5% → 1% | Pixels ≥ +50, 3.5% → 1% |
| -------------------- | ----------------------: | ----------------------: |
| V02 opening          |               627 → 291 |                 77 → 73 |
| V03 faint            |                 77 → 71 |                 17 → 17 |
| V04 fast             |               962 → 589 |               139 → 124 |
| V05 near the radiant |                 75 → 69 |                 13 → 13 |
| V06 moonlit          |                101 → 98 |                 22 → 23 |
| V06 Moonlight off    |               385 → 246 |                 58 → 58 |
| V07 behind the trees |                   0 → 0 |                   0 → 0 |

These are device pixels measured relative to the same background. At +138 ms from the opening primary frame, both have 47 pixels above the +10 threshold. At +258 ms both match the sky. The fast crossing's core aspect increases from 1.75 to 1.91. The opening core becomes slightly rounder, from 1.57 to 1.52. The reduced outer light helps separate the head from its surroundings while allowing a short near-radiant event to look point-like.

The V08 fireball's +150 core drops from 1,393 to 1,011 pixels. Its isolated response remains very bright. In V15 the off-axis peak image is identical to 7B.1. The V10 frames at 30, 60 and 120 seconds are byte-identical to their 7B.1 counterparts at 40×. At 60 s the train retains 11,776 pixels above +10. A manual 1% train override reduces this to 9,688.

The [mixed-frame test](../e2e/mixed-optics.spec.ts) compares the two linear render targets independently before display compression. At both normal and 40× gain, the train retains its isolated contribution alongside an inspected or background flight. A deliberate edit changes the appropriate contribution, and Reference fallback and reset restore the original train. The [renderer tests](../src/renderer/trains.test.ts) also check the profile weights on the byte path.

```sh
npm test -- src/observer/optical-settings.test.ts src/renderer/trains.test.ts tools/visual
npm run test:e2e -- e2e/appearance.spec.ts e2e/mixed-optics.spec.ts e2e/trains.spec.ts
npm run baseline -- --stills --out visual-baselines/head-review
diff -u docs/visual-7b2.csv visual-baselines/head-review/measurements.csv
```

Use a fresh output path. Compare exact hashes only within a matching browser, device and drawing resolution.

## Viewport and playback checks

The fast crossing’s +10 footprint also shrank on the Retina (3,241 → 1,776), portrait (3,268 → 1,806) and landscape (3,115 → 1,594) profiles. Each uses a different pixel grid. Compare each profile to its own control. The obscured V07 still matched its no-flight sky in all four profiles.

[Six production runs](visual-7b2-timing.csv) repeated the [7A.4 protocol](visual-roadmap.md#performance-and-release-checks) at 1280 × 800 CSS pixels on Apple M5 with Chromium 160 and ANGLE Metal. Median catalog submissions during the crossing were 60.1/s at DPR 1 and 60.0/s at DPR 2. The corresponding median p95 intervals were 17.3 and 17.5 ms. All six settled pauses had zero catalog and meteor draws. The figures describe short browser submission tests on this computer. Thermal behavior and physical phone performance remain unmeasured.
