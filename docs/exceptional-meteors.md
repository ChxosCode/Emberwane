# Milestone 7C · Fireballs, breakup and persistent trains

**Keep the existing highlight curve and optical defaults.** At the 1 kg trial's peak on desktop, softening highlights reduced pure white while leaving just as many pixels clipped in at least one channel. It did not improve the shape or motion of the bright core. Both color modes follow the projected track. This study changes how to inspect those results. It leaves the physical stream, group positions, exposure integration, rendering passes and observer calculations intact.

## Try the two shutters

From **Explore → Compare**, choose **Inspect a split**. Watch the sky while switching between A and B in **Appearance → Measure**. Use **Other exits → Leave example**, then try **Inspect grain lag**. The keyboard shortcut **B** also switches slots. On a small screen the buttons remain in the appearance drawer and **Leave example** is under **More**.

Each comparison starts paused with a 1° vertical field, no guides, normal gain and the same 16 ms rectangular shutter with no prompt wake. A holds historical rays fixed on the sky. B aligns the leading ray throughout the shutter. The camera stays still and the received exposure flux is identical between A and B within each example. The separate Follow control aims the camera during playback.

| Example            | Time after entry | Instant | A · fixed | B · tracked | Active emitting groups |
| ------------------ | ---------------: | ------: | --------: | ----------: | ---------------------: |
| Timed split        |     1,150.932 ms |  0.000′ |   12.545′ |      0.000′ |                      1 |
| Continuous erosion |         1,018 ms |  3.090′ |   12.540′ |      3.236′ |                      6 |

These are the central 90% spans **before optical blur**, reported in arcminutes. A point still occupies pixels on the display. The [lag calculation](../tools/visual/lag.ts) uses the same 110.734 mg Chicago entry and [example settings](../src/observer/examples.ts) as the app. The two examples use different physical solutions. Compare A with B within each row.

- **V09** transfers mass at +1.15 s. The eight identical daughters follow one coincident path at the experimental peak about 0.932 ms later. They form a single group with zero separation. The change in power marks the split.
- **V10** samples the erosion solution during flight, with the persistent train off. Its six emitting groups span 233.71 m from leader to rear. The shutter collects light over an interval, so its tracked angular span can differ from the instantaneous one. The same solution supplies the later train.

## Fireball at matched power

Choose **Explore → Explore a fireball → Emission**. Switch **Classic** and **Spectral** at the paused peak. Both show 11.44 MW at 08:01:28.297 UTC. The trial substitutes a mass of 1 kg for this entry. It is an intentionally exceptional example, with no change to the occurrence rate. In the capture study the fixed 72° camera faces the fireball in V08. V15 faces the landscape behind the observer at 36°. Both include physical sky and landscape illumination. The direct-only pair disables that illumination for both colors.

The [desktop data](visual-7c.csv) compare a 50 ms tapered shutter, 12% prompt wake and 1% head glare at normal gain. The area with at least 150 display levels of brightening isolates the core from the broader atmospheric flash. Its center uses equal pixel weights, with y increasing downward from the top of the frame.

| Time from peak | Emitted power | Classic center y | Spectral center y |
| -------------: | ------------: | ---------------: | ----------------: |
|        −200 ms |       7.26 MW |        385.62 px |         385.68 px |
|           0 ms |      11.44 MW |        416.52 px |         416.62 px |
|        +100 ms |       9.54 MW |        432.75 px |         432.86 px |

The core continues downward as power falls. The soft highlight probe produces the same core positions, areas and aspect ratios at these times. At peak the 1280 × 800 results are as follows.

| Treatment      | Pure white | Exactly one channel clipped | Any clipping | Core pixels | Core aspect | Mean RGB spread |
| -------------- | ---------: | --------------------------: | -----------: | ----------: | ----------: | --------------: |
| Classic        |        265 |                         223 |          620 |       1,011 |       1.221 |           44.64 |
| Classic, soft  |        141 |                         329 |          620 |       1,011 |       1.221 |           52.06 |
| Spectral       |        368 |                         358 |          747 |       1,137 |       1.193 |           68.16 |
| Spectral, soft |          0 |                         559 |          747 |       1,137 |       1.193 |           85.05 |

Clipping counts include pixels at least 10 levels above their matched no-flight background. Each saturated channel is at 255. Any clipping also counts pixels with two saturated channels. RGB spread averages the brightest minus dimmest channel within the +150 core. Higher spread alone cannot establish color accuracy. A soft scalar response can still leave one channel at the display limit after spectral color mapping and additive compositing.

The recordings show a warm Classic head and a green Spectral head. Both travel down the frame through the flare, with a short taper above the bright point. The softened versions show the same motion. At flight end +180 ms, both views match their respective flash-off frames exactly for both colors. The V08 frame can still contain light from other entries.

## A train in motion

Choose **Explore → Follow a persistent train**. Use the age jumps at 30 s, 1 min and 2 min. The study fixes the camera at 12° and holds the guide's 40× display gain and 3.5% train glare. Its nine-second movie advances time at 10×, isolating the selected meteor against the rotating sky. The wind is synthetic. Use the paused frames to measure drift.

| Time after flight |   Upper x |   Lower x | Upper / lower width | Upper / lower peak brightening |
| ----------------- | --------: | --------: | ------------------: | -----------------------------: |
| 30 s              | 662.82 px | 631.98 px |    38.70 / 16.95 px |                 243.06 / 84.85 |
| 60 s              | 686.58 px | 613.39 px |    40.30 / 20.00 px |                 219.92 / 74.37 |
| 120 s             | 721.01 px | 576.43 px |    47.50 / 24.20 px |                 152.66 / 60.89 |

The [two fixed strips](../tools/visual/trainStudy.ts) cover x from 480 to 799 and y from 220 to 239 or 450 to 469 on desktop. Their angular offsets scale with pixel height. For pixels at least 10 levels above the matched sky, x is weighted by luma increase and width is the mean occupied count per row. Peak is the largest luma increase in the strip. Width also depends on slope, threshold, gain and optics. It measures the visible footprint, not physical diffusion.

## Cross-checks

The same 124 treatments ran at four viewport profiles. The table compares any clipping at peak, with the current and soft counts in that order. The last column compares the major-to-minor spread of the tracked +50 footprints. Ratios near 1 indicate round images.

| Profile         |       Classic |      Spectral | Split / erosion aspect |
| --------------- | ------------: | ------------: | ---------------------: |
| Desktop         |     620 / 620 |     747 / 747 |           1.00 / 14.59 |
| Retina          | 2,462 / 2,461 | 2,988 / 2,988 |           1.00 / 15.83 |
| Portrait        | 2,492 / 2,489 | 3,027 / 3,027 |           1.00 / 16.30 |
| Short landscape | 2,171 / 2,171 | 2,669 / 2,669 |            1.00 / 7.83 |

All four passed the direction, train and flash-extinction checks. Each used Chromium with ANGLE Metal on the same Apple M5. The phone layouts are browser emulations. An independent desktop run reproduced all 42 live baseline images and 35 no-flight controls from 7B.2 byte for byte.

## Reproduce the study

```sh
npm run study:visual -- --scenes V08,V09,V10,V15
npm run study:visual -- --scenes V08,V09,V10,V15 --profile portrait --stills
```

Use the [capture prerequisites](visual-baselines.md#capture) and keep each new output folder together. Open **index.html**. The original 7C run contained 16 sample times or views, 124 measured treatments and nine recordings. [7E](environmental-contrast.md) adds a second camera and landscape comparison. In V08, choose **Spectral · 1%** and **Motion → Play both** to compare the independent 1× fireball clips. **Drift · 10×** opens the train movie. V09 opens at the split close-up. For the second tracked comparison select **V10 → Grain lag · 1°**. The optional glare test still compares the two historical lens settings and a no-flight control.

The [capture runner](../tools/visual/study.ts) checks the same solution, power, time and camera for each treatment, verifies paused replay, and compares both views at identical fireball times. [Sequence checks](../tools/visual/sequence.ts) require downward core motion and a power maximum at peak, along with opposing train drift, increasing width and decreasing peak brightening. The [7B.2 baselines](visual-7b2.csv) cover the twelve shared frames. The two close-ups and two post-flight frames are additional diagnostics. PNG hashes are same-build checks. Wall-clock videos have independent timing and compression and cannot establish an exact pixel difference or a viewer's perception.
