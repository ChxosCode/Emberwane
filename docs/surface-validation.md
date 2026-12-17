# Surface illumination checks

Run `npm run bench:surfaces` offline to reproduce the [numerical checks](../src/simulation/surfaces/surfaces.bench.ts). They use the same [Chicago examples](../src/simulation/illumination/examples.ts) as [4E](illumination-validation.md) and an unobstructed reference plane at the site. The benchmark verifies replay, direct-beam survival at zero extinction, cosine response on opposite faces, energy accounting and the error of two approximations. For interaction and pixel tests run `npm run test:e2e -- e2e/surfaces.spec.ts --workers=1`.

## Incident and reflected light

These cases use the instantaneous intrinsic peak, extinction 0.2 mag per air mass and a horizontal, fully exposed neutral gray surface with 18% diffuse reflectance. The background is the dark Chicago example, about 997 µlx. The original and trial share the first trajectory. The other three rows use the second arrival with different breakup histories.

| Flight      | Direct (µlx) | Scattered (µlx) | Increase over baseline | Added reflection (µcd/m²) |
| ----------- | -----------: | --------------: | ---------------------: | ------------------------: |
| 110.734 mg  |        1.232 |           0.197 |                 0.143% |                     0.082 |
| 18.998 g    |        190.9 |           34.19 |                 22.57% |                     12.90 |
| 1 kg trial  |        8,728 |           1,706 |                 1,046% |                     597.8 |
| Sudden dust |        1,336 |           200.4 |                 154.1% |                     88.04 |
| Combined    |        422.5 |           68.54 |                 49.23% |                     28.14 |

At the 1 kg peak, a 45° slope pointed away from the source receives zero direct light and about 665 µlx of sky fill. The gray surface reflects an additional 38.1 µcd/m². Switching to the 75% snow preset gives about 159 µcd/m². The surface inspector rounds the orientation to whole degrees and interpolates the scattering response along the path, so the last digits can vary.

Holding the same flash fixed over different background conditions changes its fractional contribution. Against a zenith brightness of 17 mag/arcsec² the horizontal increase is about 13.8%. Using December 14, 2024 at 08:00 UTC for the Moon and background reduces it to about 6.4%. These controlled comparisons retain the same incoming meteor.

## Compressing the diffuse sky

The numerical reference integrates the positive incidence cosine at each node of the 144 × 73 field with the node's solid angle weight. The harmonic calculation uses the same inputs. Each row tests 19 slopes from 0° to 90° at 5° intervals and 24 azimuths spaced by 15° relative to the source. The 456 cases per flight include repeated level surfaces. Error is the absolute difference divided by the reference scattered illuminance.

| Flight      | Mean, 9 terms | Maximum, 9 terms | Mean, 18 terms | Maximum, 18 terms |
| ----------- | ------------: | ---------------: | -------------: | ----------------: |
| 110.734 mg  |         1.31% |            5.30% |          0.22% |             1.16% |
| 18.998 g    |         1.73% |            6.80% |          0.31% |             1.40% |
| 1 kg trial  |         2.10% |            8.00% |          0.42% |             1.89% |
| Sudden dust |         1.07% |            4.48% |          0.23% |             0.99% |
| Combined    |         1.34% |            5.47% |          0.22% |             1.16% |

The benchmark requires a maximum error below 5% with 18 coefficients on these cases. This isolates the angular approximation. It cannot establish absolute accuracy of the emission model, atmospheric calibration, material properties or the inferred landscape. The original [scattering checks](illumination-validation.md) separately evaluate the grid against chord integration. Near-dark or grazing directions can have larger relative errors.

The [graph sampler](../src/observer/surfacePlot.ts) caches the response to a unit emitter along the common trajectory and interpolates its harmonic coefficients at each emitting branch position. It preserves the physical times, directions, direct beam, terrain flags and power. In the Chicago checks, scattered light differed by less than 0.12% from a fresh grid and projection for signals above 10⁻¹² lx. This sample included 21 times within 300 ms either side of peak, six orientations, four histories and four atmospheric configurations, including strongly forward scattering. See [observer tests](../src/observer/surfacePlot.test.ts).

## Performance and visual checks

One Node 26.13.1 run on an Apple M5 measured the surface projection and reference readout at 0.117–0.123 ms median per frame after the 4E sky field was available. With the exposed source and sky included, the medians were 0.83–0.96 ms. Each case used ten warmups and 100 changing frames spaced 2 ms apart around peak, with the 50 ms tapered shutter. The background cache was warm. These figures exclude the GPU, browser UI and initial flight solve.

In a production build in headless Chromium on ANGLE Metal, the 1 kg trial looped at 1× with the landscape framed, both channels enabled and the added reflection graph open. At a 1280 × 800 viewport, the two 18-second checks at 1× and 2× display density averaged about 60 animation callbacks per second. The 95th percentile intervals were 16.8 and 16.7 ms. Each run included five callbacks with the sky preparation notice. These are browser callback intervals, including waiting frames. See [isolated GPU costs](landscape-rendering.md) for render timing.

The [browser tests](../e2e/surfaces.spec.ts) compare ridge and sky crops at the same UTC on both WebGL paths, reverse a time step, restore the camera, switch slots, vary surface properties, and verify that the illuminated ridge remains visible above the touch controls. They also check that new entries reset the lighting. No real landscape or observer brightness measurements are implied.
