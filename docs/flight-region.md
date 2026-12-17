# Finding luminous flights

The [flight query](../src/simulation/flights/region.ts) takes a site, the same seed as the [arrival generator](arrivals.md) and an optional shower definition. Each call accepts a closed interval of absolute UTC milliseconds, including fractional endpoints. Use equal endpoints for an instant. For the current wake, include the previous 180 ms. The camera is absent from the query. Later rendering stages handle precise occlusion, field of view and brightness.

`createFlightQuery(site, seed, shower)` requires empirical support for every population. Omitting the definition retains the original Geminid behavior. The query resolves shared weights once, obtains a separate regional search for each population and orders the combined flights by atmospheric crossing time and then event ID. A population's flux retains its share when queried separately. The [sightings query](../src/simulation/visibility/sightings.ts) accepts the same shower after its optional obstruction argument and assigns events to report intervals by peak time.

The entry inspector counts crossings in a 150 km region. A flight can enter much farther away and still reach the visible sky. With seed 837294 at the equator, 7° east, elevation 10 m, a grazer enters below the observer's horizon at 07:59:39.617 UTC on 14 December 2026. At 08:00 UTC the same particle is luminous above the horizon. The [regression tests](../src/simulation/flights/region.test.ts) exercise this case and check regional results against a global scan.

## Conservative bounds

1. Stretch the Z coordinate by the ratio of Earth's equatorial to polar radii. Earth becomes a sphere, straight lines stay straight and lengths can only increase. A visible point on or below the highest possible emitting shell lies within the sum of the observer's and shell's tangent distances. Each distance is `sqrt(radius² − EarthRadius²)`. For a site below the reference ellipsoid, shrink the sphere to the observer radius for this bound.
2. Bound the distance traveled **before** a visible sample. In stretched coordinates let P be a possible sample and u a unit vector pointing back along its path. The entry point is P + d u. Expanding its squared radius gives a quadratic upper bound on d. Bound P·u using the observer's location and range, the maximum directional offset, Earth rotation, co-rotating air speed and the axis stretch. For steep arrivals this sharply shortens the required history.
3. Move the center of the entry search upstream by half the bounded travel distance. Increase the radius by that half-distance plus a margin for the change in direction. Reject a flight only if even its closest luminous point is outside the range bound. A flight can pass through the region with both endpoints outside it.
4. Apply these bounds to the generator's ten-second entry blocks. Skip a block only for inactivity if both endpoint fluxes vanish, before evaluating seasonal motion. Compute the lookback separately for each population, using its calibrated maximum path divided by a conservative lower speed bound. Cache enough blocks to cover this lookback plus four, including cheap bounds for blocks skipped on the current call. The default Geminids retain their 16-block cache. Seeks rebuild only the neighborhoods of the requested instants.

The [shared bound](../src/simulation/flights/discovery.ts) uses the population's own radiant direction, dispersion and speed scatter. For the history bound, subtract the maximum drift over half an orbit and the bounded speed scatter from the mean geocentric speed. For each active block, use its actual drifting mean and subtract the same scatter allowance. Subtract a further 0.5 km/s for air rotation in both cases. A floor of 10 km/s remains conservative under the generator's gravity correction at the 120 km shell. The proof assumes straight Earth-fixed tracks and validated height and distance bounds. Deceleration and persistent trains need their own treatment.

The [multi-population tests](../src/simulation/flights/discovery.test.ts) use a low-flux pulse spanning the J2000 solar-longitude wrap. The three test radiants differ by 120° in longitude. The tests compare unobscured samples of the regional results with those from every crossing across Earth, including the initial block where only the ending flux is positive.

## Query benchmark

A production Vite bundle running under Node 26.13.1 on the Apple silicon MacBook Air gave the following CPU timings in milliseconds. This measures candidate retrieval alone, excluding light integration, browser work and GPU drawing.

| Site at start                             | Speed | Median | 95th percentile | Median first query |
| ----------------------------------------- | ----: | -----: | --------------: | -----------------: |
| Chicago, radiant near 80°                 |    1× | <0.001 |          0.0012 |               2.42 |
| Chicago                                   |  600× |   0.85 |            1.83 |               1.85 |
| Chicago                                   | 3600× |   1.63 |            1.99 |               1.74 |
| Equator, 2° west, 10 m, radiant near 2.4° |    1× | <0.001 |          <0.001 |               8.21 |
| Equator, 2° west                          |  600× |   1.11 |            1.23 |               8.19 |
| Equator, 2° west                          | 3600× |   6.77 |            7.05 |               8.18 |

The run used seed 837294, starting at 08:00 UTC on 14 December 2026. Each query covered [t − 180 ms, t] with successive t values spaced by the playback multiplier times 1000/60 ms. Five runs started with fresh caches. Each used 6,000 samples at 1×, 200 at 600× or 30 at 3600×. The first query of each run was timed separately. With 1× playback, most calls reuse cached data. The slowest subsequent call, including block generation, took 1.47 ms at Chicago and 1.34 ms near the horizon.
