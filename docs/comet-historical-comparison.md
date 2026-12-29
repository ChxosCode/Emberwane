# Comets · Phase F — Historical comparison

**Qualified with an accepted extreme-polar limitation.** All 187 sightlines through 89° absolute latitude met the 60″ head-direction target. All 15 at 89.98° S missed it. Their apparent equatorial directions, elevations and projected anti-solar angles remained within tolerance. Keep the discrepancy visible when assessing the shared Earth orientation approximation. The orbital solutions, brightness laws, dust settings and public behavior are unchanged.

## Where the head appears

The [offline science check](../tools/visual/comets/fScience.ts) compares local unit vectors, so an azimuth wrap through north cannot create a spurious full-turn error. The second angle is the projected Sun-to-comet direction (PsAng) east of celestial north. A visible dust curve may differ from this axis. The thresholds are below one arcminute for local separation and below 0.1° for axis error. See the definitions of observer quantities 4, 27 and 45 in the [JPL Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html).

| Airless apparent comparison                                | Sightlines | Largest local separation | Largest PsAng difference | Local misses |
| ---------------------------------------------------------- | ---------: | -----------------------: | -----------------------: | -----------: |
| [Original observing sites](comets.md)                      |         10 |                   3.375″ |                 0.00057° |            0 |
| [C.1 withheld site queries](comet-catalog.md#verification) |         87 |                   7.200″ |                 0.00202° |            0 |
| F · Equator and southern cities                            |         30 |                   7.017″ |                 0.00208° |            0 |
| F · 85° N and S                                            |         30 |                  12.735″ |                 0.00229° |            0 |
| F · 89° N and S                                            |         30 |                  36.525″ |                 0.00219° |            0 |
| F · 89.98° S                                               |         15 |               1,479.051″ |                 0.00178° |           15 |

The [105 additional fixtures](../tools/visual/comets/fixtures/extraObservers.ts) use five times per comet at seven sites each. Two times probe geometry near encounters or twilight. Three fall within a minute of the supplementary brightness reports. The Brazilian sites approximate the respective cities, with representative elevations. The other sites are synthetic. Holding longitude (179.99° W) and elevation (2,800 m) fixed across the high-latitude samples isolates latitude. These comparisons include below-horizon directions. They test interpolation and projection against separate requests for the same underlying orbits.

### Why the extreme south differs

The largest disagreement was Hale-Bopp on 13 June 1997 at 21:07 UTC. Raw separation reached 0.411°. Across the 15 extreme rows, elevation errors stayed below 0.520″ and apparent equatorial separation below 0.151″. The reference direction for local north becomes poorly conditioned close to a geographical pole. The [shared astronomical frame](../src/astronomy/ephemeris.ts) approximates UT1 with UTC and neglects polar motion.

To test that explanation, the offline check projects an independently measured pole into the observer's east and north basis. It approximates the pole as `(xp, −yp, 1)` in Earth-fixed coordinates with xp and yp in radians, then adds `atan2(east, north)` to the reference azimuth. The sign follows the Greenwich and 90° W pole convention. [USNO Earth orientation definitions](https://maia.usno.navy.mil/information/what-is-eop) · [IERS topocentric transformations](https://www.iers.org/iers/en/service/faqs/theicrs/topocentriacanglesxyt)

That single rotation reduces the largest residual to 21.87″. This supports a local bearing explanation. It is only a sensitivity test. The application does not make that rotation and its 15 misses remain in the raw results. The check reports `review` for those misses. Other local errors beyond tolerance, excessive elevation or equatorial errors and excessive PsAng errors still fail verification. Avoid drawing a universal latitude cutoff from one longitude and 15 timestamps. The Phase F decision accepts this documented limitation and defers any change to Earth orientation to a separate review of all sky objects. This decision does not waive new errors at other sites.

## Brightness against dated visual estimates

The original [58 comparison markers](comet-photometry.md#measured-discrepancies) remain separate from the nine additional samples. Their mean absolute discrepancies remain 0.19 mag for Hale-Bopp, 0.25 for NEOWISE and 0.58 for McNaught. The established regression limits for each fixed set remain a mean absolute error below 0.65 mag and a largest error below 1.7 mag.

For the new comparison, choose one observer, location and binocular size per comet, then fix three dates before evaluating the model. Each sample is an individual visual estimate of integrated coma magnitude (m1). The source gives fractional UT days to 0.01 day, about 14 minutes. The generated UTC timestamps preserve those fractions without implying second-level precision. Use the modeled **Estimated coma** before local extinction. A negative residual means the model is brighter. Do not include the illustrated tails or add the simulated atmosphere a second time.

| Comet     | Reported UT day | Reported m1 | Estimated coma | Model minus report |
| --------- | --------------- | ----------: | -------------: | -----------------: |
| Hale-Bopp | 1997 May 1.87   |        +0.5 |          +0.47 |              −0.03 |
| Hale-Bopp | 1997 Jun 1.89   |        +2.0 |          +1.96 |              −0.04 |
| Hale-Bopp | 1997 Jun 13.88  |        +3.0 |          +2.46 |              −0.54 |
| NEOWISE   | 2020 Aug 1.90   |        +5.3 |          +5.12 |              −0.18 |
| NEOWISE   | 2020 Aug 23.91  |        +8.2 |          +8.21 |              +0.01 |
| NEOWISE   | 2020 Sep 6.93   |        +9.2 |          +9.57 |              +0.37 |
| McNaught  | 2007 Jan 29.96  |        +2.8 |          +1.87 |              −0.93 |
| McNaught  | 2007 Feb 1.95   |        +3.1 |          +2.57 |              −0.53 |
| McNaught  | 2007 Feb 6.99   |        +3.2 |          +3.56 |              +0.36 |

- **Hale-Bopp.** Willian C. Souza in São Paulo, 7×50 binoculars, method S. Take his first May, first June and final June entries with that instrument, beyond the previous April cutoff. The June 13 estimate differs most. [REA Brasil observation log](https://rea-brasil.org/cometas/observ95o1.htm)
- **NEOWISE.** J. Aguiar in Campinas, 25×100 binoculars, method S. Take the first August entry, the first after August 15 and the final September entry with that instrument. The model follows the decline, crossing from slightly brighter to fainter. [REA Brasil observation log](https://rea-brasil.org/cometas/observ2020f3.htm)
- **McNaught.** Alexandre Amorim in Florianópolis, 7×50 binoculars. The selected reports follow the [January 18–28 comparison](comet-photometry.md#mcnaught-after-maximum). The log records extinction corrections for these low-altitude groups, moonlight on the first two and methods B, M and B respectively. The model is considerably brighter on January 29 but fainter by February 6. [REA Brasil observation log](https://rea-brasil.org/cometas/observ06p1.htm)

The selected Hale-Bopp and NEOWISE entries do not state an individual extinction correction. Retain that uncertainty rather than guessing the actual air column. Different instruments, observing conditions and possible overlap with published fits or earlier compilations limit the inference. Three dates from one observer cannot establish a universal correction. Retain the current model and keep these external checks out of its fitting, evidence labels and public files.

## Time and boundary verification

Every hour across 424 supported days was sampled for finite activity, continuity and a valid dust bracket. The largest adjacent hourly magnitude change was 0.085 mag. At each internal handoff the adjacent dust intervals shared a boundary and the head and projected axis changed by less than 0.031″ across a two-millisecond span. Direct calculation, elapsed time from the opening and reversal from the last covered millisecond gave identical numerical positions one quarter millisecond into each new interval.

| Comet     | Hourly samples | Internal handoffs | Cadence changes |
| --------- | -------------: | ----------------: | --------------: |
| Hale-Bopp |          4,344 |               799 |               6 |
| NEOWISE   |          2,928 |               601 |               3 |
| McNaught  |          2,904 |               891 |               5 |

The [regression tests](../tools/visual/comets/fScience.test.ts) also check that a 4.5 km increase in elevation changes the observer-relative vector exactly once. Per comet, an equatorial rise and set and a high-latitude azimuth crossing through north were bracketed to one millisecond. Neither a zero-altitude crossing nor a wrapped azimuth breaks vector continuity. The first and last supported milliseconds retain the comet. The adjacent uncovered instants have no position, activity or dust interval. These are numerical checks. The main application’s playback, screenshots and resource lifetime need their own evidence.

## Reproduction and credits

Run `npm run qualify:comets -- --science` for the offline report and `npm test -- tools/visual/comets/fScience.test.ts` for its focused regressions. The report records raw sightline residuals, the pole diagnostic and both brightness samples separately.

NASA/JPL Solar System Dynamics Group, [Horizons](https://ssd.jpl.nasa.gov/horizons/) DE441, retrieved December 28, 2026. The [fixture builder](../tools/visual/comets/prepareQualification.py) reuses the C.1 parser and the [original pinned orbit solutions](comet-catalog.md#data-and-reproduction). It issues one observer table per site and comet when explicitly requested. It checks the signature in each stored response (1.2), timestamps, coordinates and target. The separate polar diagnostic uses linearly interpolated Bulletin A measurements from [IERS/USNO daily data](https://maia.usno.navy.mil/products/daily.htm), [finals2000A.all](https://maia.usno.navy.mil/ser7/finals2000A.all), columns 18–27 and 38–46 per the [format description](https://maia.usno.navy.mil/ser7/readme.finals2000A).

To reproduce the derived fixtures against local source archives, use Python 3.9 or later.

```sh
python3 -B tools/visual/comets/prepareQualification.py --cache /path/to/phase-f/raw --eop /path/to/finals2000A.all
python3 -B tools/visual/comets/prepare.py --cache /path/to/phase-c1/raw --compare-strides
```

The separate C.1 reproduction rechecked 1,696 withheld geocentric samples at six-hour knot spacing. The largest angular discrepancy was 0.047″. This archive step is outside the routine offline command. To refresh F sources, use a fresh cache, add `--fetch` and observe [JPL’s service policy](https://ssd-api.jpl.nasa.gov/doc/index.php). Review any source changes before using `--write`. The raw responses and Earth-orientation archive stay outside Git.
