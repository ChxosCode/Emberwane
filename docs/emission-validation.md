# Checking Geminid color against fixed flight histories

Run `npm run bench:emission` offline. The [benchmark](../src/simulation/emission/emission.bench.ts) separates observational inputs, numerical consistency and CPU timing. It exits with an error on failed numerical checks. The [emission model](emission-science.md) predicts the color of a proposed spectrum at fixed broadband brightness. The [display model](emission-rendering.md) determines what reaches the screen.

## Observational inputs

[Betzler & Sekiguchi (2024), §2, Tables 7 and 22](https://academic.oup.com/mnras/article/529/4/3408/7630220) give a median Na/Mg of 0.24 and Fe/Mg of 0.29 across 491 Geminids. The normal class has median Na/Mg 0.56. The comparison holds Fe/Mg at 0.29 in both cases to isolate the sodium change. These are ratios of sensitivity-corrected instrument counts. A pair of marginal medians need not describe any individual meteor.

The [four additional observations](../src/simulation/emission/observations.ts) come from Vojáček et al. (2015), [Catalogue of representative meteor spectra](https://doi.org/10.1051/0004-6361/201425047), [CDS VizieR J/A+A/580/A67](https://doi.org/10.26093/cds/vizier.35800067), `table6.dat`. The three multiplet energies in each row are **integrated over the observed path**, in J/sr. The shower identifications are in [Vojáček et al. (2019), Appendix A](https://www.aanda.org/articles/aa/pdf/2019/01/aa33289-18.pdf#page=17).

| Spectrum | Meteor   | Mg I-2 | Na I-1 | Fe I-15 |  Na/Mg |  Fe/Mg |
| -------- | -------- | -----: | -----: | ------: | -----: | -----: |
| SX333    | 06C13104 |   15.0 |   2.55 |    7.03 | 0.1700 | 0.4687 |
| SX336    | 06C13136 |   29.1 |   15.8 |    10.9 | 0.5430 | 0.3746 |
| SX337    | 06C13137 |   5.20 |  0.576 |    2.42 | 0.1108 | 0.4654 |
| SX398    | 06C14215 |   2.08 |  0.395 |    1.07 | 0.1899 | 0.5144 |

To reproduce the inputs, select the listed `SpFile` IDs in the [VizieR Harvard mirror export](https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/A%2BA/580/A67/meteors&-out=SpFile,Meteor,Class,Mg1-2,Na1-1,Fe1-15). Divide each Na and Fe measurement by the corresponding Mg measurement before rounding. The app ships only the IDs and three multiplet measurements per example. SX337 is classified as Na-free but its tabulated Na measurement is positive. Keep the hypothetical zero-sodium experiment separate.

The [catalogue description](https://cdsarc.cds.unistra.fr/viz-bin/ReadMe/J/A%2BA/580/A67?format=html&tex=true) also lists individual spectra. The archive links for the spectral samples were unavailable during this study. No measured continuum, full spectrum or time-dependent metal release is inferred. The instruments and integration conventions differ between studies. We apply the ratios as independent examples without pooling the two surveys or inferring chemical abundance or population weights.

### Spectral sensitivity

The benchmark uses each input ratio pair to generate a pure line mixture. It sums the sampled groups over 518–519, 589–590 and 526–545 nm, respectively, including fractional edge contributions. The recovered Na/Mg and Fe/Mg must each match the input within 10⁻¹⁰. This checks that binning and normalization preserve the chosen ratios. It does not independently validate the predicted color.

At 50% assumed line contribution to photopic Y, the two survey settings yield `#60D283` and `#8CCB82` in the normalized preview. At 25%, they become `#97C7A2` and `#A6C4A2`. The remaining light is a neutral background. Every tested pure line mixture requires chroma compression at preview Y = 0.5. In particular, the hypothetical zero-sodium mixture gives the same preview at 50% and 100% despite its different underlying spectrum. Inspect the relative spectrum before interpreting a saturated color.

## Dynamics, exposure and replay

Use the [timed breakup example](fragmentation.md) at Chicago, 2026-12-14 08:01:26.533 UTC, seed 837294. Each of six physical histories is solved independently for the compact sky and the inspector. The comparison uses the same incoming particle, default atmosphere, a level horizon and the GMN 1,210 W reference. The first three histories use the [material profiles](materials.md) at draw zero. The last three use the reference material.

| Thermal history            | Peak power (W) | FWHM (ms) | Brightest received magnitude |
| -------------------------- | -------------: | --------: | ---------------------------: |
| Intact                     |       1,480.34 |    348.53 |                       +0.373 |
| Variable                   |       1,474.31 |    350.40 |                       +0.373 |
| Mixture                    |       1,466.14 |    352.51 |                       +0.372 |
| Eight fragments at +1.15 s |       2,915.22 |     82.79 |                       −0.354 |
| Sudden dust                |      10,046.30 |     10.94 |                       −1.576 |
| Combined                   |       3,514.41 |     86.19 |                       −0.504 |

All six produce 480.731 J to the precision shown. For each history, five sample times cover the approach to peak, peak itself, later emission, the residual wake and the expired wake. The four spectral presets, four observed ratio pairs and evolving Geminid mixture are checked against Classic for identical exposure sample counts and summed scalar light. Reversing through the same instants on the diagnostic solution must reproduce the compact result exactly, including its linear exposure color. Both paths must agree on the entire light summary and sighting assessment. Reintegrating the 401-bin spectrum must recover the intrinsic linear color, and every available normalized color must have Y = 1 within 10⁻¹⁰.

The timed split produces a particularly useful case. Sum the shutter and wake before pixel response, with extinction 0.20 mag per air mass. At the intrinsic peak 0.932 ms after breakup, the retired parent still accounts for **92.837%** of the exposure. It contributes 47.765% after 10 ms, 1.370% after 50 ms and zero after 180 ms. Independently integrating the parent and the weighted fragment group must give the same total as integrating the whole event. Searching at 1 ms spacing and refining the brightest interval at 0.01 ms spacing puts the largest summed exposure around +39.04 ms, about 38.11 ms after the intrinsic peak. This sum has no pixel spread, sky contrast or display gain.

The geometry study keeps this peak fixed and moves the observer below the peak, back to Chicago, then south to 39° N at the same longitude. At 9.41° elevation in the last case, increasing extinction from 0 to 0.50 changes the received magnitude from +2.116 to +5.044. The constant Geminid source preview remains `#60D283` while the received preview reaches `#6AD172`. Relative reddening is illustrative. Broadband attenuation is applied once.

## CPU timing

The benchmark replays one compact trajectory per query for all six cases, from 100 ms before each peak to 175 ms after in 5 ms steps. One warmup precedes five timed repetitions. A local Node 26.13.1 run on the development MacBook Air used 1,680 queries and 507,370 historical samples per mode.

| Mode     | Median (ms) | p95 (ms) |
| -------- | ----------: | -------: |
| Classic  |      0.0342 |   0.2388 |
| Spectral |      0.0478 |   0.3250 |
| Evolving |      0.0479 |   0.3243 |

Timings include the exposure integrator and linear summation. They exclude trajectory preparation, full-spectrum generation, worker messaging, browser controls, buffer uploads and GPU work. Multiple simultaneous meteors will cost more than one query.

## Production playback

With the production build served locally, headless Chromium on the development Apple M5 used ANGLE Metal at 1280 × 800. The Chicago example started at 08:00 UTC on 14 December 2026. We used Thermal, Experimental mixture, Mixed structures, Spectral, 1×, the default mass cutoff and the All sky report open. After the initial preparation, 85 seconds of playback yielded 5,101 animation callbacks, about 60 fps. Median and 95th percentile frame intervals were both 16.7 ms. No waiting indicator was sampled after startup. This is one machine and browser configuration. It measures frame scheduling and coverage, not individual GPU command durations or sustained mobile performance.
