# Phase B · Clear-sky scattering and optical architecture

New astronomical observations and guided skies share the same clear atmosphere. The existing **Sky → Atmosphere → Sky conditions** controls still set clarity, light pollution, sunlight and moonlight. The appearance of daylight, dusk, moonlight and the illuminated ground changes with the air. The original shooting-star demo remains synthetic.

The [Phase C cloud study](procedural-clouds.md) reuses this atmosphere. Its Clear comparison bypasses both cloud layers at the current instant.

## Compare the three skies

Run `npm run study:clouds` in the project root and open `http://127.0.0.1:5196/?air`. Use `-- --port 0` for a free port and add `?air` to the printed URL. If the cloud viewer is already open, choose **Adjust → Clear sky**. Switch back to **Clouds** to see the [Phase A cloud comparison](cloud-study.md). These are two independent comparisons. **B** in the cloud comparison means the selected hybrid cloud technique. **B** in the clear-sky comparison means the new atmosphere.

| Clear sky | What changes                                                                     |
| --------- | -------------------------------------------------------------------------------- |
| Off       | Shows the original atmosphere used in older saved skies.                         |
| A         | Uses the historic Phase A scattering study with both cloud layers disabled.      |
| B         | Uses the Phase B renderer. Adjust its profile and compare with either reference. |

Press **S** and drag the divider to compare the same time, camera and celestial sources. **M** pauses at the reference instant. **R** reviews up to 15 seconds and restores the previous speed and play state. **H** hides the controls. Press it again or tap the sky to return. A new scene restores its initial profile. The viewer does not save controls or write to the scenario library.

- **Golden hour** starts over the prairie. Compare the forward glow with the sky opposite the Sun at azimuth 52°. Try 60× or skip ahead 10 minutes at a time. Watch the shadow rise and the first stars appear.
- **Daylight** and **Last light** show the effect of molecular scattering, aerosols, ground reflection and ozone at different Sun elevations. **Blue hour** starts before sunrise.
- **Moonlit Geminids** shows the same meteor below the Moon at 08:06:07.991 UTC. Check the lunar tint, faint stars and brightness contrast. Moonlight on and off still give the [documented detection comparison](moon-and-atmosphere.md).
- **Northern curtains**, **Twin fireballs**, **Rural night** and **City glow** check that the new sky does not add light when its sources are absent. With no Sun or Moon contribution the three methods can produce identical images.

The clear-sky controls vary the strength of molecules and aerosols, forward scattering, aerosol height, aerosol absorption, ozone absorption and ground reflectance. **Effective extinction** is the adjusted visual-band column for this experiment. **Restore reference air** returns to the normal profile. These exploratory multipliers affect Phase B only. They do not recalibrate the sky's observer or overwrite the saved extinction.

## Which model owns the light?

The [optical profile](../src/simulation/optics/profile.ts) uses ground-relative kilometres and one local extinction coefficient in visual magnitudes per air mass. It is independent of Vue, Three.js, the camera and the [entry density model](atmosphere.md). The [visibility environment](../src/simulation/visibility/environment.ts) resolves the profile for this site and atmosphere revision. Worker report keys include the revision. Moving the camera or changing detector gain does not select a different scientific formula.

The vertical optical depth is `0.4 ln(10) × extinction`. With Typical clarity, a zenith ray transmits about 83.18% of the direct visual light. Site elevation changes the radius used for geometry. It does not subtract a second column from an already local extinction. Clear, Typical and Hazy remain 0.12, 0.20 and 0.45 mag/airmass. The full saved range of 0.05–0.80 is available.

The reference profile reserves the original 54.3% non-aerosol share at Typical clarity. Within it, ozone contributes 0.015 optical depth and molecules contribute the balance. Additional loss is assigned to aerosol. Below the assumed non-aerosol column the two remaining components scale together. No component becomes negative. This is a modeling assumption. A single extinction measurement cannot identify the actual atmosphere.

The [transport functions](../src/simulation/optics/transport.ts) handle finite distances, paths above or within the air, an opaque Earth, direct light, a slow single-scattering probe and direct and diffuse horizontal illumination. For consecutive segments, transmissions multiply. Added light combines as `near light + near transmission × far light`. Foreground light survives when the far source disappears. These queries are available to later cloud work.

The existing [finite-source flash solver](illumination-physics.md) still treats the non-aerosol portion as an effective molecular component. The profile supplies its aerosol share, directionality and scale height. At 0.20 mag/airmass these match the old 45.7%, 0.7 and 1.2 km defaults. A and B in **Flight → Illumination → Sky → Atmospheric assumptions** inherit the sky independently. Editing an aerosol control gives that slot a private override. Changes to exposure, display gain or the V offset do not break the link. **Reset atmosphere** restores inherited values. Copying a slot preserves the distinction. Resume work reconstructs it before computing Recovery. Applying a meteor to the sky does not impose its private atmosphere on other sources.

## Rendering

The [WebGL 2 path](../src/renderer/clearSky.ts) builds small direction-dependent tables. Repeated camera turns reuse their contents. The [original reference](../src/renderer/shaders/atmosphere.glsl) and the new [display response](../src/renderer/shaders/clearSky.glsl) share the existing astronomical backdrop. Light in the new tables remains linear until display conversion. The optional study divider selects which atmosphere is drawn over a given pixel. Only the research build contains the divider and readback tools.

| Resource              | Size           | Contents and invalidation                                                                                                     |
| --------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Optical columns       | 256 × 64       | Molecular and aerosol path integrals, ozone and Earth visibility. Recompute for radius or aerosol height.                     |
| Indirect light        | 32 × 32        | A directional average over 48 rays with 20 steps each. Recompute for changes to the profile, including ground reflectance.    |
| Solar and lunar views | 256 × 128 each | Integrate 40 samples along each sky ray. Refresh for a changed source elevation or profile. The azimuth is applied at lookup. |

The [indirect light pass](../src/renderer/shaders/indirect.frag.glsl) estimates the higher orders of scattering as an isotropic series with a bounded return fraction. The [directional pass](../src/renderer/shaders/radiance.frag.glsl) includes Rayleigh scattering, forward aerosol scattering, absorption and the planet’s shadow. Both integrate in three representative bands. This approach draws on [Hillaire, section 5.5](https://sebh.github.io/publications/egsr2020.pdf#page=6) and [Bruneton’s reference implementation](https://ebruneton.github.io/precomputed_atmospheric_scattering/).

The maximum texture payload for these four tables is 663,552 bytes (0.633 MiB) at RGBA16F. The byte fallback retains the half-float input columns and uses RGBA8 for the other tables. Fourth-root encoding preserves faint light. These totals exclude driver overhead and the existing backdrop. The renderer recreates resources after context recovery. No timer advances the air while the observer is paused.

The new color response uses a clock-dependent exposure and white balance. It blends toward the established twilight rendering as the Sun drops, reaching the original solar term by roughly 12° below the horizon. A normalized lunar tint uses the empirical moonlight background. Existing narrow glare, disk detail, light pollution and the dark-sky palette remain in place. The panorama receives a broad daylight tint. It has no depth data for accurate local shadows. This phase does not simulate weather, cloud transmission or atmospheric refraction of object positions.

## Scientific decisions

The comparison uses the same source geometry, units and observing conditions on each side. A change in appearance cannot by itself justify changing the measured brightness, the detection probability or the reported instant. The measurements below qualify the specified cases only.

| Quantity                                        | Evidence and decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daylight and twilight color                     | Adopt the new normalized radiance calculation for display. Compare it against a separate spherical Monte Carlo calculation before exposure. Details below.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Direct V-band loss                              | Retain the [Young air-mass relationship](https://pubmed.ncbi.nlm.nih.gov/20862124/) for direct observations. A straight spherical ray through the three simplified profiles agrees closely near zenith but disagrees strongly at low elevation. There is no independent evidence that the green channel would improve V-band photometry.                                                                                                                                                                                                                                            |
| Absolute sky brightness and stellar sensitivity | Preserve the measured twilight fit, empirical scattered moonlight, manual limit and automatic stellar threshold in [the existing model](optics.md). The relative display tables have no absolute solar or lunar spectral calibration. Foreground glow still affects local contrast separately from the direct beam.                                                                                                                                                                                                                                                                 |
| Flash assumptions                               | Adopt a clarity-dependent default mixture for new skies. At a local extinction of 0.129, the implied aerosol loss is 0.0204 mag/airmass versus 0.0590 for the fixed share. The [Paranal fit](https://www.aanda.org/articles/aa/pdf/2011/03/aa15537-10.pdf#page=6) at [552.5 nm](https://www.aanda.org/articles/aa/pdf/2011/03/aa15537-10.pdf#page=14) gives about 0.0295. The new estimate is closer in this case. This narrowband check does not establish universal aerosol fractions. Keep both the existing finite-source scattering formula and private experimental controls. |
| Meteor and observer results                     | Keep the same generator, flight solutions, emitted power and observer draws. The established direct-loss and contrast calculations still feed stars, planets, the Milky Way, aurora, meteors, trains, searches, charts and Recovery. Their numerical results stay independent of the weather viewer and GPU quality.                                                                                                                                                                                                                                                                |

### Optical comparison

[The independent tracer](../tools/optics/reference.cpp) follows 250,000 paths per band and direction backwards through concentric shells. It includes absorption, all sampled scattering orders up to 48 interactions, ground reflections and a unit directional source. It uses neither the production lookup textures nor their integration code. [The fixed results](../tools/optics/reference.csv) include Monte Carlo standard errors. This is a numerical cross-check of the same assumptions. It is independent of the renderer but does not replace real atmospheric observations.

The profile is the 0.20 reference at sea level, aerosol scattering albedo 0.9, directionality 0.7 and ground albedo 0.1. Compare normalized radiance per steradian. The check allows relative differences of 20% for Sun elevations of 0° and above, or 35% below the horizon, plus three standard errors of the reference. These engineering tolerances qualify the display approximation only. Deep twilight is especially sensitive to the multiple-scattering approximation.

| Sun elevation | Viewing elevation | Relative azimuth | Red error | Green error | Blue error |
| ------------: | ----------------: | ---------------: | --------: | ----------: | ---------: |
|           65° |               90° |               0° |     +0.2% |       +0.9% |      +0.1% |
|           65° |               25° |             180° |    +10.9% |       +3.3% |      −1.3% |
|           15° |               15° |              35° |    −11.7% |      −10.8% |     −10.5% |
|            3° |               12° |               0° |     −8.8% |       −9.2% |      −9.9% |
|            0° |               30° |             180° |     −3.1% |       −5.0% |      −7.2% |
|           −2° |               20° |               0° |    −13.0% |      −11.4% |     −11.3% |
|           −6° |               90° |               0° |     −7.4% |       −7.5% |      +8.3% |
|           −6° |               10° |             180° |     −2.2% |       −2.0% |     −22.2% |

On the tested Apple M5, the three Playwright engines agreed on the normalized half-float samples. The mean absolute relative difference was 7.43%. A forced Chromium byte path averaged 9.34% and reached 22.91% in the most difficult sample.

The [broadband sensitivity check](../tools/optics/verify.ts) uses an equal-energy source, a rectangular approximation to the [Johnson V equivalent width](https://svo2.cab.inta-csic.es/theory/fps3/index.php?asttype=&gname=Generic&gname2=Johnson&mode=browse), and a simplified ozone term. At 34° elevation the adopted model transmits 72.01%, compared with 71.76% for that approximation. At 2° the estimates diverge to 3.59% and 2.15%. Keep the optical profiles out of direct magnitude estimates pending independent low-angle measurements.

### Matched replay

`npm run bench:air` evaluates the Chicago Geminids and Perseids, each for 16 seeds × 15 minutes. Both runs use the same default dark rural sky and level horizon, once with original settings and once with the new profile. The script checks event IDs, peak intensity, UTCs, direct magnitude, best and in-field contrast probabilities, and the seeded detection result on every flight.

| Shower   | Candidates | Above horizon with finite received magnitude | Expected per hour | Seen in four simulated hours |
| -------- | ---------: | -------------------------------------------: | ----------------: | ---------------------------: |
| Geminids |    372,511 |                                      309,614 |             83.19 |                          325 |
| Perseids |    493,341 |                                      412,199 |             64.26 |                          253 |

All compared values agreed. This checks reproducibility. The meteor streams use different mass thresholds and these rates are specific to the test geometry.

The following spot checks use an open horizon. The first four rows use the first qualifying light paths brighter than magnitude +4 below 15° or above 80° for each shower. Times show completed UTC milliseconds on 14 December 2026 for the Geminids, 13 August 2026 for the Perseids and 14 December 2024 for the Moon comparison. The script also prints the full IDs and fixed observer draws.

| Event                       | Altitude at received peak |     Emission |     Received | Best contrast | Received magnitude |
| --------------------------- | ------------------------: | -----------: | -----------: | ------------: | -----------------: |
| Low Geminid                 |                    13.29° | 08:00:12.699 | 08:00:12.697 |  08:00:12.697 |              +3.01 |
| High Geminid                |                    83.38° | 08:06:42.857 | 08:06:42.858 |  08:06:42.858 |              +2.58 |
| Low Perseid                 |                    11.00° | 08:00:15.329 | 08:00:15.324 |  08:00:15.324 |              +0.82 |
| High Perseid                |                    87.13° | 08:14:20.561 | 08:14:20.561 |  08:14:20.561 |              +2.79 |
| Moonlit Geminid             |                    34.00° | 08:06:07.990 | 08:06:07.991 |  08:06:07.991 |              +1.72 |
| Fragmented Thermal fireball |                    42.45° | 08:06:07.760 | 08:06:07.760 |  08:06:07.760 |              −5.98 |

With moonlight enabled, the Moonlit Geminids observer misses the crossing at 34.54%. With it disabled the same observer sees the crossing at 71.43%. The draw remains 0.54494. The [Perseid gaze comparison](perseids/observing.md) and [landscape obstruction](landscapes.md) keep their original entries. The [combined sky](scenario-composition.md) retains its three authored meteors and auroral contribution.

The pre-change benchmark logs from `8375e77` agree with the updated numerical outputs for all 20 visibility rows, 18 illumination rows and 39 perception rows. Timing columns are excluded. The [reference benchmarks](../src/simulation/illumination/illumination.bench.ts) use explicit flash mixtures, so this result does not imply that a new Hazy sky inherits the same mixture as an original one.

## Desktop measurements

The same clear scenes ran in Chromium 160 on an Apple M5 through ANGLE Metal. Use the capture IDs below to match the [study scenes](cloud-study.md). Cloud layers are disabled throughout this comparison, including CL11. The original method uses the same camera and site as Phase B. Each short run measured 1.55 seconds of normal playback, then sampled GPU timers in a separate 2 second pass with 119 valid queries per Phase B scene. Timing excludes the first setup of a profile. Each pair below gives the original value followed by Phase B. Times are milliseconds. Rate counts stellar frame submissions per wall second, which can differ from displayed frames.

| Buffer      | Scene                    |  GPU median |       GPU p95 | Phase B slowest GPU | Phase B p95 submission interval | Phase B rate |
| ----------- | ------------------------ | ----------: | ------------: | ------------------: | ------------------------------: | -----------: |
| 1280 × 800  | CL01 · Golden hour       | 0.49 → 0.49 |   0.88 → 1.07 |                3.00 |                            17.7 |         59.9 |
|             | CL03 · Mountain daylight | 0.51 → 0.56 |   1.12 → 1.12 |                2.92 |                            17.4 |         59.9 |
|             | CL04 · Last light        | 0.58 → 0.59 |   1.08 → 1.20 |                2.99 |                            17.5 |         59.9 |
|             | CL06 · Moonlit Geminids  | 0.33 → 0.32 |   2.09 → 2.19 |                2.74 |                            18.3 |         60.0 |
|             | CL08 · Twin fireballs    | 3.16 → 2.63 |   4.62 → 4.32 |                5.15 |                            17.0 |         60.0 |
|             | CL11 · Morning           | 0.54 → 0.54 |   0.55 → 0.55 |                2.81 |                            17.0 |         60.5 |
| 2560 × 1600 | CL01 · Golden hour       | 1.82 → 1.87 |   2.01 → 1.98 |               10.26 |                            17.7 |         59.9 |
|             | CL03 · Mountain daylight | 1.99 → 1.94 |   2.03 → 2.13 |                9.70 |                            17.4 |         60.0 |
|             | CL04 · Last light        | 2.22 → 2.22 |   2.37 → 2.35 |               10.24 |                            17.2 |         60.6 |
|             | CL06 · Moonlit Geminids  | 1.24 → 1.27 |   6.74 → 7.36 |                8.97 |                            18.7 |         60.5 |
|             | CL08 · Twin fireballs    | 8.62 → 8.45 | 12.60 → 12.54 |               14.02 |                            17.4 |         60.0 |
|             | CL11 · Morning           | 2.08 → 2.08 |   2.14 → 2.19 |                9.34 |                            17.9 |         59.9 |

At 1× the largest increases were 0.046 ms in the median and 0.618 ms at p95. Both fit the 1–2 ms ordinary GPU budget. Small differences in either direction include run-to-run variation. Individual frames can cost considerably more when a source table changes. The slowest measured Phase B frame, 14.02 ms, included both fireballs. No Phase B submission gap exceeded 21.2 ms. All settled 220 ms pauses had zero draw calls.

In a separate 60× stress check, the Golden hour sky frequently changed both source elevations. Phase B submitted 60.0 and 60.3 frames per second. The median GPU times were 3.00 and 5.46 ms. At 2560 × 1600 the p95 rose from 6.05 ms to 8.40 ms, an increase of 2.35 ms. Allow for these updates when budgeting future cloud work. These short desktop samples do not qualify sustained performance or physical phones.

The viewer also checks the cache independently of timing. At the same paused UTC a zoom and turns through north produced zero table passes in Chromium, Firefox and WebKit. Advancing the sky by a minute produced two. The lookup uses the whole-second astronomical altitude, independent of the projection used to interpolate the visible disks.

## Compatibility and recovery

A new sky carries `sky.atmosphere = 2` in scenario and portable file format 4. Its private checkpoint uses version 5. The new field is required in format 4 and forbidden in formats 1–3. Those formats keep the original model, including after ordinary edits, resets and file exchange. The decoder accepts earlier private checkpoints. Opening an unsupported revision fails before the current session changes. The optical revision belongs to the sky, independently of the flight model, detector optics and storage record.

To upgrade, open an original saved scenario and select **Save a copy → Use new atmosphere**. The library’s Duplicate form also offers the upgrade. This operation reads the last saved version, checks the expected revision, and inserts a new named scenario in one transaction. It preserves the opening, event identities, aurora, seeds and all other settings. Unsaved edits and private work stay with the original. The working sky remains open. Ordinary Save a copy keeps its existing behavior.

## Reproduce the checks

```sh
npm run bench:air
npm run study:clouds
```

With the viewer running, use a second terminal and fresh output directories.

```sh
npm run review:clouds -- --air --mode check --out release-evidence/air-check
npm run review:clouds -- --air --mode check --byte --engine chromium --out release-evidence/air-byte
npm run review:clouds -- --air --mode capture --out release-evidence/air-frames
npm run review:clouds -- --air --mode timing --out release-evidence/air-timing
npm run review:clouds -- --air --mode timing --dpr 2 --out release-evidence/air-retina
```

Use `--url http://127.0.0.1:<port>/` with a different local port. The study checks read raw values only in the isolated viewer. To regenerate the independent reference with a C++17 compiler on macOS, run the following separately from the normal browser build. The app never ships or invokes this program.

```sh
clang++ -std=c++17 -O3 -ffp-contract=off tools/optics/reference.cpp -o /tmp/emberwane-optical-reference
/tmp/emberwane-optical-reference > /tmp/emberwane-reference.csv
diff -u tools/optics/reference.csv /tmp/emberwane-reference.csv
```
