# Milestone 7E · Contrast and environmental illumination

**Keep the current light response and leave delayed adaptation in Recovery.** Turning away from the 1 kg Geminid still reveals a flash on the terrain. The valley's exposed rock brightens much more than its shaded foreground. The open prairie spreads the light across the meadow. The same exposure ends cleanly in both scenes, and the quieter sky controls retain their earlier contrast.

## Try it in the simulator

1. Choose **Explore → Explore a fireball**. The Chicago example pauses at 08:01:28.297 UTC on December 14, 2026. This is a hypothetical 1 kg mass trial on a 110.734 mg entry, with 11.44 MW of emitted optical power at peak.
2. Choose **Look away** on the flight card. The camera faces the opposite bearing at a low elevation. Try **Flash on** to disable the atmospheric and landscape lighting, then **Flash off** to re-enable it. Pressing **B** also pauses and switches between appearances.
3. Choose **Restore view**. The camera, field of view, follow state and path guides return to their previous settings. The cursor stays at the time you chose.
4. Open **Illumination → Landscape**. Compare **Sky only** with **Sky + landscape**. The panel indicates when there is no longer any flash in the shutter. The meteor's short wake can still be visible. Use **Observing conditions → Landscape** to try the other panorama.
5. Select **After flight → Study recovery** to examine how a modeled observer's sensitivity evolves. **Leave example** restores your earlier observation and saved experiment.

For this guide, slot A uses Physical illumination with Sky + landscape. Slot B switches environmental illumination off, retaining the same optics, surface settings and 50 ms tapered shutter. The direct meteor, its wake and neighboring flights remain enabled. Changes to sky brightness can still change the apparent contrast of the meteor. Neither the physical solution nor the visibility report changes when switching slots.

The quick toggle is available while those two appearances differ only in the flash setting. Once you make independent edits, **Lighting** leads to the full editor. **Try 1 kg** from a manual inspection preserves the other appearance. Ordinary flights keep their existing defaults.

## Reproduce the comparison

```sh
npm run study:visual -- --scenes V08,V15,V01,V06,V14
npm run study:visual -- --stills --scenes V08,V15,V01,V06,V14 --profile portrait
```

Use the [capture setup](visual-baselines.md#capture). The first command creates a local review with 24 samples, 171 measured frames and 20 clips. Open the generated **index.html** and choose **Motion → Play both**. The two views use independent recording clocks. Use the lossless stills for exact timing. Choose **Sample areas** to locate the readings on each frame.

- **V08** faces the meteor with a 72° field. **Toward and away** pairs that view with V15 at the same UTC and emitted power.
- **V15** faces south with a 36° field. Compare the flash with the direct meteor alone or select **Sky only** to isolate the terrain response. Each sample has a Valley and a Prairie version. The fixed V15 camera is at 180° so the historical comparison remains reproducible. The in-app shortcut faces directly opposite the light, near 170° at peak.
- **V01**, **V06** and **V14** check the quiet sky, a meteor under moonlight, and the dark lanes of the Milky Way.

The [desktop CSV](visual-7e.csv) identifies the instant, landscape, lens and treatment. The current Classic treatments are `glare` for both sky and terrain, `currentSky` for the sky alone, and `directClassic` for the same direct flight with environmental light disabled. All three use 1% head glare. The historical 3.5% probes remain available separately.

## Where the light lands

The following table records the 7E results. [7G.2](panorama-production.md) re-registered the exposed rock and grass samples on the painted landscapes. The original terrain readings are historical.

The earlier fixed desktop sky patch at x = 1200, y = 360 fell on rock after the new valley was installed. The [registered samples](../tools/visual/diagnostics.ts) now project fixed world directions. Each square spans 2% of the drawing-buffer height, or 16 × 16 pixels at 1280 × 800. Tests check every sampled ray against the correct obstruction mask at all four viewport profiles.

| View                  | Sample     | Azimuth | Elevation | −200 ms |  Peak | +100 ms |
| --------------------- | ---------- | ------: | --------: | ------: | ----: | ------: |
| V08 · both landscapes | Sky        |    334° |       46° |   39.00 | 44.86 |   42.56 |
| V15 · both landscapes | Sky        |  185.8° |       15° |    8.61 | 13.63 |   12.90 |
| V15 · Mountain Valley | Rock       |  185.8° |      5.3° |   45.84 | 57.65 |   55.61 |
| V15 · Mountain Valley | Foreground |  185.8° |       −8° |    1.14 |  1.84 |    1.74 |
| V15 · Open Prairie    | Meadow     |    177° |     −2.5° |   34.50 | 45.81 |   43.20 |
| V15 · Open Prairie    | Foreground |    177° |     −5.5° |   22.35 | 31.49 |   29.34 |

The table gives mean signed increases in 8-bit display luma relative to the flash-off treatment. Each CSV patch is measured against its no-flight background. Subtracting the matching flash-off reading cancels that background. These values describe the displayed image. Use **Surface** for the physical reference-plane estimate.

The [lighting checks](../tools/visual/lightingChecks.ts) require the same sky response with or without terrain lighting and the same ground readings in Sky only and Off. Each comparison allows 0.01 display levels for patch means. The source rises from 7.26 MW to 11.44 MW and declines to 9.54 MW across these three samples. In both panoramas the sky and exposed ground follow that ordering.

## Return to darkness

At **end +50 ms**, the environmental shutter has cleared. All three Classic lighting treatments produce identical full frames. V08 still contains the prompt wake. At **end +180 ms**, that wake has also cleared. V08 over the prairie still differs from the no-flight background by up to 9.93 display levels on desktop. The matched flash-off frame contains the same faint signal. The checks explicitly reject erasing that remaining light.

Recovery keeps its own gaze, exposure history and sensitivity. There is no added global exposure animation or camera-dependent brightness adjustment in ordinary playback.

## Sky controls

The [contrast checks](../tools/visual/contrast.ts) divide a central square spanning 40% of frame height into 100 cells. The background is the median of the cell medians. Stellar peak contrast is the 90th percentile of each cell's maximum above its median. On V14 the lane reading compares a central dark cell with the average of its neighbors on the same row.

| Desktop view    | Background | Contrast reading                                       |
| --------------- | ---------: | ------------------------------------------------------ |
| Quiet sky       |      13.15 | 79.01 stellar peak contrast                            |
| Moonlight on    |      47.12 | 100.56 peak meteor increase                            |
| Moonlight off   |      11.94 | 231.54 peak meteor increase                            |
| Galactic center |      31.15 | 129.35 stellar peak contrast and 12.92 lane depression |

Across desktop, Retina, portrait and short landscape, moonlight leaves 43–52% of the unlit meteor contrast. The lane depression stays between 12.56 and 12.92 levels. These are regression measurements for fixed scenes, independent of the model's sighting probability. Phone layouts were emulated in Chromium on the same Apple M5. All ten shared desktop stills and their available sky controls match [7D](visual-7d.csv) byte for byte.

Run `npm run check`, `npm run bench:illumination`, `npm run bench:surfaces` and `npm run bench:perception`. The [guided browser tests](../e2e/fireball-light.spec.ts) check that switching view and light preserves the time and physical reading, that each view replays exactly, and that touch controls can restore the parked observation.
