# Historical visual photometry · Comets C.2.1

**Research calibration · December 28, 2026.** The [model](../src/astronomy/comets/photometry.ts) estimates the apparent integrated visual magnitude of the coma as seen from Earth, before the local sky modifies its contrast. A lower magnitude means a brighter head. The estimate includes its central concentration. Dust and plasma tails have separate display profiles. The [BAA visual-equivalent magnitude convention](https://britastro.org/pdf/CometSection/tail40.pdf#page=23) excludes the tail when integrating the coma. Historical observers differ in their apertures, extinction corrections and inclusion of light near the tail.

## Source laws

The [C.1 trajectory](comet-catalog.md) supplies heliocentric distance r and geocentric distance Δ, both in au, and the Sun–comet–Earth phase angle. Each empirical branch has the form `H + k log10(r) + 5 log10(Δ)`. The coefficients below come from published visual observation analyses by the German Comet Section (VdS/FGK). The day offset t uses reception UTC relative to the catalog's geometric perihelion, with 86,400 seconds per day.

| Source                                                                    | Inbound (H, k)              | Outbound (H, k) | Emberwane transition                          |
| ------------------------------------------------------------------------- | --------------------------- | --------------- | --------------------------------------------- |
| [Hale-Bopp](https://fg-kometen.vdsastro.de/koj_1997/c1995o1/95o1_aus.htm) | (0, 6.6), then (−0.8, 12.5) | (−1, 8)         | Blend from t = −65 to −55 days, then −5 to +5 |
| [NEOWISE](https://fg-kometen.vdsastro.de/koj_2020/c2020f3/20f3eaus.htm)   | (7.1, 13.1)                 | (6.3, 10)       | Blend from −4 to +4 days                      |
| [McNaught](https://fg-kometen.vdsastro.de/koj_2006/c2006p1/06p1eaus.htm)  | (6.2, 12)                   | (4.1, 11.2)     | Bridge the published gap from −2 to +2 days   |

The branch transitions are modeling choices. They use cubic smoothstep in magnitude space with zero slope at each blend endpoint. Distance enters once. The viewer does not also apply the Horizons total magnitude, another Earth-distance correction or a scattering adjustment to the resulting coma flux.

### McNaught's high-phase surge

The FGK analysis attributes roughly 1–1.5 magnitudes of peak enhancement to the favorable geometry around January 14. The [BAA's contemporaneous report](https://britastro.org/journal_old/pdf/117-2notes.pdf#page=2) also cautions about aperture effects and the distinction between nuclear and total estimates. The [Marcus phase model](https://www.hou.usra.edu/meetings/acm2023/pdf/2348.pdf) provides physical context.

C.2.1 uses a bounded empirical approximation to the excess light. A smoothstep from 125° to 150° varies the correction from zero to −1 magnitude. The weight stays at one within 1.2 days of perihelion and tapers smoothly to zero at two days, so the correction only acts in the gap between the two published fits. The signed scattering reading is already included in the displayed magnitude. Zero indicates no _additional_ correction. This is a deliberately limited approximation, with no inference of grain properties or claim to recover a measured phase function.

## Separate comparison data

Graph markers come from the following [numerical summaries](../src/astronomy/comets/data/photometryChecks.ts). Their magnitudes never control the curve. A marker within five days flags nearby evidence for the graph. That label is a proximity indicator, with no statistical confidence implied. Some markers represent a single estimate, particularly near McNaught's difficult daylight peak. Times represent medians of fractional UT dates. Their conversion to seconds for navigation does not increase source precision.

- **Hale-Bopp.** The April 1997 _International Comet Quarterly_ tabulation in the [NASA technical report](https://ntrs.nasa.gov/api/citations/19980018179/downloads/19980018179.pdf#page=59) supplies printed pages 103–105, 107–129 on alternate pages and 130–134. Printed page 103 corresponds to PDF page 59. For each selected page the first three numeric 1997 visual magnitude entries were read manually, skipping blanks, limits, colon-marked entries and method N (nucleus or condensation). The marker holds the median magnitude and median time of those entries. This convenient page sample ends on April 23. The later fit has no local comparison markers.
- **NEOWISE and McNaught.** The [NEOWISE log](https://www.shopplaza.nl/astro/cometobs/20F3OBS.HTM), [McNaught log](https://www.shopplaza.nl/astro/cometobs/06P1OBS.HTM) and [observer key](https://www.shopplaza.nl/astro/cometobs/KEYOBS.HTM) identify the observing reports. The preparation tool accepts an optional leading plus or minus sign and rejects limits, colon-marked magnitudes and method N. Multiple reports from one observer on a UT day contribute one median value. The marker then takes the median magnitude and representative date across these observer-days.
- NEOWISE uses seven-day groups starting June 1, two-day groups from July 6 and seven-day groups from August 3. McNaught uses seven-day groups starting December 1, one-day groups from January 5, three-day groups from January 21 and seven-day groups from February 1. A new interval ends the previous group. Only the rapid one-day sampling interval accepts groups with fewer than two observer-days. Instrument and observer effects remain in the data.

Each marker retains the number of estimates, distinct observers and observer-days. An observer-day is one person on one UT day. In the logs, multiple estimates in that group contribute one median to a multi-day summary. The ICQ markers retain their original three-entry page medians. The instrument and method lists give the union of the contributing [ICQ codes](https://pdssbn.astro.umd.edu/holdings/pds4-compil-comet:halebopp-v1.0/document/icqkeys.pdf). They cannot reconstruct which instrument belongs to a particular method.

The refinement restored the explicit `+0.8` magnitude on [January 22.789 UT](https://www.shopplaza.nl/astro/cometobs/06P1OBS.HTM). The January 21–23 group now contains three observer-days from two observers. Its median changes from +0.5 to +0.8 mag, with a representative UTC time on January 22 in place of January 23. The other 57 dates and magnitudes are unchanged. This shifts the McNaught comparison mean absolute error from 0.55 to 0.58 mag. A marker can change the five-day proximity label, but never the modeled light.

### Measured discrepancies

The [tests](../tools/visual/comets/photometry.test.ts) compare predicted minus reported magnitude at each marker's representative time, weighting each marker once. These check observations are separate from the code's calibration inputs. Published analyses may include some of the same observers or data, so the comparison cannot establish out-of-sample accuracy. A negative mean error indicates an estimate brighter than the observed sample.

| Comet     | Markers | Mean error | Mean absolute error | Largest absolute error | Brightest hourly model sample |
| --------- | ------: | ---------: | ------------------: | ---------------------: | ----------------------------: |
| Hale-Bopp |      20 |      +0.07 |                0.19 |                   0.66 |                         −0.66 |
| NEOWISE   |      21 |      −0.03 |                0.25 |                   0.62 |                         +0.82 |
| McNaught  |      17 |      −0.32 |                0.58 |                   1.24 |                         −5.54 |

McNaught is the least certain case. Keep its differences visible in review, especially near perihelion. The tests also check hourly continuity through all 424 catalog days, the bounds of the extra high-phase response and a single inverse-square observer-distance term. Regression tolerances protect the current model and do not certify its scientific accuracy.

## McNaught after maximum

**Decision for the refinement pass.** Keep the published decline and the bounded forward-scattering adjustment. The six January 18–28 medians are all fainter than the model, with a mean difference of 0.89 mag. Just two observers contribute. The extra scattering term is already zero throughout this interval. Changing that term would affect the peak without explaining this discrepancy.

For a sensitivity check, add up to +0.50 mag to the current estimate. With d the fractional January UT day (February 4 = 35), let t be the smaller of (d − 16)/4 and (35 − d)/9, clamped to [0,1]. The trial adds 0.50 × t² × (3 − 2t). This speeds the initial decline, holds the offset on January 20–26 and returns to the published curve by February 4. It was evaluated offline only. Each row below uses mean absolute differences in magnitudes before rounding.

| Comparison                                                    | Current | Faster fade |
| ------------------------------------------------------------- | ------: | ----------: |
| Six January 18–28 viewer medians                              |    0.89 |        0.44 |
| All 17 McNaught viewer medians                                |    0.58 |        0.43 |
| Five same-observer 7×50 estimates from Florianópolis          |    0.72 |        0.72 |
| Nine additional Brazilian observer-days, including those five |    0.47 |        0.63 |

The trial was motivated by the first group, so improvement there is expected. For a separate comparison, use the [REA Brasil log](https://rea-brasil.org/cometas/observ06p1.htm) for January 18–28. Take one starred estimate per observer-day, keeping the 7×50 measurement when multiple instruments were used. The dates are 18.94 and 20.93 (Boiçucanga, 10×50), 20.96 (São Paulo, 11×80), 24.95 (Araçatuba, unaided), and 23.94, 24.95, 26.33, 27.32 and 28.33 (Florianópolis, 7×50). Use the listed magnitudes at their fractional UT days without a second extinction correction. The log explicitly describes atmospheric corrections at several sites. The last three 7×50 reports were made only 3.6°–5° above the horizon. The two final January dates in this series favor the current model.

[Mattiazzo’s account](https://www.yp-connect.net/~mmatti/_private/2006p1_mcnaught.htm) places the comet around −1 mag on January 18 and +1 mag on January 24, also suggesting a possible faster decline. Those date-level descriptions lack precise measurement times and were kept out of the numerical comparison. The samples overlap in dates and may overlap the underlying published fits. Differing observing methods, apertures and low elevations make a universal correction premature. The external comparisons remain outside the viewer markers and have no effect on dust brightness.

## Reproduction and attribution

The original reports, PDF and source pages remain outside the repository. The research viewer uses a small set of numerical checks and analytical coefficients. Credits above apply to the underlying measurements and fits. Revisit attribution, distribution terms and the suitability of the sample before adding any of this data to a public application build.

Save the two linked observation logs as `neowise.html` and `mcnaught.html` in an external cache. The [offline reduction](../tools/visual/comets/photometry.py) includes the page-level medians from the ICQ tabulation. It requires Python 3.9 or later and has no package dependencies.

```sh
python3 tools/visual/comets/test_photometry.py
python3 tools/visual/comets/photometry.py --cache /path/to/cache
npm test -- tools/visual/comets/photometry.test.ts --silent=false --reporter=verbose
```

The archived inputs had these SHA-256 digests. Review source changes before using `--write` to regenerate the numerical checks.

| Input        | SHA-256                                                            |
| ------------ | ------------------------------------------------------------------ |
| ICQ PDF      | `7ff52e6b84e0b77a98f0a6cff245adc49b28c0716a2c65cf02929a38dbe57528` |
| NEOWISE log  | `b2392ff8f13a38e3f2754d932bb10a98d81ba134d5c8028d44ecdde409a714a4` |
| McNaught log | `3d25d0ed69e77c7f80fb113cb3b3ed44e2794499294d3503836ac80b9d62f1f0` |
