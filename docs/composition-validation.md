# Testing differential release in a simulated Geminid

Run `npm run bench:composition` offline. The [benchmark](../src/simulation/composition/composition.bench.ts) applies three sodium release preferences to each of eight fixed Thermal solutions. It checks element accounting, spectral controls, exposure and replay, then reports timing sensitivity and CPU cost. The experiment isolates how material gets distributed within an already calculated mass-loss history.

## What the half times measure

The [timing analysis](../src/simulation/composition/study.ts) computes two separate times for Na, Mg and Fe.

- **Release** is the first time cumulative vapor reaches half the mass of that element actually evaporated over the interval. Bisection samples the [inventory model](composition-physics.md) directly. A component starts counting at birth. Material handed on to a remnant, fragment or grain group contributes to the recipient's inventory. Only subsequent evaporation counts as release. Terminal residuals remain solid.
- **Light** is the time when the integral of the intrinsic [modeled line signal](composition-light.md) reaches half of its total. These are background-subtracted group strengths on a relative scale. They precede distance, terrain, atmospheric transmission, display gain and shutter integration. A zero-efficiency experiment can have release times and no light times.

Both calculations use the selected component's lifetime or the whole event, including every descendant. If a signal has zero total its time is undefined. A reported height is the geodetic altitude of the emitting track. With several simultaneous groups in a whole-event result there is no unique altitude, so the time remains available and the height is withheld. A group of identical co-located fragments represents one track.

The light integral uses midpoint quadrature. Birth, transfer, cutoff and individual and aggregate optical peaks partition the interval. Each section uses equal slices of at most 0.5 ms by default. Long histories increase that spacing to at most the flight duration divided by 16,384 when that value exceeds the requested step. All partition boundaries are retained. Interpolation within the crossing slice assumes a constant signal. Changing the step to 0.125 ms moved the three line half times by at most 0.037 ms across these 24 cases. This checks the quadrature at a fixed physical solution. Changing the thermal step, dust bins, erosion packets or release law can change the physical history and the result.

Call `compositionTiming(solution, composition, light, branchId?)` with the complete flight. An omitted or empty ID examines the entire event. Store the result for that combination of solution, composition, light settings and component. Moving the playhead needs no new integration. Each nonempty mark gives `utcMs` and `heightKm`. The separate `integrated` field gives modeled line areas in relative units times seconds. Divide group areas only when the denominator is positive.

## Chicago reference

Use the [timed split experiment](fragmentation.md) with the 110.734 mg Geminid entering at 08:01:26.533 UTC on December 14, 2026, seed 837294, 3D reference material and eight equal pieces at +1.150 s. The CI analogue uses the Orgueil means from [Palme & Zipfel, Table 3](https://onlinelibrary.wiley.com/doi/full/10.1111/maps.13720). At entry it contains 558.984 µg of Na. Its use here is a material comparison. The simulated Geminid has no independently determined composition.

Keep Mg, Fe and remaining material at release preference 1, use a 50% line ceiling and disable speed fading. Times are in milliseconds from entry. Δh is Na half-height minus Mg half-height, positive if Na reaches its halfway point higher up.

| Na preference | Na release | Mg release | Release Δh (km) | Na light | Mg light | Light Δh (km) | Na per daughter at birth (µg) |
| ------------: | ---------: | ---------: | --------------: | -------: | -------: | ------------: | ----------------------------: |
|           0.5 |    1199.14 |    1153.19 |          −1.550 |  1184.58 |  1149.07 |        −1.202 |                        50.352 |
|             1 |    1153.36 |    1153.36 |           0.000 |  1151.00 |  1151.00 |         0.000 |                        36.356 |
|             4 |    1027.68 |    1153.73 |          +4.308 |  1036.79 |  1155.14 |        +4.043 |                         5.211 |

At preference 4, the original solid retains about 41.69 µg of Na at breakup. Its combined evaporation rate for Na changes from 0.9649 to 1.9298 mg/s as area doubles. Transferring the remaining sodium creates no instantaneous vapor pulse. The integrated mass and light diagnostics differ because the effective yields, emission ceiling, available kinetic power and speed affect the modeled line signal.

Changing the initial inventory at **uniform** release has a different effect. The depleted, CI and enriched cases contain 55.898, 558.984 and 2,235.938 µg of Na at entry and yield integrated Na/Mg ratios of 0.024, 0.240 and 0.960. This scaling follows from the assumed yields. The [4A survey reference](emission-validation.md) sets their relative normalization, so recovering those ratios is a consistency check.

### Varying the physical history

At preference 4, the following leads are Mg half-time minus Na half-time. A positive value indicates earlier sodium. In all eight tests the broadband optical energy is 480.731 J to the precision shown. The unequal pair transfers 25% of the remaining mass to one fragment at +1.150 s. Other breakup cases use the [standard settings](../src/simulation/fragmentation/settings.ts). The two-zone calculation assigns 25% of the mass to the surface region.

| History        | Na release lead (ms) | Na light lead (ms) | Integrated Na/Mg |
| -------------- | -------------------: | -----------------: | ---------------: |
| Intact         |               129.75 |             123.40 |           0.2260 |
| Two zones      |               177.03 |             164.79 |           0.2271 |
| Timed split    |               126.05 |             118.34 |           0.2260 |
| Pressure split |                78.44 |              75.63 |           0.2259 |
| Unequal pair   |               128.41 |             121.57 |           0.2260 |
| Sudden dust    |                85.46 |              88.94 |           0.2259 |
| Erosion        |                52.67 |              55.20 |           0.2259 |
| Combined       |                51.78 |              51.28 |           0.2259 |

The modeled Na/Mg ratios of the pressure split and combined cases agree to four decimal places, yet their Na light leads differ by about 24 ms. Integrated ratios alone cannot resolve these timing differences.

## Comparison with observations

[Vojáček et al. (2019), §6.1 and Figures 12–13](https://www.aanda.org/articles/aa/pdf/2019/01/aa33289-18.pdf#page=9) use integrals of observed monochromatic light curves to compare Na and Mg heights. Of the two diagnostics here, **Light** is closer to that observable. Reproducing a particular recording requires its passband, integration window, thresholds, visibility and timing.

For Geminid [SX336, Figure 14 and §6.3](https://www.aanda.org/articles/aa/pdf/2019/01/aa33289-18.pdf#page=10), Mg and Fe exhibit two maxima while Na has a single late maximum. The authors discuss different pre-entry depletion among grain populations. Homogeneous inheritance lacks that mechanism. The [published integrated line measurements](emission-validation.md) are useful comparison inputs, but they cannot validate the release history. The Chicago trial uses a different arrival.

[Abe et al. (2020), Figure 10 and Table 4](https://www.sciencedirect.com/science/article/abs/pii/S0032063319304969) report half-light time as a fraction of the observed flight interval. They obtained 0.590 ± 0.090 for Na, 0.607 ± 0.064 for Mg and 0.543 ± 0.062 for Fe. The Na statistic used only spectra above their 10% Na threshold. The difference of the reported means is not a paired lag. Our interval begins at 120 km and ends at physical cutoff. These simulated times should not be fitted to the observed fractions without matching the recorded interval and sample selection. No measured time series or meteor-specific release preferences are bundled.

## Checks and performance

The benchmark checks each transfer and compares simulated solid mass, cumulative gas and instantaneous mass loss with the physical solution at 6,975 sample times across the 24 history and preference combinations. Sampling includes entry, peak, every 5 ms, branch births, the representable instant just before each end and the endpoints themselves. For the uniform case the fraction in each channel must agree with its input. Five exposure probes per combination include the peak, fractional offsets, residual wake and expired wake. Scalar exposure must match Classic exactly, and reversed sampling must recover the same linear color sums. The separate dark trial checks for vapor without line emission.

The timing study uses one warmup and five measured passes over all eight flights with Na preference 4. Each shutter benchmark spans ±75 ms around peak in 5 ms steps. Half-time queries cover each full event. The measurements below come from a Node 26.13.1 run on the development MacBook Air.

| Task                | Queries | Median (ms) | 95th percentile (ms) |
| ------------------- | ------: | ----------: | -------------------: |
| Classic shutter     |   1,240 |       0.034 |                0.169 |
| Material shutter    |   1,240 |       0.089 |                0.434 |
| Half times per edit |      40 |       0.878 |                2.136 |

These CPU costs exclude trajectory solving, compilation of inventory and emission models, Vue, chart drawing, WebGL and the background sky. Run `npm test -- src/simulation/composition/study.test.ts` for targeted timing and missing-data checks.

### Inspector playback

In the local production build, headless Chromium on Apple M5 with ANGLE Metal ran the timed Chicago split at 1280 × 800, Enhanced gain, Na preference 4, with Evolution open and the line emission graph selected. At 0.25×, a 30-second loop test recorded 1,801 animation callbacks, a 16.7 ms median and a 16.8 ms 95th percentile frame interval. The sky preparation indicator did not reappear after initialization. These are browser scheduling measurements for one representative case. The cost grows with the number of overlapping grain groups. This run gives no performance guarantee for the largest experiments or physical phones.
