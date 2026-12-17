# Classical single-body atmospheric entry

Milestone 3A gives one [physical arrival](arrivals.md) a numerical history of motion and mass loss. It runs offline in TypeScript. You can also select Classical for [whole-sky observation](numerical-sky.md) and [sighting statistics](sightings.md).

## Use the solver

Run `npm run bench:entry` for the Chicago example, or call the [physics API](../src/simulation/physics/index.ts) from the project.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { referenceBody, solveEntry } from './src/simulation/physics'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const [arrival] = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))
if (arrival) {
  let peakLossW = 0
  const result = solveEntry(arrival, {
    body: { ...referenceBody, bulkDensityKgM3: 2000 },
    onSample(state) {
      peakLossW = Math.max(peakLossW, state.dissipationW)
    },
  })
  console.log(result.entryId, result.termination, result.final.altitudeM, peakLossW)
}
```

The result includes the original ID and UTC epoch, body parameters, initial and terminal states, accepted step count, reason for stopping and total kinetic energy lost in joules. The solver keeps constant working memory. Optional `onSample` receives frozen snapshots at entry and after each accepted step in order, including the endpoint exactly once. Retaining all of them is up to the caller. The callback never sees rejected trials or intermediate stages. For repeatable results supply a deterministic, side-effect-free density function.

### Units and frames

[Entry geometry](../src/simulation/physics/path.ts) accepts an inbound 2B crossing of the 120 km shell, defined by adding 120 km to both WGS 84 semiaxes. A geodetic height of exactly 120,000 m at arbitrary latitude can differ slightly from that shell. The solver samples the [atmospheric density](atmosphere.md) at the instantaneous geodetic height. The Chicago crossing above has a height of 119,999.835 m.

| Quantity                    | Convention                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Input position and velocity | `positionEcefKm` in km and `velocityEcefKmS` in km/s, both Earth-fixed                                             |
| Input mass and time         | `massMg` in mg and `utcMs` in integer UTC milliseconds                                                             |
| Solver coordinates          | `positionEcefM` in m and `velocityEcefMS` in m/s, with the same axes                                               |
| Independent variable        | `elapsedS` in seconds since entry. Form UTC milliseconds with `entryUtcMs + 1000 * elapsedS` only at the interface |
| Size and density            | Mass in kg, diameter in m, projected area in m², bulk and air densities in kg/m³                                   |
| Mechanical rates            | Drag in N, deceleration in m/s², mass loss in kg/s, kinetic energy loss in W                                       |

The magnitude of the original Earth-fixed velocity gives speed relative to windless, co-rotating air. The arrival already accounts for Earth's rotation and the increase in speed on approach. We hold that velocity's direction fixed, integrate distance along the ray and reconstruct position and velocity in three dimensions. The ellipsoidal surface curves under the path. The model omits winds, lift, gravitational bending and rotating-frame accelerations during flight. Those omissions matter especially for long grazers.

## Governing equations

The [body model](../src/simulation/physics/body.ts) uses [Borovička, Spurný and Shrbený (2020), equations 6–7](https://arxiv.org/pdf/2006.07080#page=7). Let m be remaining mass, v air-relative speed, ρ local atmospheric density, δ bulk density and A the dimensionless projected shape factor. Γ is the meteor drag coefficient, σ the ablation coefficient and S the projected area. F is a positive drag magnitude.

```text
Equivalent diameter D = (6m / (πδ))^(1/3)
Projected area      S = A (m / δ)^(2/3)
Drag                F = Γ S ρ v²

dx/dt = v
dv/dt = −F / m
dm/dt = −σ F v

Kinetic energy           E = mv² / 2
Mechanical dissipation  −dE/dt = Fv + (v² / 2) σ Fv
```

`classicalRates` returns positive loss magnitudes. Γ multiplies the full ρv² term. In the convention that uses half of ρv², the corresponding drag coefficient is 2Γ. The shape factor for a sphere is (9π/16)^(1/3), about 1.209. Other shapes change projected area while preserving volume-equivalent diameter. The body shrinks at constant shape and bulk density.

The reference case uses δ = 2,000 kg/m³, Γ = 1 and a sphere, comparable with the [Subasinghe and Campbell-Brown standard test event](https://arxiv.org/pdf/1801.06123#page=6). We choose σ = 0.01 s²/km² as a controlled test value. Use `ablationFromS2Km2` to convert to 10⁻⁸ s²/m². All four parameters are configurable. These defaults are illustrative and have no fitted Geminid population distribution. The initial mass law still belongs to 2B.

Heat transfer and effective removal energy are combined in σ. The classical model permits immediate mass loss. Mechanical dissipation includes energy carried out of the modeled body with the lost mass. The [3B thermal solver](thermal.md) separately computes body temperature, evaporation and optical milestones. No fragmentation, surviving dark flight or impact prediction is included.

## Integration and termination

The [RK4 step](../src/simulation/physics/integrator.ts) advances distance, speed and mass together. All four stages recompute height, atmospheric density, area and forces. The [solver](../src/simulation/physics/solver.ts) uses a nominal 1 ms interval, capped by remaining time and by 1 km divided by the current speed. If any stage or the combined trial would lose more than 5% of its starting speed or mass, halve the trial interval and retry. This prevents evaluating drag on an exhausted body. It provides no local error estimate. The next step starts again at the nominal interval. Elapsed time uses compensated summation.

The first of the following conditions ends integration. The first four describe physical model boundaries. The last two identify incomplete integrations and must be checked when comparing solutions.

| Termination   | Default condition                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| `ground`      | First contact with the WGS 84 ellipsoid                                                                             |
| `exit`        | Outbound crossing of the upper shell on a grazing pass                                                              |
| `mass-limit`  | Remaining mass reaches 10⁻¹² kg, a small positive numerical floor                                                   |
| `speed-limit` | Speed reaches 2,500 m/s, the modeling cutoff used in the [reference paper](https://arxiv.org/pdf/2006.07080#page=7) |
| `time-limit`  | 1,000 elapsed seconds                                                                                               |
| `step-limit`  | 1,100,000 accepted steps                                                                                            |

The ray intersections are computed once. Terminal trials are refined by 48 bisections with new RK4 evaluations from the last accepted state. Distance increases and speed and mass never increase, so the search finds the first threshold, including when the trial crosses several. A stage beyond the ray endpoint uses the endpoint's atmosphere. An exact boundary within floating-point roundoff is snapped to the threshold. Physical events take precedence over time and then step limits. A particle already at a cutoff yields one snapshot and zero steps. Remaining mass at a cutoff is preserved.

For the default time bound, stretch the polar coordinate by a/b for the WGS 84 equatorial and polar radii a and b in km. This enlarges distances and makes the surface spherical. The outer shell fits inside radius R = a + 120a/b. The longest uninterrupted atmospheric path is bounded by 2√(R² − a²), about 2,490.3 km. At speeds above 2.5 km/s this takes less than 1,000 seconds. Changes to the cutoff or trajectory model may require different limits. The guard tests include a 5.045° entry which takes about 124 s to leave the shell.

## Verification

Run `npm test -- src/simulation/physics src/simulation/atmosphere`. The [body](../src/simulation/physics/body.test.ts) and [solver](../src/simulation/physics/solver.test.ts) tests include these independent checks.

- Vacuum preserves mass, direction and speed to the geometric boundary.
- With constant density, no ablation and B = ΓSρ/m, the analytic solution is v = v₀/(1 + Bv₀t) and x = ln(1 + Bv₀t)/B.
- For constant σ, dividing the mass equation by the speed equation gives ln(m/m₀) = σ(v² − v₀²)/2, independent of the density profile. A separate trapezoidal integral of dissipation checks the kinetic energy difference.
- On the smooth exponential case, the speed difference at 1 s shrinks about sixteenfold when halving 8, 4 and 2 ms trial intervals. The piecewise interpolated standard profile has changes of slope at its knots, so this fourth-order check uses the smooth profile.
- `python3 docs/reference-entry.py` regenerates seven checkpoints with Python 3.8+ and the standard library. The [independent calculation](reference-entry.py) uses the mass–speed invariant, a series for the air column and Simpson quadrature in a transformed speed variable. It shares no integration code with the RK4 solver. For a 1 mg vertical particle starting at 35,600 m/s with a 6 km scale height and 5.6 × 10⁻⁷ kg/m³ at 100 km, the 2,500 m/s cutoff is at 67,605.525 m after 2.035733 s.

### Controlled Geminid comparison

`npm run bench:entry` uses seed 837294 and the same 110.734 mg particle that peaks in the empirical model at 08:01:27.462 UTC on December 14, 2026. The crossing time is 08:01:26.533 UTC, the air-relative speed is 35.219 km/s, and the angle below the tangent is 79.46°. Only the bulk density changes.

| Bulk density (kg/m³) | Initial diameter (mm) | Time to speed cutoff (s) | Cutoff altitude (km) | Remaining mass (mg) |
| -------------------: | --------------------: | -----------------------: | -------------------: | ------------------: |
|                1,400 |                 5.326 |                   2.4904 |               58.388 |              0.2314 |
|                2,000 |                 4.729 |                   2.5561 |               56.585 |              0.2314 |
|                2,800 |                 4.227 |                   2.6192 |               54.852 |              0.2314 |

The denser particle has a smaller projected area and penetrates farther. The identical residual masses follow from the invariant at fixed initial mass, initial speed, final speed and σ. The quoted precision helps reproduce the calculation. It does not describe the uncertainty of a real meteor.

The [benchmark](../src/simulation/physics/entry.bench.ts) also times three passes over 38 local arrivals after warmup, excluding event generation, diagnostic callbacks, GPU and UI. The optional `npm run bench:entry -- --global` compares 1 ms and 0.5 ms steps for every crossing in the first simulated second beginning at 08:00 UTC. In the reference run, 740 particles reached the speed limit and three exited. All 743 agreed on the stopping condition and the largest absolute difference in terminal altitude was below 0.0001 m. This checks step sensitivity for these inputs. It does not validate the material assumptions against actual meteors.
