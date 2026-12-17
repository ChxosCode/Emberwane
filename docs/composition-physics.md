# Element inventories and transfer

The [composition module](../src/simulation/composition/index.ts) follows a selected [Thermal](thermal.md) flight or an experimental Thermal solution. The physical solver supplies the total solid mass, evaporation rate, velocity, energy dissipation and brightness. The composition model partitions that mass and rate among constituents. Editing composition leaves the accepted trajectory, structural triggers, integrated optical energy, photometric calibration and [sighting](sightings.md) unchanged.

## Starting material

[Palme & Zipfel, Table 3](https://onlinelibrary.wiley.com/doi/10.1111/maps.13720) report mean Orgueil abundances of 5,048 ppm Na, 9.58 wt% Mg and 18.47 wt% Fe. The [CI analogue](../src/simulation/composition/profiles.ts) uses these mass fractions as an independent example. Orgueil is a CI meteorite. Its measurements do not determine the composition of a simulated Geminid. The other two profiles exchange sodium with the remaining material to isolate the effect of changing its initial supply.

| Profile    |   Sodium | Magnesium |   Iron | Other material |
| ---------- | -------: | --------: | -----: | -------------: |
| `ci`       |  0.5048% |     9.58% | 18.47% |       71.4452% |
| `depleted` | 0.05048% |     9.58% | 18.47% |      71.89952% |
| `enriched` |  2.0192% |     9.58% | 18.47% |       69.9308% |

The balance includes every untracked constituent of the solid, including oxygen bound in minerals. The model has no separate inventory for atmospheric gases. Each recipe starts with equal release preferences. Record `compositionVersion`, all four initial mass fractions, all four preferences and the original physical solution settings to reproduce the experiment.

## Passive fractionation

For one solid or representative group, let B be its birth mass, bᵢ the birth mass of element i, and kᵢ its positive, dimensionless release preference. At time t the solver supplies remaining mass M and positive evaporation rate R. The proposed allocation law is

```text
Rᵢ(t) = R(t) kᵢ mᵢ(t) / Σⱼ kⱼ mⱼ(t)
dmᵢ/dt = −Rᵢ
```

Changing all preferences by the same factor cancels in this expression. A fourfold preference means that each unit of remaining sodium has four times the release propensity of a unit of material with k = 1. Once depleted, sodium can have a smaller absolute release rate than it would have had in the uniform experiment.

With fixed kᵢ, elimination of time gives a one-dimensional problem for an auxiliary variable x. Each [query](../src/simulation/composition/fractionation.ts) independently solves

```text
mᵢ = bᵢ exp(−kᵢ x)
Σᵢ mᵢ = M
releasedᵢ = bᵢ − mᵢ
```

The sum decreases strictly from B to zero for x ≥ 0 and positive initial mass. Equal preferences reduce directly to mᵢ = bᵢ M/B. For unequal preferences the implementation scales k by its largest active value, then solves for the logarithm of the mass sum using Newton's method. The initial tangent of the decreasing convex log sum supplies a lower bound for x. A step advances x by log(Σ mᵢ / M) × Σ mᵢ / Σ kᵢ mᵢ. The stopping tolerance is 10⁻¹⁴ relative to the target remaining mass. The solver raises an error if a result cannot be resolved in 64 iterations. The physical integrator stops at positive residual mass.

The cumulative release follows accepted physical mass differences. The instantaneous rate divides the interpolated physical rate R. The two sampled quantities need not be exact numerical derivatives between the solver's knots. A changing frame rate, backwards seek or skipped display frame cannot change either result.

This law describes a sensitivity experiment. The single effective species still determines the Thermal mass history. All constituents must share its onset of appreciable evaporation. The model omits mineral phases, diffusion, selective sputtering, and chemical feedback on heating or vapor pressure. Laboratory [MASI experiments](https://doi.org/10.3847/1538-4357/aa5c8f) and [CABMOD](https://acp.copernicus.org/articles/8/7015/2008/) provide context for future comparisons. They do not establish these preferences for Geminids.

## Splits and erosion

Each [physical branch](fragmentation-physics.md) owns its starting instant. A split or release ends the parent's interval just before the transfer instant. A daughter's mass fraction at birth equals the parent's terminal mass fraction. The parent terminal record comes from the exact final accepted knot, including for an immediate transfer at entry. Sampling one representable instant earlier would miss the last fraction of the parent's evaporation.

Each group mass, evaporation rate and optical power already includes its multiplicity. A fractional equivalent grain count receives its mass-weighted share, and the surviving remnant inherits the same fractions. A zero-mass erosion onset transfers nothing. Subsequent packets successively inherit the remnant composition at their own transfer times. After birth each group follows its own physical trajectory and depletion curve.

The event’s solid inventory sums live groups and residual solids of groups that have already exited or stopped. Retired transfer parents contribute no extra solid. Cumulative gas includes all previous branch evaporation. In each constituent, the initial mass equals live solid plus retained residual plus cumulative gas. At the end of the modeled interval, `budget.residualMg` includes every non-transferring terminal solid, including unfinished tracks at numerical limits. A single branch's `terminalMg` is either that branch's residual or the exact solid supply for its descendants.

## Sampling an experiment

```ts
import { createArrivals, entryRegion } from '../src/simulation/arrivals'
import { compileComposition, compositionProfiles } from '../src/simulation/composition'
import { breakupDefaults } from '../src/simulation/fragmentation'
import { numericalSolution, solveTrace } from '../src/simulation/solutions'

const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const region = entryRegion({ latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }, 150)
const [entry] = createArrivals(837294).between(t, t + 1, region)
if (entry) {
  const breakup = { ...breakupDefaults('split'), trigger: 'time' as const, threshold: 1.15 }
  const flight = numericalSolution(solveTrace(entry, 'thermal', undefined, { breakup }))
  const { ci } = compositionProfiles
  const inventory = compileComposition(flight, {
    ...ci,
    preferences: { ...ci.preferences, sodium: 4 },
  })
  const group = inventory.branches[1]!
  const state = inventory.sample(group.startMs, group.id)!
  console.log((state.solidMg.sodium * 1000) / group.multiplicity) // µg per daughter
  console.log(inventory.sample(group.startMs)?.releasedMg.sodium) // mg vaporized since entry
}
```

The 110.734 mg Chicago entry starts with 558.98 µg of sodium. At +1.15 seconds 57.617 mg of solid remains. With uniform removal, each of the eight pieces inherits 36.36 µg of sodium. At fourfold sodium preference, each inherits 5.21 µg. The aggregate sodium evaporation rate jumps from about 0.965 to 1.930 mg/s because the combined surface area doubles. The cumulative vapor mass remains continuous through the split.

`sample(utcMs)` gives event totals. Passing a component ID restricts the measurement to that group, including only gas released since its birth. The method returns null outside the owned interval or for an unknown ID. Branch `emission(utcMs)` skips cumulative calculations and exposes the rate and mechanical inputs to the spectral model. All fields ending in `Mg` use milligrams and `rateMgS` uses milligrams per second. Magnesium is keyed by `magnesium`. The [diagnostic sampler](../src/simulation/solutions/interpolation.ts) reads existing columns from the selected solution. Compact sky buffers and worker messages retain their prior layout.

Run `npm test -- src/simulation/composition/inventory.test.ts` for the analytical two-constituent case, subdivision, scaling, zero abundances, dark and two-zone solutions, replay, physical endpoints, group weighting and per-element transfer conservation.
