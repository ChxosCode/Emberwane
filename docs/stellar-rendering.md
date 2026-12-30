# Natural observation and stellar rendering

## Opening observation

The ordinary sky [starts at the current instant](saved-observations.md#start-at-the-present). **Explore → Watch Geminids** opens a seeded Empirical Geminid observation at 1× over Open Prairie, at Chicago's coordinates (41.8781° N, 87.6298° W, 180 m). December 14, 2026 at 08:01:20 UTC and dark rural conditions are deliberate example settings. The landscape and darkness are illustrative. The time, location, layers, model and seed are editable. No path, entry marker or 40× meteor gain is enabled. Sky and meteor activity start closed.

The guided camera points to azimuth 349°, elevation 45°, vertical field 72°. The clock is held while preparing the sky and starts after the first astronomical draw. The seeded entry `GEM.1.v1.837294.stream.2z03k8.1.11.0` crosses 120 km at +6.533 seconds. Its Empirical luminous phase is approximately +7.239 to +7.538 seconds, peaking at **08:01:27.462 UTC** near azimuth 349.015° and elevation 46.619°. This is about 50% across and 48% down the unobstructed opening canvas on desktop or in portrait. The original event generator still supplies the whole sky.

The pointing cue lasts five simulated seconds. Pausing or opening Explore holds that time. Turning or zooming retires the pointing instructions. After the wake clears, **Watch again** restores the featured view and begins at 1× from three seconds before onset. **Replay** opens the featured crossing. **Sky → Meteors → Meteor activity** keeps both actions even if another meteor enters the view. **Last meteor** can instead select the much fainter event at 08:01:27.837 UTC.

- Choose **Explore → Watch Geminids** to repeat the opening as a temporary visit. **Explore the night sky** starts from the same time and view with both meteor layers off. **Leave visit** restores the original observation and any private work.
- Append `?demo` to the app URL for frequent illustrative meteors. The local `?research` interface also offers **Explore → Fictional demo**. The demo retains its seeded synthetic hemisphere and elapsed-time controls.
- Open **Sky → View all → Stars & planets → Sky display**. In a legacy scientific study use **Observing conditions**. **Natural** and **Detailed** use the same 8,870 real catalog records. Detailed brings out fainter stars and increases color contrast. **Twinkling** follows the system reduced-motion preference until changed explicitly. These settings last until reload, remain separate from numerical observer settings and apply even with meteor activity disabled.

## Stellar display pipeline

[Catalog selection and licensing](catalog.md) are unchanged. The astronomical sky no longer draws the previous 164,000 decorative points. The [6B Milky Way](milky-way.md) uses a separate, catalog-derived background. A deeper point-source catalog remains future work.

1. [Catalog geometry](../src/renderer/stellar.ts) retains the exact Hipparcos order used by [Recovery](perception-rendering.md). The position is a J2000 unit vector. A magnitude and a separately keyed phase share two floats. A restrained B−V palette interpolates blue-white through neutral to warm orange and normalizes relative luminance. The three missing color indices use neutral white.
2. The [vertex shader](../src/renderer/shaders/stars.vert.glsl) excludes stars below the geometric horizon or within the enabled Sun and Moon disks. The terrain is composited later. It adds line-of-sight extinction once to V, reddens the stellar tint and renormalizes it. Faint sources are desaturated. The existing meteor response and optics are independent.
3. A separate 90 × 31 half-float table stores the directional reference stellar limit plus the 0.2 mag reference zenith loss. This is a post-transmission display limit. It does not use manual visibility thresholds, observer sensitivity, gaze or seed. The smooth visibility transition runs from −0.72 to +0.50 mag of margin. Detailed adds 0.52 mag to the display margin. These are artistic display choices. Recovery applies its explicit per-star response on top.
4. Before the visibility fade, the Natural profile has display integral `15.5 × 2^(−0.74 m) × contrastGain^0.24` for attenuated magnitude m. This is a compression of the magnitude range for a screen. It does not change physical fluxes. Detailed uses a factor ranging from 1.08 to 1.72. Core width increases smoothly with display energy. A broad envelope and halo appear progressively at the bright end. The astronomical shader has no diffraction spikes.
5. The [fragment shader](../src/renderer/shaders/stars.frag.glsl) integrates each normalized Gaussian over the two pixel axes around the unrounded projected position. The product of the two one-dimensional probability differences gives the fraction of the light in that pixel. Widths scale with drawing density and integrated energy with its square. The same [normal-tail approximation](../src/renderer/shaders/gaussian.glsl) also serves meteor sweeps. An 8-bit display still rounds very faint contributions.

### Motion and caching

The [interpolator](../src/renderer/celestialMotion.ts) uses spherical interpolation between two adjacent whole-second astronomical orientations. At every frame the current fractional UTC selects the orientation directly, including during seeks and sky-only playback. The radiant and catalog target markers use the fractional rotation as well. The scientific snapshots, atmospheric grids and observer calculations remain on their original sampling schedules.

The diffuse sky, Galactic coordinates and apparent disk directions update in deterministic substeps when the predicted drift near the projection center exceeds about 0.18 drawing pixels per second. At ordinary wide fields the whole-second cache is sufficient. The frame uses the actual projection, including inspector offsets. The stellar layer moves independently over this cache. During a flash the stars are included in the background sent to the flash compositor. Recovery continues to separate the diffuse and stellar responses. No extra full-size target was added.

### Twinkling

This display approximation uses a stable Hipparcos key and three waves with different phases and frequencies. At 1× the maximum fractional brightness excursion for bright stars is `0.10 + 0.38 × (1 − sin(altitude))²`. The actual variation is much smaller most of the time. From catalog magnitude 1.8 to 4.6 the response smoothly falls to 14% of that envelope. Atmospheric loss, cloud transmission, visibility cutoffs and the point profile are evaluated independently.

Below 30° a fourth beat shifts the light of prominent stars between slightly warmer and cooler shades. The shift preserves linear luminance and fades out toward higher elevations. [Planets](planets.md) use much weaker, diameter-dependent brightness modulation and keep their color. Switching Twinkling off bypasses both effects.

The shader samples absolute UTC with whole cycles per period. The period is 1,024 simulated seconds at 1× or slower. Faster playback scales the period with speed so twinkling keeps its normal screen cadence. The amplitude falls with the number of speed doublings, reaching about 51% at 60× and 29% at 3,600×. A given UTC and rate always reproduce the same phase. Pausing holds it, and an explicit rate change resamples it. Positions, catalog photometry, observer calculations and meteor events stay unchanged.

## Checks

```sh
npm run check:stars
npm test -- src/renderer/stellar.test.ts src/renderer/perception.test.ts src/observer/useStars.test.ts
npm run test:e2e -- e2e/stellar-observation.spec.ts
```

The [WebGL probe](../tools/check-stars.mjs) runs the shipping shaders in Chromium and requires a float render target for the pre-quantization check. The application also supports the existing 8-bit fallback. Each test moves an isolated neutral star through a 10 × 10 grid of pixel offsets with twinkling disabled, zenith sky 21.7 mag/arcsec², loss 0.2 mag, and the display scale of an 800 CSS-pixel-high viewport. Variation is the range of the summed RGB luminance proxy divided by its mean. The measurement excludes atmospheric grain, sky color, the terrain, neighboring stars and browser display management.

| Catalog V | Previous 8-bit 1× | Natural 8-bit 1× | Previous 8-bit 2× | Natural 8-bit 2× |
| --------- | ----------------: | ---------------: | ----------------: | ---------------: |
| +2        |              6.1% |            1.27% |              1.4% |            0.51% |
| +4        |             19.0% |            2.62% |              1.4% |            0.90% |
| +5        |             30.0% |            3.21% |              2.2% |            1.06% |
| +6        |             41.9% |            4.01% |              2.8% |            2.16% |
| +6.5      |             47.2% |            8.23% |              3.6% |            3.70% |

On the Apple M5 in Chromium 160 with ANGLE Metal, pre-quantization variation was below 0.001% for the tested stars at both display densities. The 8-bit result at the faintest 2× sample is effectively unchanged and remains sensitive to rounding. The probe also checks warm and cool stars, a masked source, a suppressed Recovery response, a full phase wrap and Detailed contrast.

For application performance, start the production preview in a separate terminal and run `npm run bench:stars`, appending `-- <preview-url>` if needed. The [benchmark](../tools/bench-stars.mjs) counts actual catalog and diffuse draws with the camera fixed and moving, with Geminids active and with both meteor layers off. Use `DPR=1` for a standard-density comparison. Paused scenes should submit no frames after settling.

At 1280 × 800 CSS pixels on the same Apple M5 and Chromium 160 with Metal, both 1× and 2× density sustained 60 catalog draws per second in the opening, sky-only, Detailed and panning samples. The 95th percentile interval between animation callbacks was at most 19.0 ms across those runs. With the camera fixed, 480 opening frames required eight diffuse sky draws. Panning required 120 diffuse draws in 120 frames. Settled pauses submitted zero catalog or diffuse draws. These short runs measure browser submission cadence on this machine. They do not measure GPU completion time or performance on mobile hardware.

The WebGL probe also holds a point source at a fixed pixel position and samples 150 frames over five seconds. At a fixed 0.2 magnitude atmospheric loss, the mean absolute differences from the steady integrated light were 12.25% for a magnitude-1.58 star at 10°, 3.41% for the same star overhead, 1.72% for a magnitude-5 star at 10°, and 0.21% for the 45″ planetary sample at 10°. These are controlled shader measurements on Chromium with ANGLE Metal, before display quantization. Apparent variations depend on the screen, sky conditions and the particular star. The [browser test](../e2e/stellar-twinkling.spec.ts) checks reduced motion, explicit toggling, stopped playback, seeking and the 60× cadence.
