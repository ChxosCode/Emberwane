# 9G · Aurora controls and environmental interaction

[Milestone tracker](milestone-9.md#9g-verification) · [Observation guide](guides/observation.md#watch-or-create-an-aurora) · [9F geography and rendering](aurora.md) · [Sightings](sightings.md) · [Portable files](scenario-storage.md#aurora-in-9g)

## See it in the app

From the project root run `npm run dev` and follow the local URL. The default sky still opens over Chicago with aurora off. Choose **Sky → Atmosphere → Aurora**, **Explore → Aurora** or search **Find** for “northern lights”. You can open the editor even with meteor flights off. Turn on Aurora to use the displayed preset. Selecting another preset starts that display.

Once enabled, the Aurora preview in **Sky** is a shortcut to the same controls. In **Sky → View all**, choose **Aurora** to switch from a meteor to the live editor. Opening the editor leaves the camera alone. The minus button folds it. Reopen the named shortcut to continue an unfinished seed edit, including after rotating a phone. **Back to results** returns to the earlier query when you came from Find.

The historical `npm run study:aurora` viewer remains a visual comparison.

**For a quick preview**, select Creative storm. Turn toward the horizon, then compare the default and a blue custom palette. Pause for a matched view of the grass or an exposed ridge. Try the same change during a fireball. **Find aurora** aims toward the strongest unobstructed modeled patch and folds the editor on narrow screens. Changing direction leaves the fixed reference observer alone.

**For a geographic display**, set the observation to 61° N, 148° W, elevation 100 m, 14 December 2026 at 10:00:00 UTC. Choose Draped curtains, Kp 3, aurora seed 222. Look toward azimuth 20°, elevation 26°, field of view 72°. Wait eight seconds. The illustrative landscape can be changed without relocating the display. The simulated Kp, fixed magnetic axis and atmospheric emission approximations do not predict a real aurora.

| Preset          | Simulated Kp | Sheets | Aurora seed | Intended use                                   |
| --------------- | -----------: | -----: | ----------: | ---------------------------------------------- |
| Quiet arc       |            1 |      1 |        1729 | Distant glow                                   |
| Draped curtains |            3 |      2 |         222 | Overlapping folds                              |
| Active bands    |            5 |      3 |         150 | Traveling excitation                           |
| Overhead corona |            2 |      4 |         222 | Converging rays when looking along the field   |
| Auroral storm   |            9 |      4 |         770 | Expanded oval                                  |
| Creative storm  |            9 |      4 |         770 | Deliberately placed near the opening direction |

The [editor defaults](../src/simulation/aurora/config.ts) apply on first use, preset selection and **Restore preset**. Each preset starts at 70% coverage, 90% brightness, 150% activity and 130% movement. The base is 133 km with 13° creative inclination. Fold depth is 70%, fold scale 130% and structural variation 150%. Drift and wave speed are 150%. Ray density and definition are 20%, saturation 115% and glow 150%.

Saved skies retain their stored settings. [Winter’s Last Light](scenario-composition.md#try-winters-last-light) and the scientific comparisons use fixed Milestone 9 inputs. Choosing **Restore preset** in an older sky applies the current editor values to the working sky.

The oval follows the existing geographic model. **Place here · Creative** beside the out-of-sight warning chooses a creative anchor at the observer site with a bearing based on the current view. The anchor stays fixed through camera, site and landscape changes. **Relocate here** explicitly replaces it. Preset changes keep an existing creative placement. **Restore preset** returns to the preset parameters, retaining the placement mode, anchor and bearing. When the display is absent, the editor distinguishes low emission, a distant region, terrain masking and daylight. It describes moonlight or twilight when either dominates a faint patch.

## What changes which readings

| Input                                                           | Effects                                                                                                                                      |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Placement, Kp, activity, coverage, seed, structure and movement | Change the simulated pattern and its distribution of light. Kp affects oval placement. Creative tilt is local to the anchored configuration. |
| Brightness, optical thickness and emission contributions        | Change the light entering the background model. The display also responds to these changes.                                                  |
| Palette, saturation, ray density, ray definition and glow       | Change the image. The diffuse reflection can take the selected tint. Sighting probabilities, estimates and event identities stay fixed.      |
| Quality                                                         | Local rendering preference. Never saved in a scenario.                                                                                       |
| Manual limit                                                    | Replaces the automatic reference observer threshold, including a manual zero. The sky and terrain remain visible.                            |
| Environmental flashes                                           | Controls transient meteor illumination independently of auroral light.                                                                       |
| Off                                                             | Releases the native rendering resources and removes the light from the observing model. The configuration remains available.                 |

The [controller](../src/observer/useAurora.ts) maintains separate persistent settings and device quality. Appearance edits preserve the immutable scientific object. At a movement edit, the current aurora time becomes the phase at the new UTC anchor. At other instants, evaluate that phase plus elapsed UTC times the new rate. Zero freezes the current pattern. Drift, waves and pulses carry separate phase offsets so their sliders also preserve the visible pose. Rewind applies the current settings across the night. It does not replay the history of editing gestures.

## Broad directional light

The [9F point sampler](../src/simulation/aurora/sampling.ts) remains an independent check. A local Node measurement using that sampler at every node of the old 90 × 31 grid took roughly 67–143 ms per field on AF02, AF04 and AF11. That cost excluded geometry generation. The 9G [projector](../src/simulation/aurora/field.ts) instead scans each finite curtain triangle across the meridians it intersects. Each edge imposes a linear constraint on the tangent of elevation. Only the intersected rows need interpolation. The shared diagonal belongs to one face. Overlapping folds contribute independently.

- The angular grid has 180 columns and 61 rows. Samples wrap through north and share a common zenith. Spacing is 2° horizontally and 1.5° vertically.
- Use linear interpolation between adjacent half-second UTC fields and between neighboring grid samples. Keep up to six fields per active configuration, location and extinction, with a separate cache in the worker. A frozen pattern needs one field. Camera direction, quality and playback history never select a different scientific realization.
- Revision 1 uses illustrative V-equivalent factors of 0.002, 0.00055 and 0.00032 cd/m² per unit of green, red and violet emission. Multiply by atmospheric transmission once, then bound the total auroral addition at 0.03 cd/m². These are chosen response scales for the simulator. They have no observational calibration. Angular and temporal smoothing can miss narrow or rapidly moving structure.
- In four local Node probes the projection alone took about 0.7–1.3 ms per 180 × 61 field. The measured curtain construction took an additional 0.7–1.4 ms. These timings describe the development machine. [Regression tests](../src/simulation/aurora/field.test.ts) compare individual grid nodes with triangle intersections, then check temporal interpolation, frozen movement, replay after eviction and manual limits.

A separate interpolation probe sampled 2,700 directions between grid nodes per scene, at 1° plus multiples of 4° in azimuth and 0.75° plus multiples of 3° in elevation. With atmospheric loss set to zero, the sum of absolute errors divided by the sum of direct samples fell from 14–23% on a 90 × 31 grid to 9–14% on the 180 × 61 grid across AF02, AF04, AF11 and AF12. This compares broad emission across those directions. It does not estimate the error of an individual sighting. The finer grid is intended to retain major bands while bounding the cost.

The [environment](../src/simulation/visibility/environment.ts) adds the directional term to airglow, artificial light, sunlight and moonlight before converting to magnitudes. The [sighting search](../src/simulation/visibility/sightings.ts) keeps the Sun and Moon at the established peak second but evaluates the aurora along the path at each contrast sample, including fragment groups. Detection and received-light maxima remain separate. Receipt, solver state and the observer's seeded draw never depend on the aurora.

The report source carries modeled conditions through generated and authored assessments. The live timeline cancels obsolete work, clears its displayed result and waits 150 ms before requesting an active-aurora replacement. Explicit searches use current inputs immediately. Empirical searches with an automatic threshold yield at one-second boundaries so cancellation can take effect. Flight, Train and Recovery retain their existing purposes. Recovery uses the updated observing background without adding a separate continuous auroral adaptation model.

## Rendering and landscape response

The [native layer](../src/renderer/aurora.ts) supplies the visible detailed emission once. The cached sky and stellar limit tables retain their clear inputs. A separate [directional texture](../src/renderer/auroraLight.ts) carries adjacent broad fields as RG16F values scaled by 1024. Stars and planets respond to the local background. The sky composite brightens the background across the Milky Way. A custom palette changes presentation independently of the green, red and violet contributions to the model.

The terrain calculation uses cosine-weighted hemispheric light, the canonical silhouette and the first directional moment of the remaining emission. Existing material, slope and sky access control the displayed response. The sky tint is normalized independently of modeled light. Combined fireballs still contribute their own direct and scattered terms. Neither the camera direction nor the meteor enhancement setting drives the diffuse glow. Local masking is an approximation of what reaches an extended panorama.

## Reproduce the Geminid comparison

Run the [AF11 browser comparison](../e2e/aurora-light.spec.ts) to reproduce these results. It loads the original three bands, full coverage and motion anchors. Changing motion sliders in the live editor preserves the current pose, so matching the visible values alone can give a different crossing.

```sh
npm run test:e2e -- e2e/aurora-light.spec.ts -g AF11 --workers=1
```

The fixture uses Chicago on 14 December 2026 at 08:01:00 UTC, dark rural conditions, Empirical Geminids, shower seed 837294, reference observer seed 9, a north-facing field, Open Prairie and automatic limiting magnitude. The event is `GEM.1.v1.837294.stream.2z03k6.1.11.0` near 08:01:04.196 UTC. Only the aurora seed changes between the two Draped curtains skies at simulated Kp 9.

| Aurora seed | Background  | Peak received magnitude | Reference-field chance | Result |
| ----------: | ----------- | ----------------------: | ---------------------: | ------ |
|          61 | Bright fold |                   +4.49 |                  6.46% | Missed |
|         311 | Dark gap    |                   +4.49 |                  9.88% | Seen   |

The observer draw is about 0.07916 in both cases. The event changes classification because its threshold moves across that fixed draw. Default observer seed 1 gives a miss in both cases. A change of palette or quality alone cannot reproduce the change in detection.

## Local performance

A built observation fixture ran at 1× in Chromium 160, ANGLE Metal on Apple M5. Each row compares separate Off and On runs with the same framing and clock interval. Each transport pass warmed for 240 ms and sampled 1.6 seconds. GPU timers used a separate two-second pass. The last column is the 95th percentile of total GPU time while enabled. All times are milliseconds per frame.

| View              | Drawing buffer | Median GPU Off / On | Added GPU | On p95 |
| ----------------- | -------------- | ------------------: | --------: | -----: |
| Northern curtains | 1280 × 800     |         3.07 / 5.12 |      2.05 |   6.46 |
| Creative storm    | 1280 × 800     |         1.39 / 5.59 |      4.20 |   6.86 |
| Twin fireballs    | 1280 × 800     |         4.96 / 5.35 |      0.39 |   8.14 |
| Northern curtains | 2560 × 1600    |         4.52 / 7.53 |      3.01 |  10.95 |
| Creative storm    | 2560 × 1600    |         3.07 / 8.39 |      5.33 |  13.82 |
| Twin fireballs    | 2560 × 1600    |         7.59 / 9.88 |      2.29 |  14.22 |

All twelve windows recorded 96 stellar catalog submissions. Each settled 200 ms pause issued zero draws. The two added half-float tables use about 44 KiB. These short desktop measurements do not establish sustained presentation or a physical phone frame rate. See the [9G verification record](milestone-9.md#9g-verification) for automated checks and limitations.
