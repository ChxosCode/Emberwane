# Comparing one atmospheric entry

A [flight solution](../src/simulation/solutions/types.ts) answers two kinds of questions about the same incoming particle. Select a time to compare simultaneous states, or select a solution's peak to compare the instants of maximum light. All times passed to the sampler are absolute UTC milliseconds, including fractional milliseconds. Elapsed times in `solution.light` are seconds from the shared crossing at 120 km.

## Example

The Chicago reference entry crosses at 08:01:26.533 UTC on December 14, 2026. This code can run offline and has no camera or Vue dependencies.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { empiricalSolution, numericalSolution, solveTrace } from './src/simulation/solutions'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const [entry] = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))
if (entry) {
  const empirical = empiricalSolution(entry)
  const classical = numericalSolution(solveTrace(entry, 'classical'))
  const thermal = numericalSolution(solveTrace(entry, 'thermal'))
  for (const flight of [empirical, classical, thermal]) {
    console.log(flight?.model, flight?.sample(thermal.peakMs)?.opticalW)
  }
}
```

The [empirical](flight-model.md) head has finished by the [thermal](thermal.md) peak at +1.1783 s. At that instant the [classical](entry.md) and thermal models emit approximately 609 and 1,480 W, with 86.09 and 48.02 mg remaining respectively. The predicted heads are less than 0.001° apart at the Chicago site. Distance lag and light curves reveal differences that two simultaneous streaks would obscure.

## Clocks, units and gaps

- `sample(utcMs)` supplies the Earth-fixed position in kilometers, instantaneous air-relative velocity in km/s, intrinsic light at the 100 km reference distance, geometry and model-specific diagnostics. Ambient air density belongs to the sample. The solution's density field records the assumed bulk density of the particle. Both use kg/m³.
- `sampleMotion(utcMs)` evaluates just position, velocity and normalized intensity for the [exposure integrator](flight-rendering.md). It skips coordinate conversion to geodetic height, air-density lookup and the other inspector diagnostics.
- Both queries return null outside the closed physical interval from `entry.utcMs` through `endMs`. Exposure can sample earlier light during the fading wake. The head disappears after its endpoint. A missing measurement, such as remaining mass in the empirical solution, is null. Zero watts means the solution exists but emits no light.
- `onsetMs` bounds the time range that can contribute to an exposure. For empirical flights it is the start of the calibrated pulse. For numerical flights it is the 120 km entry itself, since drag can produce light even before substantial material loss. Use `light.intervals` for the +6.5 absolute magnitude crossings. An experiment with zero efficiency has no optical peak, returns zero intensity and preserves the physical solution. Its `peakMs` falls back to entry. Check `light.peak` before offering a jump to peak.
- Lag in meters equals elapsed seconds times the initial air-relative speed in m/s minus actual integrated travel distance. The reference line extrapolates indefinitely. It remains well-defined after the empirical pulse has ended.
- `maxDecelerationMs`, `maxMassLossMs`, `maxDissipationMs` and `maxTemperatureMs` identify the first largest accepted samples in UTC milliseconds for models supplying those quantities. A physical maximum can occur at the terminal sample. These jumps are independent of the refined optical maximum.
- A crossing can miss the empirical onset shell entirely. In that case `empiricalSolution` returns null. A numerical solution can still follow the body to its [physical termination](entry.md#integration-and-termination). Time or step limits identify partial solutions.

## Validating calculations

The [worker handoff](../src/observer/flightCalculation.ts) checks the original event, shower calibration, physical options and independently resolved trial inputs. [Trajectory checks](../src/simulation/solutions/validation.ts) inspect each packed span before constructing samplers. Compact sky tracks have four columns. Diagnostic tracks have eight for Classical, nine for uniform Thermal and ten for either two-zone or fragmented Thermal. The last column means core temperature for two-zone and accumulated optical energy for a fragment.

Time increases within a branch. A parent and daughter may share the transfer time, and an immediate transfer may leave one parent sample. A valid dark trajectory may lack an optical peak. Step and time limits describe incomplete solutions. Neither enters the diagnostic cache or becomes the last successful trial.

## Solving and sampling

The empirical adapter evaluates the exact analytical head position and pulse. For its optical summary it integrates 256 midpoint intervals on each side of the known peak. The peak action uses the original analytical instant. Numerical trajectories use the [solver's accepted steps](../src/simulation/solutions/trace.ts), including the exact physical endpoint. The classical solution applies a constant 0.7% efficiency to mechanical loss. The thermal solution carries its solver-computed [photometric convention and optical summary](photometry.md). The optional fourth argument to `solveTrace` selects CAMO or a two-zone temperature model, for example `solveTrace(entry, 'thermal', undefined, { camo: true, surfaceMassFraction: 0.25 })`.

Each trace stores a single interleaved Float64 buffer of elapsed time, distance, speed, remaining mass, deceleration, mass loss rate, mechanical dissipation and optical power. Thermal trajectories add temperature, with a separate core column only for a two-zone solve. This uses 64, 72 or 80 bytes per knot. The worker transfers the exact-size buffer using `traceTransfers`. After transfer, only the receiver should use it. Treat these arrays as read-only.

The [numerical sampler](../src/simulation/solutions/index.ts) performs binary search on the irregular time grid. A cubic Hermite interpolant uses adjacent distances and speeds and stays inside the distance bracket. Interpolation of speed, mass and other diagnostics is linear, preserving monotonic endpoint order and positivity. Position and velocity vectors follow the original Earth-fixed ray. Atmospheric density comes from the interpolated position. Optical interpolation uses linear power between samples, including the refined peak used for threshold crossings. Evaluating the peak's UTC explicitly recovers the refined power. This avoids shifting motion as a side effect of changing optical conventions.

For 3E profiles, use `solveTrace(entry, 'thermal', undefined, { profile: 'mixture', realization: 0 })` and the same profile and draw for Classical. The [material sampler](materials.md) uses the original ID, even when experiment settings replace mass or speed. The [observation sampler](numerical-motion.md) shares the material assignment.

## Experiments

Pass a complete `Experiment` as the third argument to `solveTrace(entry, 'experiment', settings)`. This calculates a hypothetical thermal solution with its own material and constant efficiency. It preserves the original event ID, UTC, location and Earth-fixed direction. The trial's local entry copy replaces mass, air-relative speed and Earth-fixed velocity. Geocentric, inertial and stream metadata still describe the source event. Changing trial speed has no implication for the shower's upstream orbit. Reproduce an experiment using both the parent entry and its full parameter set.

The [shared trial limits](../src/simulation/solutions/experiment.ts) are 0.01 mg–1 kg, 11–75 km/s, 100–8,000 kg/m³, 2–30 MJ/kg and 0–5% efficiency. The last value is entered as a percentage. A value of 0.7 corresponds to 0.007 as a fraction. These controls explore model sensitivity outside the observational calibration. They leave the [all-sky sighting statistics](sightings.md) and other arrivals unchanged. [Small-particle checks](../src/simulation/solutions/perseidExperiment.test.ts) cover the lower limits with dark, bright, intact and fragmented flights.

The physics API retains partial traces for diagnostics. The inspector treats a time or step limit as a failed calculation before caching a solution, installing it for playback or recording successful trial settings.

## Verification

Run `npm test -- src/simulation/solutions` for the [adapter and interpolation checks](../src/simulation/solutions/index.test.ts). The Chicago fixture compares five fractional instants against fresh integrations stopping at those exact times. Tolerances for this test case are 1 mm in height and distance, 0.1 m/s in speed, 0.02% in remaining mass and 0.2 W in optical power. These compare numerical methods for one event. Observational uncertainties are larger.

Run `npm run bench:solutions` for a warmed [CPU benchmark](../src/simulation/solutions/solutions.bench.ts) over the first 38 local arrivals in two minutes at Chicago. It times preparation, storage, 1,500 full samples per model and 180 exposure samples for the thermal model. The benchmark excludes worker startup, transfer, graph drawing, browser work and GPU time. Long grazing passes and extreme experimental settings can require many more knots and more time.
