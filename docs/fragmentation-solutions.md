# Sampling a fragmented flight

An incoming [atmospheric entry](arrivals.md) has one ID and one UTC origin throughout a breakup. A branch is a single continuous trajectory between birth and the next release, exit or model cutoff. Branches may stand for many equal particles. A branch ID identifies a trajectory segment. All members of the group have identical motion and temperature.

## Reproduce the Chicago split

Use this TypeScript example in the project. It applies a prescribed split at +1.15 s, distinct from the pressure trigger in the Single breakup preset. The material and incoming particle are the original 3D reference.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { breakupDefaults } from './src/simulation/fragmentation'
import {
  componentSolution,
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
} from './src/simulation/solutions'

const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const [entry] = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))
if (entry) {
  const breakup = {
    ...breakupDefaults('split'),
    trigger: 'time' as const,
    threshold: 1.15,
    count: 8,
    fraction: 1,
  }
  const sky = motionSolution(solveMotion(entry, 'thermal', 'reference', 0, breakup))
  const inspected = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
  const group = inspected.system!.branches.find((b) => b.kind === 'fragment')!
  const selected = componentSolution(inspected, group.id)!
  console.log(sky.light.peak, inspected.system!.budget)
  console.log(inspected.sample(group.startMs), selected.sample(group.startMs))
}
```

The experiment produces a combined peak of about 2,915 W at +1.151 s, a width at half maximum of 82.79 ms and a central 90% energy interval of 296.22 ms. The intact body peaks at 1,480 W and has a 348.53 ms width. Both emit about 480.73 J under fixed 0.7% efficiency. The remaining kinetic energy at the mass cutoffs accounts for a small difference. Eight equal spheres at the same density have twice the original projected area in total, so the power doubles at separation. These are idealized model outputs for independent, unshielded bodies.

Omit the breakup argument to retain the original [3E motion](numerical-motion.md). A configured trigger can remain unreached. In that case the system has only the parent and no transfer. Classical, CAMO photometry and two-zone heating are outside this branch model. Experimental flights inherit the original [material](materials.md) before applying per-flight overrides.

## Branch ownership and time

The [packing and sampling code](../src/simulation/fragmentation/system.ts) keeps each accepted state on the root's elapsed-second and distance scales. The birth time belongs to the new branch. A branch ending in `split` or `release` owns the half-open interval up to that instant. A physical cutoff includes its final state. An immediate breakup can leave a parent with no owned observations. The event ends at the latest physical endpoint. An interrupted child flags the entire result.

`previousUtc(t)` gives the largest representable timestamp below `t`. This lets the graph show both sides of a jump. When the parent's brightest instant is the limit just before transfer, its optical summary has `peak.leftLimit` and the peak action seeks to the preceding representable timestamp. The [exposure integrator](fragmentation-observer.md) can continue to sample earlier light while the branch has no current head.

## Reading the diagnostics

- `sampleMotion(utcMs)` returns combined intrinsic intensity and the leading luminous component's position and velocity. In a dark trial the leading solid supplies geometry. `system.branches` exposes independent positions and intensities for per-source occlusion and attenuation.
- `sample(utcMs)` adds the simultaneous component list and whole-event measurements. Optical power, mechanical dissipation and the vaporization rate sum the contributions of all active groups. Solid mass includes material retained by previously ended branches at their physical cutoffs. Transferred solids are accounted for only in their descendants. Vaporized mass is initial mass minus remaining solids.
- Height, speed, lag, deceleration and air density refer to the instantaneous leader. Separation is the distance from the leader to the rearmost active body. A change in leader can cause an apparent jump. Whole-event temperature and diameter are unavailable while multiple bodies are active.
- `componentSolution(event, id)` selects a branch for diagnostics. Power, mass and rates include its multiplicity. Temperature and diameter refer to one representative. Vaporized mass starts at zero at that branch's birth. Separation is the distance behind the leader. Sampling outside the branch's own interval returns null.

## Combined light curve and storage

The [light analysis](../src/simulation/photometry/lightCurve.ts) handles upward and downward discontinuities, including the altitude of each side. The merge sweeps the sorted union of all accepted sample times and refined component peaks. At every time it sums **simultaneous watts**. Between knots the sampled component powers are linear, so a second quadratic fit could introduce false maxima. Earliest ties win. The width at half maximum uses the connected interval containing the strongest peak. The threshold intervals retain separate bright passages.

The 5% and 95% energy times use the cumulative RK4 optical energy. Between two samples of a branch, its linear power ramp is normalized to the known energy deposited during that step. Finished branches retain their emitted energy. The final total matches the physical energy budget. This distinguishes a short flare on top of a broad pulse from a short event.

All knots share one transferable buffer. The layout records element offsets and lengths for each branch and holds its light summary and multiplicity. Each diagnostic knot uses ten Float64 fields (80 bytes), with per-body optical joules as the last field. Each compact knot uses four Float64 fields (32 bytes) for time, distance, speed and optical power. Both use the same [interpolation code](../src/simulation/solutions/interpolation.ts). `traceBytes` measures the complete knot buffer without object, metadata or scratch memory. `traceTransfers` hands off that buffer once. Retain a separate copy if the sender must continue to sample it.

Run `npm test -- src/simulation/fragmentation/system.test.ts src/simulation/photometry src/simulation/solutions` for replay, interpolation, light-curve, endpoint, dark-flight and worker-transfer checks.
