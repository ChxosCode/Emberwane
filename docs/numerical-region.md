# Discovering meteors for numerical observation

[The numerical region query](../src/simulation/flights/numericalRegion.ts) returns a **superset of physical entries** for the standard Classical and Thermal sky models. It works from [seeded crossings](arrivals.md), including those that miss the empirical onset shell. It uses no camera, display gain, brightness cutoff, terrain or simulated perception. Solving an entry and testing visibility are subsequent operations.

```ts
const discover = createNumericalRegion(site, seed, 'mixture', 0, 'mixed', shower)
const candidatesForFrame = discover(utcMs - 180, utcMs, true)
const candidatesForMinute = discover(minuteStart, minuteStart + 60_000)
```

The factory fixes a shower definition, [material profile](materials.md), realization and [structural policy](fragmentation.md) for all cached bounds. The shower defaults to Geminids, and the realization defaults to 0. Omit either profile or structure, or pass `'population'`, to use that population's setting with the shower default as fallback. Explicit settings override these choices. For Geminids, these defaults are `'reference'` and `'intact'`. Classical flights always use intact structures. Both discovery and [the solver](numerical-motion.md) use the same resolved inputs. Changing them requires a new query.

Each population has its own [block bounds](../src/simulation/flights/discovery.ts). The calculation uses both activity endpoints, the mean radiant, angular spread and speed limits of that stream. Results from disjoint population IDs merge in stable crossing order. Numerical discovery is independent of empirical calibration and remains available on numerical-only showers.

The returned query takes a closed interval of UTC milliseconds with fractional endpoints. Results follow crossing time and entry ID. The caller includes the full exposure history for the shutter and wake. The query's optional third argument restricts the search to times potentially visible from the site. Leave it off for reports. A meteor can be detected on one shoulder while its intrinsic maximum is behind Earth. After integration, assign each flight to the half-open minute containing the intrinsic peak and score the whole trajectory once.

## Geometry

1. Stretch the polar coordinate by the WGS 84 semiaxis ratio `S = a/b`. Earth becomes a sphere of radius `R = a`. Distances increase by a factor between 1 and S. The outer shell fits inside radius `H = R + S × 120 km`. An unobstructed sight line can be at most the sum of the two distances to tangency, `sqrt(|O|² − R²) + sqrt(H² − R²)`, for the stretched observer O. Below sea level, use the observer's corresponding surface point for Earth occlusion and also allow the horizontal plane through the actual site.
2. Let u be the stretched unit vector back along the trajectory from a possible visible point P. Bound `P·u` over a ten-second arrival block using the observer's projection onto the mean radiant, the sight range, stream dispersion, rotation during the block, air velocity and stretch. Write `T = sqrt(H² − R²)`. If even the upper bound is less than −T the ray would have crossed Earth before reaching P. If the lower bound B exceeds T the ray must hit Earth. Its entire atmospheric path then measures at most `B − sqrt(B² − T²)`, by projecting both boundary intersections along the ray. Otherwise allow the entire grazing chord of length 2T. Move the regional search center upstream by half the bound and increase the radius by that distance and an allowance for the variation in u.
3. For each generated entry use the [actual ray](../src/simulation/physics/path.ts) up to ground or atmospheric exit. For a displacement d from O and `h = sqrt(|O|² − R²)`, a visible point must satisfy `d·O + h × max(h, |d|) ≥ 0`, allowing for roundoff and below-sea sites. The first branch admits near-side points reached before Earth. The second admits directions outside the tangent cone. The left side is convex along a straight line, so two rejected ends exclude the entire ray. When just one end is rejected, bracket the shadow crossing by bisection and keep the uncertainty interval. Two admitted ends always retain the full ray.
4. The sky query looks back through the solver's 1,000-second limit. Each block can expire earlier based on path length and the 2.5 km/s cutoff. The cache holds at most 116 block records per population. It retains the tighter deadline after dropping old entry arrays and regenerates the same crossings on rewind.

## Bounding flight time before integration

A trajectory length divided by 2.5 km/s gives a loose bound. Most of a steep entry occurs at much higher speed. We can safely bound the speed distribution along the path using the [common drag equation](entry.md), monotonic mass loss and the safeguards on accepted RK4 steps.

Geometric rejection above is independent of material. For each remaining arrival, resolve its original material from its ID, profile and realization before testing cumulative drag. For a fixed shape and drag coefficient, a 3,000 kg/m³ body has just 76.3% of the drag factor of the 2,000 kg/m³ reference body. Using the reference factor to bound every trajectory could reject a dense particle too early.

Use distance in meters in the drag equation. Let `K = Γ A / δ^(2/3)`, m be mass, ρ air density, v speed and `s = 0.95`. For a step starting at mass m and speed v, every stage has speed in `[sv,v]` and mass in `[sm,m]`. Dividing the speed decrement by the distance increment gives a weighted average of `K ρ v_stage / m_stage^(1/3)` since the RK4 weights are positive. The log speed decrement lies between the speed decrement divided by v and that decrement divided by sv. Thus the log decrement per meter is bounded by

```text
K / m^(1/3) × s × ρ_min    ≤    Δln(v_start/v_end) / Δx    ≤    K / m^(1/3) × ρ_max / s^(4/3)
```

Divide the ray into equal cells. For stretched height z above the sphere, geodetic height lies in `[z/S, z]` because normal distance to the ellipsoid is stretched by a factor between 1 and S. Take the cell's height extrema, including the point of closest approach. Expand these bounds by a full nominal step at entry speed for any stage of a step touching the cell. The [standard density table](atmosphere.md) is monotone, so the height interval bounds the air density.

Call the cumulative columns of the lower and upper factors `D(x)` and `U(x)`, excluding `K / m^(1/3)`. Let `L = ln(v_entry / v_cutoff)`. There are two useful consequences.

- The body cannot still be above the cutoff at a distance where `K D(x) / m_entry^(1/3) > L`. Even the initial mass produces too much drag. Allow one final step before the physical endpoint.
- Suppose the last nonterminal state is at distance Y. At an earlier step boundary x, the log speed decrement already spent is at most `K U(x) / m(x)^(1/3)`. The remaining decrement is at least `K [D(Y) − D(x)] / m(x)^(1/3)`. Both follow from decreasing mass. For any fraction f between 0 and 1, if `D(x) + (1/f − 1) U(x) < D(Y)`, the earlier decrement must be less than fL. The speed there must still exceed `v_entry × exp(−fL)`.

For an intact body, the smaller of the resolved Classical and Thermal values of K weakens the first lower bound safely. In the second test K cancels when it is constant. A **fragment lineage** follows the same ray with inherited speed. Its individual mass never increases, even across a transfer. Its K may change on compaction to grain density. Use the smallest K of the possible bodies and grains for the lower bound. Scale the earlier upper column U by the ratio K_max/K_min before the second test. This retains the inequalities even if a grain's drag coefficient per unit area and density differ from the parent's. The current grains inherit the original projected shape and drag coefficient. The proof applies separately to each lineage, so the same deadlines cover the last surviving descendant. Lateral velocities, mass growth or changes in shape outside this envelope require new bounds.

The [3F integration test](../src/simulation/fragmentation/integration.test.ts) compares combined fragmentation discovery against a sparse full-Earth sample and checks birth, peak and final samples of visible descendants. An additional peak-season scan on December 14, 2026 used all 743 arrivals at 08:00:00 UTC, seed 837294, mixture draw 0. For 34 sites the mixed-structure run recovered all 1,769 tested clear samples and 262 applicable event peaks. The combined run recovered all 9,144 tested clear samples and 262 applicable event peaks. These are sampled checks, including events with hidden maxima.

The implementation tests 24 uniformly spaced log-speed bands and 192 distance cells. For each possible endpoint cell use its **left** edge for Y and the **right** edges of earlier cells for x. Start with the whole path at the speed cutoff. For each band subtract the time saved by the prefix guaranteed to exceed that band's speed. The prefixes are nested and their ends advance monotonically. A factor of 1/s allows for the within-step speed change. Maximize over possible endpoint cells and add one terminal step. Applying the same argument up to the shadow boundary gives the exposure deadline. Earliest rise uses entry speed. A full step of time padding covers in-step position interpolation.

These constants control search cost and excess candidates. They do not change the solver samples. Revisit the proof for other streams, winds, bending, a nonmonotone atmosphere, changes to RK4 safeguards, or bodies gaining mass. The inspector's experimental parameter ranges are outside this query's contract.

## Verification

Run `npm test -- src/simulation/flights/discovery.test.ts` for the synthetic pulse. The test integrates a global sample of three streams with nominal geocentric speeds of 19, 43 and 69 km/s in both numerical models. It checks the entry, peak and last sample of each visible trajectory at five sites, including a polar and a below-sea-level site. It also compares the endpoint from the compact all-sky solver against the full diagnostic solve with the same population defaults.

Run `npm test -- src/simulation/flights/numericalRegion.test.ts`. The global check starts December 4, 2026 at 00:00 UTC near the beginning of the adopted flux curve. The sparse activity makes it practical to integrate every arrival across Earth in both models and all three profiles over 1,000 seconds and the entire preceding 1,000-second history. The tests compare selected sample times, physical endpoints, wakes and intrinsic peak queries at six sites. Independent peak-season checks cover an initially obstructed entry, a grazing exit with no empirical pulse, an obscured optical maximum, cache eviction and fractional interval boundaries. Additional realizations selected from an unpruned global second test within 10 kg/m³ of each endpoint of both variable profiles. These checks sample the search domain. The bounds above establish the reason to retain untested cases.

With the 3D reference, seed 837294 at Chicago on December 14, 2026 at 08:00 UTC, the exposure query over the preceding 180 ms returns 100 entries before integration. The wider query at those same times gives 121. These counts represent potential computational work, including expired or hidden trajectories. Neither represents visual detections.
