# Geminid arrivals

Milestone 2B generates physical crossings of the 120 km boundary. Each crossing has its own time, position, mass and incoming velocity. The simulation is independent of the camera, renderer, UI and machine clock. The [GMN activity profile](flux-source.md) and [radiant and speed model](kinematics.md) are bundled locally.

## Querying a shower

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'

const start = Date.UTC(2026, 11, 14, 8)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const local = entryRegion(site, 150)
const shower = createArrivals(837294)
const minute = shower.between(start, start + 60_000, local)
const fading = shower.recent(start, 12_000, local)
const globalSecond = shower.between(start, start + 1_000)
const expected = shower.expectedCount(start, start + 3_600_000, 1_000, 0.2)
```

- `between` takes integer UTC milliseconds and returns sorted crossings in a half-open interval. Omitting the region includes all of Earth. For long global runs query successive short windows and discard processed results. Memory grows with the number of returned events.
- `recent` includes the current millisecond and excludes the instant exactly one marker lifetime ago. Use a one-millisecond lifetime for an instantaneous query.
- `entryRegion` uses the straight-line distance from the point 120 km above the site's latitude and longitude to each crossing, both expressed in Earth-fixed coordinates. The UI radius is 150 km. This is a local sample of the upper shell.
- `expectedCount` integrates the flux over a specified area in km² **perpendicular to the stream**, optionally above a mass in mg. It skips particle generation. The expected count for a horizontal geographic region also depends on its orientation.
- `flux(longitudeDeg, minimumMg)` gives the corresponding instantaneous rate in km⁻² h⁻¹. The timeline counts generated crossings in the chosen region. Observer visibility is a later calculation.

## Scientific profile and configuration

Each [shower](../src/simulation/arrivals/profile.ts) has a stable ID, integer version and named populations. Each population has a mass distribution, a kinematic model and exactly one source of arrivals. An independent profile supplies absolute flux. A positive weight allocates a normalized fraction of the shower's common flux. Independent populations add their own flux without diluting the weighted group. For example, weights 3 and 1 split a common stream 75/25 on average. Each is its own Poisson process. Use independent curves for populations with distinct activity peaks.

The Geminid preset currently uses one empirical population. Its differential mass law is proportional to mass raised to −1.7 between 0.2 mg and 1 kg. The lower threshold and index follow the [2020–21 calibration](https://arxiv.org/pdf/2206.11365#page=14). The upper cutoff is a modeling assumption. This single slope has no independent calibration for rare fireballs. Above 1 mg the model predicts about 0.00649 km⁻² h⁻¹ at maximum, within the study's reported 0.00640 ± 0.00016. The inspector's mass selector filters the same underlying particles and scales the displayed flux by the survival fraction.

[Full shower definitions](showers.md) retain this arrival API. The generator returns explicit `showerId`, `showerVersion` and `populationId` fields. To query one member without changing its assigned share, call `createArrivals(seed, shower).forPopulation(id)`. Sampling order is deterministic across declaration order. The activity display divides total unfiltered flux by the combined peak across all profiles. Displayed flux and mean geocentric speed include the observer’s chosen mass threshold. The mean is unavailable when that filtered flux is zero.

## Identity and time

Partition the incoming plane into 100 km squares and UTC into 10-second blocks aligned to the Unix epoch. In each cell evaluate flux at both time boundaries, scale by tile area and duration, then invert the integrated linear rate at exponential waiting times. This allows any number of arrivals, including zero. The time of interest is the atmospheric crossing. At millisecond resolution distinct particles can arrive together.

The event ID encodes shower ID, dataset version, generator version, seed, population ID, base-36 UTC block number, signed tile coordinates and within-tile index. Generation uses separate keyed streams for timing, position, angular offset, speed and mass. Sampling a later property cannot consume earlier random draws. Replays require the same configuration and generator. Increment the version when changing published profiles or generation rules.

The date determines the astronomical geometry. The generated events for any year are a representative realization. There is no reconstruction or forecast of specific real meteors.

## Geometry and velocity

1. Compute the mean J2000 geocentric radiant at the block start. Its drift within ten seconds is neglected. Apply a sampled angular offset. The particle travels opposite this direction.
2. Transport the sampling plane's orthonormal axes through the same angular rotation. Shift the plane along the ray to keep it upstream. Each sample retains equal transverse area. For a regional query include extra tiles for angular dispersion and Earth rotation. Intersect the resulting bounds with the finite global bounds.
3. Advance Earth rotation to each crossing using nominal angular speed. Hold precession and nutation fixed within the block. Intersect the ray with the expanded [WGS 84 ellipsoid](astronomy.md), keeping only the first inbound intersection. Reject tangencies, misses and positions outside the requested region. The projected incidence is already implicit. A further radiant-height multiplier would suppress grazing encounters twice.
4. Use conservation of energy to convert geocentric speed to Earth-centered entry speed. Subtract the velocity of rigidly co-rotating air to obtain the atmosphere-relative vector. The [WGS 84 constants](https://earth-info.nga.mil/?action=wgs84&dir=wgs84) use km and seconds here. Entry angle is measured down from the local tangent plane, with 90° denoting vertical entry.
5. The virtual plane is a spatial sampling surface. The equivalent upstream timestamp is the crossing time less `flightFromPlaneS`, estimated at constant entry speed. No particle is advanced from a second clock. Straight rays omit gravitational deflection, focusing, winds and drag. The [zenith attraction correction](https://www.imo.net/files/books/Handbook_for_meteors_observers.pdf#page=144) remains future work.

### Regional queries during accelerated playback

Each ten-second block shares a shower and seed, population and UTC. The [stream generator](../src/simulation/arrivals/sampling.ts) processes those keys once per block and population. Every cell and property continues from a private copy of that state. The ordered keys and random draws are identical to the original generator. There is no retained state between queries.

For regional searches the [tile loop](../src/simulation/arrivals/index.ts) rejects the empty corners of the two existing rectangular bounds. Orthogonal projection cannot increase distance. Rotating the plane can move the projected center by at most the length of the center vector relative to the plane origin times `maxTurn`. The [bounds](../src/simulation/arrivals/geometry.ts) already include that allowance and observer motion. The region fits in a disk of radius `margin` centered at `(u,v)`. The Earth shell fits in a second disk of radius `limit` centered at the origin.

Pad each disk by a full 100 km tile width. The distance from a tile center to a corner is less than 71 km, so a tile whose center lies outside either padded disk cannot contain a valid crossing. Retained rays still use the full ellipsoid test. Whole-Earth generation and replay by cell keep the original bounds. The [Perseid tests](../src/simulation/showers/perseidArrivals.test.ts) compare regional results with filtered global scans, including grazing incidence.

## Display and performance

The UI caches one minute of local entries with 12 seconds of preceding history. Skipping directly to another minute rebuilds just that window. At high rates some marker lifetimes can pass between frames. The timeline and rewind recover those events. Markers show geographic entry positions, with neither luminous duration nor visibility implied. Selecting a marker still fading at the initial epoch extends the rewind limit by one minute so the original instant remains accessible.

Run `npm test` for population, timing, geometry, calibration, overlapping-site, mass filtering, cache and replay checks. Run `npm run bench` for repeated CPU queries against a Node bundle of the same engine. The benchmark warms up each workload and reports median and 95th-percentile latency over varying UTC windows near the peak. It excludes rendering and is independent of the UI cache.

## Luminous trajectories

The [2C flight model](flight-model.md) consumes these UTC instants, Earth-fixed positions, velocities and masses. [Observer projection and exposure](flight-rendering.md) determine where the modeled light appears. The wider [trajectory query](flight-region.md) can find flights that began outside the 150 km inspection sample.
