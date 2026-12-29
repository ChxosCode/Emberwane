# Comets · Phase D — Environmental visibility, integration and performance

**Local study for review.** [Refined Hybrid II](comet-dust.md) is the adopted appearance reference. **Integrated** keeps its physical clock, dust cohorts, plasma, coma structure and [photometry](comet-photometry.md). It changes how light reaches the viewer and how that light stands out against the sky. [M14](roadmap.md#14-comets) still reserves ordinary application discovery, identification and navigation for Phase E.

## Observe twilight

From the project root run `npm run study:comets:live` and open `http://127.0.0.1:5197/`. The server builds a temporary WebGL 2 snapshot. Restart it after editing the study. Use `-- --port 0` for an available alternate port.

1. The opening is NEOWISE over Duluth on July 15, 2020 at 02:45 UTC, paused at 32°. **Replay twilight** frames the view and plays to 03:30 UTC at 180×, taking about 15 seconds. It finishes paused and restores the prior rate. Select **Split** to keep Integrated on the left and Refined Hybrid II on the right. Drag the divider or press **X** to swap.
2. Open **Sky → Read visibility** at either end. The simulated direct beam toward the head falls from 48.82% to 38.15%. Under the default clear sky the modeled background near the head becomes about 120 times darker. The estimated coma changes from difficult to prominent even as the received magnitude changes from about +3.1 to +3.4.
3. Choose **Save reference**. Change clarity, light pollution, terrain, sunlight, moonlight or clouds. **Show reference** pauses at the current instant and framing, temporarily parking the working environment. **Show working sky** reinstates it at the current cursor and camera. A reference stays in memory for this comet and site. Changing either or reloading ends the comparison. **Reset environment** returns to default conditions over the prairie. **Restore scene** also resets the observation.
4. Try **Clouds → Manual only**, **Cloud target → Head**, then **Add cloud**. Open a gap or remove placements. A placement pauses playback and stays pinned to the local sky. Switching off clouds parks their configuration. Switching weather presets preserves placements. These are synthetic conditions, including at historical sites.
5. **Mark camera center** shows where the directional probe samples. Aim at an exposed part of the fan and refresh. The reading records one instant. A change of time, framing or conditions flags it as earlier. The camera center can have a clear path even with the head behind a ridge.

**I** selects Integrated, **2** Refined Hybrid II, **V** the original Refined Hybrid, **E** Evolving, **O** sky only and **S** split. The legacy [Phase B](comet-prototypes.md) and [C.1](comet-catalog.md) links still work. Use `?phase=c22r` for the earlier II comparison. Use `?phase=d&scene=H1` for a matched historical site and camera. Jumping to a time alone keeps the current observer.

**Compare → Hold appearance** lets the observer sky change with a fixed comet appearance. **Hold sky** keeps the camera, air, weather, sky and head position fixed while the coma, plasma and release history evolve. Visibility reports identify both timestamps if they differ. **Linked** restores normal playback. Environment switches and the twilight replay are separate from these controlled comparisons.

## Cases to inspect

| Scene                                 | Question                                                                                                              |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| N3 → N4 · Duluth                      | Does the dust emerge smoothly as twilight fades, despite lower altitude?                                              |
| N1 · Duluth                           | How much contrast is lost to scattered moonlight? Compare with Moonlight off.                                         |
| N4 · Hold sky                         | Try July 27 and August 20. Weak material can disappear without an artificial minimum.                                 |
| H1 · Kelso Dunes                      | Compare the dark gap and plasma strands under dark rural and urban conditions.                                        |
| M2 · The Entrance                     | Compare the warm, strongly attenuated low head with the higher arc. Switch to Mountain Valley.                        |
| M3 → M4 · Paranal                     | Jump from M3 to M4 at the same site. The coma sets and part of the dust fan remains exposed.                          |
| M2 site · January 14, 2007, 02:00 UTC | Center McNaught under a bright daytime sky. This exceptional model is sensitive to phase-angle and glare assumptions. |

## Reading the science

The [assessment](../src/astronomy/comets/visibility.ts) uses the [catalog](comet-catalog.md) position at sky UTC and the activity at appearance UTC. It is evaluated on request and has no renderer, Vue or device dependency. It reports the historical model even when looking at an illustrative control. Each ray checks the horizon, canonical terrain obstruction and active Sun and Moon disks. A blocked sightline has zero direct transmission. Other path quantities are unavailable there.

An unobstructed ray uses the [shared atmosphere](optics.md) and the [cloud optics](../src/simulation/clouds/direct.ts) at fractional UTC. Visual extinction is local extinction times optical air mass. The surviving direct fraction is `10^(−0.4 × loss) × exp(−cloud depth)`. Scattered light, including artificial cloud return, belongs to the local background. A clear center is just one ray.

The four [coma lobes](../src/astronomy/comets/coma.ts) are integrated analytically in 15 concentric rings out to six outer standard deviations. Each ring samples 12 directions for transmission and local sky luminance. The mean transmission weights the modeled light in each ring. The received magnitude adds `−2.5 log10(mean transmission)` to the estimated above-atmosphere coma magnitude. The radial approximation omits azimuthal jet structure and can miss fine cloud edges. Neither tail contributes to this coma magnitude.

The qualitative contrast estimate adapts [Crumey 2014, equations 39–44](https://arxiv.org/pdf/1405.4209#page=11) to the best of these centered circular apertures, using Emberwane’s continuous point-source threshold and a field factor of 1.4. The ratio of received light to the estimated threshold gives **Difficult** below one, **Faint** from one to four and **Prominent** from four upward. **Obscured** indicates no received coma light in the samples. These study categories approximate steady achromatic observation. They do not predict a person's detection probability, model recent glare adaptation or measure visible tail length. Manual stellar limits, camera zoom and display gains do not change the coma assessment.

## Rendering and ownership

The [study plugin](../tools/visual/comets/plugin.ts) connects the [integrated shader](../tools/visual/comets/integrated.glsl) only in the separate build. It shares the clear-air table, normalized RGB extinction ratios from the [Phase B profile](clear-sky.md) and the local sky brightness field. The green path follows the visual loss. Color ratios are illustrative. A second altitude correction would count the site twice.

Clear views combine the comet with the sky before the lunar disk. In weather, the clear backdrop omits Integrated entirely. The weather composite evaluates it once against the reconstructed background, before the foreground terrain and sharp stars. Broad dust and gas use the diffuse cloud transmission. Across the compact head a 96-sample beam replaces that fraction and blends back to it outside the core. The remaining cloud light stays in the foreground. A per-direction screen response gives the compact source and the extended plume different contrast rolloffs. The tails use the II display weights, with optical loss ahead of dust compression. The independent numerical assessment uses no display brightness. There is no guaranteed daylight floor.

For comparison, add `&beam=diffuse` to a Phase D scene URL to use the reconstructed beam throughout, or `&beam=direct` to trace 320 steps for the whole modeled coma. The default takes the sharp central path only. Center the head at 12° and examine a cloud edge. In a controlled measurement with Heavy broken weather and a 30 m radius gap, two NEOWISE center crops gave mean absolute differences of 3.62 and 2.66 RGB code levels against the direct control using diffuse alone. The default reduced these to 0.18 and 0.22. The crops were 20 × 20 pixels at 1280 × 800. The gap was centered, then offset by 0.1° in azimuth using the existing weather edit API. Results depend on the cloud realization.

## Performance and verification

The [render policy](../tools/visual/comets/renderPolicy.ts) uses UTC subdivisions based on focal length, with an approximate 0.18-pixel motion allowance. Camera changes, held instants, pause and completed replay retain their own sampling. Sky only and a view missing the entire potential distribution skip the comet contribution. A set or offscreen head alone never rejects the fan. A worker result refreshes a parked sky when a usable pair or an error arrives. Speculative neighbors update the cache statistics independently. The four 512² maps still total 4 MiB, excluding worker scratch, texture copies, GPU storage and orbital data.

Run the [browser comparison](../tools/visual/comets/reviewEnvironment.ts) against the study server. Run [timing](../tools/visual/comets/performance.ts) separately with no simultaneous capture. Choose a fresh output directory for each run.

```sh
npm test -- tools/visual/comets src/astronomy/comets
npm run review:comets -- --environment-only
node tools/visual/comets/performance.ts --matrix --out release-evidence/comet-d-matrix
```

Omitting `--environment-only` runs all comet reviews. Omit `--matrix` for a short clear-sky check or use `--wide` for three longer windows per case. The matrix includes Sky only, II and Integrated across M2, H1 and N4 at 1280 × 800 with device pixel ratios 1 and 2. M2 adds Scattered, camera movement, 3,600× playback and a cold move to M1. Counters measure submissions to WebGL. They cannot establish physical display cadence or battery and thermal behavior.

The local Chromium matrix used two-second ordinary windows. All 24 ordinary windows passed the [Gold timing checks](gold/qualification.md). Integrated recorded 60.3–60.5 submissions/s and 17.0–17.7 ms p95 gaps. A stationary clear Integrated view refreshed the diffuse background two or four times across each two-second window. The two cold seeks submitted the new sky and head within 53 ms and received the full dust pair within 135 ms. Both ten-second settled pauses recorded zero draws and no drift. The four accelerated windows had no missing dust pairs. Longer sustained performance, physical phones and natural observer trials remain unverified.

The complete local check passed 2,250 tests in 329 files, including 145 comet tests. The 80 production build files matched the M9 P5 inventory. The Chromium review exercised twilight replay, split rendering on clear and cloudy skies, the saved reference round trip, cloud and gap placement, terrain, daylight, moonlight and all earlier study routes. All 40 archived Phase B sky-only and A/B/C PNGs matched. A separate WebGL context loss and restoration check recovered a paused cloudy H1 frame byte for byte. WebKit touch emulation covered 390 × 844, 568 × 320 and 320 × 440. The synchronized 25-second comparison and the other large captures stay outside Git.
