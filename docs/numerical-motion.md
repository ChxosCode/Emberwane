# Numerical motion for the whole sky

Each entry gets one trajectory for the selected sky model. [`solveMotion(entry, model, profile, realization)`](../src/simulation/solutions/motion.ts) calculates the Classical or Thermal solution for a [material assignment](materials.md). Both use the [GMN comparison convention](photometry.md) with 0.7% luminous efficiency and 1,210 W at absolute magnitude zero. CAMO photometry, a separate core and experiments stay in [individual inspection](inspection.md).

Omit the profile and realization to reproduce the 3D reference. For paired studies, keep the incoming entry and realization fixed when changing the profile. Pass the same values to both sampling paths.

```ts
const profile = 'mixture'
const realization = 0
const sky = motionSolution(solveMotion(entry, 'thermal', profile, realization))
const inspector = numericalSolution(
  solveTrace(entry, 'thermal', undefined, { profile, realization }),
)
```

Each [sky cache](../src/simulation/flights/numericalSky.ts) belongs to one material profile and realization. The profile and realization follow the optional byte budget in `createNumericalSky(site, seed, model, undefined, profile, realization)`. Recreate the cache and clear the set of already delivered IDs when these parameters change. The [discovery query](numerical-region.md) uses the same density as integration. The inspector resolves the same material, including during camera-response comparisons and two-zone experiments. Edits override selected properties on a local copy and preserve the original family and crossing.

## Representation

The returned `MotionTrace` contains the original entry, model, photometry, termination, terminal mass and light summary. Each accepted RK4 sample contributes four Float64 numbers to one transferable buffer.

| Column | Quantity                               | Units |
| ------ | -------------------------------------- | ----- |
| 0      | Elapsed time since the 120 km crossing | s     |
| 1      | Distance along the Earth-fixed path    | m     |
| 2      | Speed relative to co-rotating air      | m/s   |
| 3      | Optical power                          | W     |

The footprint per knot is 32 bytes. The [inspector trace](solutions.md) uses 64 bytes for Classical and 72 for the default Thermal model. Numerical time steps remain unchanged and no samples are decimated. When sending the last owned copy of a trace, `traceTransfers(trace)` transfers the underlying buffer and detaches the sender's copy. A cache that will sample that trajectory again must retain its own buffer.

[`motionSolution(trace)`](../src/simulation/solutions/index.ts) reconstructs the sky sampler. Its `sampleMotion(utcMs)` uses the same interpolation function as the inspector, including exact physical endpoints, the refined optical peak and the original trajectory direction. It returns position in Earth-fixed kilometers, velocity in km/s and intrinsic intensity in zero-magnitude units. It returns null outside the trajectory. Earlier light can still contribute to [exposure and wake](flight-rendering.md). A time or step limit marks incomplete coverage and must be handled before publishing a sky interval.

## Physics and verification

The [classical](../src/simulation/physics/solver.ts) and [thermal](../src/simulation/physics/thermalSolver.ts) solvers expose a lightweight recording path that skips per-step diagnostic snapshots. Both solvers reuse each accepted state's instantaneous rates as the first stage of the next Runge–Kutta step. Retrying a smaller step or bisecting a terminal interval still starts at that accepted state. The optional threshold ablation model takes the right limit after a boiling jump. As with the full solvers, the density function must be deterministic and side-effect free.

Run `npm test -- src/simulation/solutions/motion.test.ts` for comparisons of every stored value, threshold crossings, peak and cutoff sampling, atmospheric exit and worker transfer against inspector solutions. Fixtures include the Chicago example, the generation mass limits and a grazing arrival with no empirical pulse.

Run `npm run bench:solutions` for the first 38 local Chicago arrivals in the two minutes starting at 08:00 UTC on December 14, 2026, seed 837294. The benchmark warms up on all entries before measurement. This example run used Node 26.13.1 on the development MacBook Air.

| Background model | Median preparation | 95th percentile | Median knot buffer |
| ---------------- | -----------------: | --------------: | -----------------: |
| Classical        |            1.98 ms |         2.22 ms |          65.00 KiB |
| Thermal          |            2.77 ms |         3.09 ms |          63.84 KiB |

Preparation here includes a single solve and sampler creation. It excludes discovery, cache operation, worker transfer, observation, drawing and GPU time. This local sample favors steep entries. Low radiants and long grazers can require substantially more work per particle.
