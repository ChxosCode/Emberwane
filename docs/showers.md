# Adding a meteor shower

Emberwane uses one shower per observation. A shower can have several simultaneous populations. The public [catalog](../src/simulation/showers/index.ts) publishes the Geminids (`GEM.1.1`) and Perseids (`PER.1.2`). The fictional camera demo remains a separate experience.

## Test arrivals before registration

A [`Shower`](../src/simulation/arrivals/profile.ts) supplies everything needed for atmospheric crossings. The [Perseid example](perseids/arrivals.md) calls `createArrivals(seed, perseids)` directly with a single physical stream. Keep these definitions in their own modules outside the public catalog. This lets the scientific checks exercise real arrivals without bundling provisional data into the app.

The [8B.3 internal definition](perseids/flights.md) extends the same arrival record with a supported Empirical model. It calls `prepareShower` outside the registry and passes the resulting definition explicitly through the flight, exposure and sighting queries. Calibration revision 1 stays empirical-only to preserve the held-out validation.

The [public Perseid definition](../src/simulation/showers/perseidNumerical.ts) uses the same arrival data and Empirical calibration plus the two experimental models and a [calendar guide](sky-navigation.md). Import `perseidShower` for the current revision. `showerRegistry.get('PER', 1)` selects by arrival version and returns that same revision. The frozen study imports its own historical definition. Workers receive the complete definition as plain data. A calibration change retires incompatible work while keeping the particle IDs.

The [preparation module](../src/simulation/showers/prepare.ts) owns immutable definition snapshots and the derived flux cache. Presets used by the registry can import preparation directly to avoid a circular dependency. `peakDateUtc(shower, year)` returns a UTC date for the first maximum of the combined unfiltered activity in that year. It searches the fitted longitude knots and calendar edges, then bisects the J2000 ephemeris through the longitude wrap. A new observation uses the selected shower's own thresholds and supported defaults.

Once a flight model has been verified across the full mass and speed range, reuse the arrival definition in a `ShowerDefinition`. Add the supporting evidence, model declarations, defaults and navigation data before registration. Keep the arrival version if the physical stream is unchanged. A call that omits the shower still selects the Geminids.

## Start with the data

Read the [type definitions](../src/simulation/showers/types.ts) alongside the [Geminid preset](../src/simulation/showers/geminids.ts). Keep new presets in their own modules. An export typed as `ShowerDefinition` should contain only plain data and remain valid after a structured clone. Register the definition in `createShowerRegistry` once the science and browser checks pass. The application does not need a separate branch for each new shower.

1. Assign a stable ID and positive integer version. Set the display name, singular adjective, classification, parent body when known, and optional nominal ZHR. Record the dataset, usage terms, source references, assumptions and limitations. Credit the applicable observations for each fitted model.
2. Specify activity as flux in particles per km² of stream cross section per hour above the population's minimum mass. Use ordered, unwrapped J2000 solar longitudes, for example 356°, 360°, 365°. ZHR is a reference value. It has no role in sampling particles. See [flux calibration](flux-source.md).
3. Assign each population a unique ID, bounded mass law in mg, [kinematics](kinematics.md) and one activity source. Positive weights split the common flux. Absolute profiles add their own particles independently. Weights describe incoming particles. Different visibility probabilities change their shares of observed events.
4. Set the primary population for general navigation, the constellation abbreviation, the HIP identifiers of guide stars and the labels for each radiant source. The optional calendar uses triples of solar longitude, J2000 right ascension and declination in degrees. Its last knot is exclusive. The catalog guide, the mean physical radiant and the sampled direction of a meteor serve different purposes.
5. Declare support and defaults for the three flight models, set the initial cut in mg and supply the available mass thresholds. Set material, fragmentation, emission and composition defaults. A population can override these. An explicit observer selection takes priority over the population default. Use the existing profile IDs and solver conventions.
6. Validate and freeze the data with `prepareShower` or register it through the catalog. Check the activity and navigation windows, including any period in which a secondary population alone is active. The primary fit must remain valid throughout the combined activity.

## Declare scientific support

| Model     | Evidence and bounds                                                                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empirical | Supply a shower-specific pulse calibration, mass and geocentric speed ranges, magnitude coefficients, angular dependence, scatter, altitude limits, brightness anchors and a conservative path length. Check against independent observations when available. |
| Classical | Declare the supported mass and speed domain and check atmospheric drag, termination, energy accounting and numerical convergence.                                                                                                                             |
| Thermal   | Check the same domain with heating, mass loss, fragmentation and both compact and diagnostic solutions. Check dependent emission, illumination, Train and Recovery tools.                                                                                     |

Use `null` for unsupported models. Omitted population overrides inherit the shower declaration. Each non-null model has a confidence level and a description. The whole sky requires support for every population. The inspector can compare additional models supported for the selected population. A supported Empirical flight may still be dark if it never reaches luminous onset. A worker failure is a separate state.

Empirical models can supply `anchorScatter` with one triple per height anchor, in the same order. The sampler interpolates onset scatter in km, peak-fraction scatter and the correlation between onset and terminal heights. Omitting the table keeps the pooled values. An optional positive `onsetRolloffKm` turns the last part of the onset range into a smooth approach to the ceiling. The Geminids omit both options and retain their original sampling and bounds.

The Geminid 30–38 km/s geocentric range is an engineering envelope around the adopted seasonal drift and bounded scatter. It does not establish uniform observational accuracy throughout that range. The [solver](entry.md) takes air-relative speed. Entry generation already applies the gravitational speed correction and subtracts the rotating atmosphere. Keep the 120 km boundary and confirm its applicability before adding faster showers. The shared numerical equations and the material emission comparison have their own [assumptions](composition-light.md). A model's ability to run is insufficient evidence of calibration.

The physical trial editor has a narrower [input envelope](../src/simulation/solutions/experiment.ts) than the original trajectory solver. Out-of-range originals remain inspectable. The editor explains why mass or breakup trials are unavailable, while visual edits can still be restored and reset. Opening a Thermal comparison uses the same resolved structure as observing that population with Thermal.

## Query and replay

```ts
import { showerRegistry } from '../src/simulation/showers'
import { createArrivals, entryRegion } from '../src/simulation/arrivals'
import { createFlightQuery } from '../src/simulation/flights/region'

const shower = showerRegistry.get('GEM', 1)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const seed = 837294
const start = Date.UTC(2026, 11, 14, 8)
const arrivals = createArrivals(seed, shower)
const entries = arrivals.between(start, start + 60_000, entryRegion(site, 150))
const flights = createFlightQuery(site, seed, shower)(start, start + 60_000)
```

The first query counts local crossings. The second discovers potentially visible luminous trajectories, including distant and earlier arrivals. `arrivals.forPopulation(id)` keeps the original shared normalization. Rebuilding a shower with only one weighted member would give it the whole flux.

For other application entry points, pass the definition explicitly into the observation, sighting and numerical factories. The app's optional `start` prop accepts a shower, site and epoch inside an observation, seed, optional view and play state. The real app remains on the Chicago opening. Guided examples pin their intended definition and restore the suspended observation on exit.

## Versioning rules

| Change                                                           | Required action                                                                                                      |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Spelling, description, credits or nominal ZHR                    | Keep both revisions and existing event IDs.                                                                          |
| Physical activity, population ID, weight, mass law or kinematics | Increment the arrival definition version. Retain the original definition for any replay contract that requires it.   |
| Scientific calibration, support or physical defaults             | Increment `calibrationVersion`. Preserve arrivals, invalidate affected solutions and reject incompatible saved work. |
| Random sampling algorithm or event partitioning                  | Version the generator and provide compatibility fixtures before changing it.                                         |

A given ID and arrival version has one catalog entry. The registry rejects ambiguous registrations and unknown versions. Never reuse an identity for changed physical data. Runtime settings, terrain and observer conditions do not enter the keyed arrival random streams.

## Verification before publication

- Compare optimized queries with a low-flux global scan across multiple sites and both sides of the seasonal wrap. Include grazers and exact interval endpoints. Require zero missed contributing events. See [Empirical discovery](flight-region.md) and [numerical discovery](numerical-region.md).
- Check IDs and physical fields before and after seeking, changing thresholds, reordering populations and changing model revisions. Verify that independent streams do not disturb one another.
- Run `npm run check` and `npm run test:e2e`. The [synthetic fixture](../e2e/fixtures/shower.ts) mounts the real app with a separate Vite HTML entry. Run `npm run test:e2e -- e2e/shower.spec.ts` for the targeted workflow. Use `/e2e/fixtures/shower.html#numerical` on the development server to check a missing Empirical calibration. Use `#empirical` to verify that spectral edits remain recoverable without either numerical model. Production has no such entry.
- Compare the arrival, flight, visibility, numerical sky, solution, appearance and landscape benchmarks. Capture matched stills with `npm run baseline -- --stills`. Compare like-for-like quality, viewport, GPU, browser, seed, time, landscape revision and lens settings.

## 8A compatibility results

The pre-change reference used the corrected Mountain Valley mask at obstruction revision 4 and the Open Prairie default. The comparison used the same Node 26.13.1 and Chromium 160 environment on Apple silicon.

- At Chicago from 08:00 through 08:02 UTC on December 14, 2026, seed 837294, the 150 km query returned the same 38 entries. Serialized physical fields, Empirical flights and compact Classical and Thermal traces matched the earlier run after excluding the two new identity fields. The [regression test](../src/simulation/showers/index.test.ts) pins the opening particle and its pulse.
- The [desktop capture](visual-baselines.md) at 1280 × 800 and DPR 1 reproduced all 42 scene stills and 35 matched sky controls byte for byte. The measurement CSV also matched. These checks cover the astronomical sky, meteors, illumination and both landscapes.
- [Three independent test populations](../src/simulation/flights/discovery.test.ts) at nominal geocentric speeds of 19, 43 and 69 km/s were compared with exhaustive whole-Earth enumeration across the solar-longitude wrap. The optimized queries included every sampled contributing flight. The separate one-hour terrain benchmark recovered all positive reference cases for both masks.

| Local benchmark                                  |   Before 8A |    After 8A |
| ------------------------------------------------ | ----------: | ----------: |
| 1× Chicago flight sampling, median               |    0.087 ms |    0.084 ms |
| 1× Chicago flight sampling, p95                  |    0.163 ms |    0.151 ms |
| Thermal sky, Chicago CPU frame p95               |     1.30 ms |     1.32 ms |
| Thermal sky, Chicago cache                       |   24.06 MiB |   24.06 MiB |
| Thermal sky, low radiant cache                   |   51.67 MiB |   51.67 MiB |
| Numerical buffers for selected solutions, median | 273.441 KiB | 273.441 KiB |

These short CPU runs check for regressions in the original preset. They do not establish sustained GPU throughput or performance on a physical phone. The synthetic fixture validates integration. A scientific preset requires its own observational evidence and numerical checks.
