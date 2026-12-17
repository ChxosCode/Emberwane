# Replay a Perseid atmospheric crossing

Milestone 8B.2 supplies [PER v1](../../src/simulation/showers/perseids.ts) as an internal arrival definition. One population, `stream`, combines the [annual flux and mass law](README.md) with [seasonal directions and speeds](kinematics.md). It uses the existing deterministic generator and 120 km atmospheric shell. The [8B.3 empirical model](flights.md) adds light to the same crossings.

## Reproduce a minute in Chicago

Run `npm run check:perseids` from the repository root to verify the [replay examples](../../src/simulation/showers/perseidArrivals.test.ts). The equivalent TypeScript query from the project root is shown below.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { perseids } from './src/simulation/showers/perseids'

const sky = createArrivals(837294, perseids)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const region = entryRegion(site, 150)
const start = Date.UTC(2026, 7, 13, 8)
const minute = sky.between(start, start + 60_000, region)
const heavier = minute.filter((event) => event.massMg >= 0.2)
const replay = sky.recent(start + 59_999, 60_000, region)
```

At 08:00 UTC on August 13, 2026 this gives **21 crossings**, five of at least 0.2 mg. The first, `PER.1.v1.837294.stream.2ydbk0.-41.0.0`, arrives at 08:00:02.184 UTC with mass 0.047822 mg. Its geocentric speed is 58.2514 km/s. Earth's gravity raises the inertial entry speed to 59.2966 km/s, and subtracting the velocity of the rotating air gives 59.4487 km/s relative to the atmosphere.

`between` includes the initial millisecond and excludes the final one. `recent` includes its cursor, so the two example queries return exactly the same event records. Keep the ID, version, seed, generator, population and absolute time fixed. Filter the resulting particles to compare mass thresholds. Changing the minimum of the underlying mass law would define a different physical population.

## Why local rates differ from stream activity

Run `npm run bench` to repeat the [100-seed comparison](../../src/simulation/arrivals/arrivals.bench.ts). Every seed from 1 through 100 contributes one minute in a 150 km radius around the point over Chicago on the upper shell. Both mass cuts count the same generated particles.

| Start in 2026, UTC       | Radiant altitude | Mean entries/min | Mean ≥0.2 mg/min |
| ------------------------ | ---------------: | ---------------: | ---------------: |
| December 14, 08:00 · GEM |           80.31° |            23.71 |            23.71 |
| August 13, 02:00 · PER   |           14.15° |             9.23 |             1.45 |
| August 13, 08:00 · PER   |           52.21° |            28.04 |             4.74 |

Over the six hours between the Perseid samples, the incoming flux above 0.022 mg falls from 30.49 to 29.31 per 1,000 km² per hour perpendicular to travel. The higher radiant exposes more of the local area to the stream. Projecting a small patch by the sine of its center altitude predicts approximately 8.8 and 27.3 crossings per minute. The generator already includes projection through its three-dimensional intersections.

These are **physical crossings**. To estimate visible rates we still need luminous onset, trajectory brightness, observer conditions and detection. The [August trajectory study](trajectories.md) found that 245 of 12,910 recorded Perseids began at or above 120 km. Retaining the existing shell can omit their earliest light. The straight-line approximation also omits gravitational bending and focusing.

## Regional discovery

The [generator](../arrivals.md) partitions UTC into ten-second blocks. A query examines a conservative set of 100 km tiles, expanded for the full 8° angular bound and Earth's rotation. The exact region test uses the Earth-fixed crossing position. Global enumeration uses the same random streams without the regional restriction.

The flux profile vanishes outside its solar-longitude endpoints. A block with zero flux at both ends contributes nothing. When the season begins inside a block, the generator uses the direction at the block start and interpolates the rate between its two endpoint values. This approximates the exact turn-on time within that block. The [season tests](../../src/simulation/showers/perseids.test.ts) cover both aligned 2026 endpoints and the partially active blocks in 2025.

The regression tests compare nine regional queries against three one-second global scans totaling 3,306 entries. Two scans straddle block boundaries and cover overlapping Chicago areas and both poles. The third checks a grazer at the equator, 123° west. All regional results match the filtered global records, including order and physical fields.

With seed 6 at 08:00:33.344 UTC on August 13, the mean radiant is 0.32° below that site's horizon. The individual radiant is 0.21° above it. The particle `PER.1.v1.6.stream.2ydbk3.-66.-1.0` enters at 0.947° below the tangent at its crossing point. Rejecting this region using the mean alone would lose that event. A separate constructed ray approaches 8° of dispersion at the end of a block and tests both global and regional search margins.

## Performance

The benchmark uses seed 374740 for GEM and 6 for PER. Each workload warms up on 20 queries, then completes 120-query sweeps in one-second increments for at least half a second. The local windows cover the previous 12 seconds or one minute plus 12 seconds of history. The global query enumerates one second. The aggregate query integrates one hour of flux over 1,000 km² perpendicular to travel without generating particles.

Measurements below use Node 26.13.1 on Apple silicon. Each group of three columns gives median CPU milliseconds, 95th-percentile milliseconds and mean crossings per query. Times are UTC in 2026. The equatorial and southern sites use longitudes 123° W and 87.6298° W respectively.

| Site and start             | 12 s median |   p95 | Count | 72 s median |   p95 | Count |
| -------------------------- | ----------: | ----: | ----: | ----------: | ----: | ----: |
| GEM Chicago · Dec 14 08:00 |       0.029 | 0.046 |  4.17 |       0.137 | 0.172 | 27.01 |
| PER Chicago · Jul 23 08:00 |       0.072 | 0.109 |  0.10 |       0.279 | 0.323 |  0.24 |
| PER Chicago · Aug 13 02:00 |       0.688 | 0.821 |  2.79 |       3.563 | 3.871 | 14.26 |
| PER Chicago · Aug 13 08:00 |       0.253 | 0.309 |  4.47 |       1.309 | 1.424 | 28.57 |
| PER Equator · Aug 13 08:00 |       0.733 | 0.883 |  0.10 |       3.872 | 4.073 |  0.38 |
| PER 40° S · Aug 13 08:00   |       1.058 | 1.267 |  0.00 |       5.599 | 6.026 |  0.00 |
| PER Chicago · Aug 21 08:00 |       0.095 | 0.140 |  0.21 |       0.379 | 0.433 |  1.18 |

| Start            | Global median |   p95 |    Count | Aggregate median |   p95 | Expected count |
| ---------------- | ------------: | ----: | -------: | ---------------: | ----: | -------------: |
| GEM Dec 14 08:00 |         4.413 | 4.558 |   730.80 |            0.725 | 0.772 |          19.95 |
| PER Aug 13 08:00 |         5.783 | 5.964 | 1,076.56 |            0.726 | 0.774 |          29.30 |

The wider Perseid dispersion increases the search area, especially for low or hidden radiants. The slowest local query returned zero entries at 40° S. Retain conservative discovery until flight workloads justify a tighter bound. These times cover arrival queries only and vary with hardware and system load. They exclude luminous flight calculations, visibility and rendering.
