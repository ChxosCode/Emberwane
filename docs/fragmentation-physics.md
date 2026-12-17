# Fragmentation, grain release and erosion

The [3F calculation](../src/simulation/fragmentation/physics.ts) follows one incoming 120 km crossing on the [original Earth-fixed ray](../src/simulation/physics/path.ts). It integrates a uniform-temperature, evaporating body with the [3E material](materials.md), [standard atmosphere](atmosphere.md) and constant photometric efficiency. The default efficiency is 0.007 with 1,210 W for zero magnitude. Fragmentation rules are controlled experiments. They do not estimate the strength or breakup probability of an actual Geminid.

## Reproducing a split

```ts
import { createArrivals, entryRegion } from '../src/simulation/arrivals'
import { resolveMaterial } from '../src/simulation/materials'
import { breakupDefaults, fragmentFlight } from '../src/simulation/fragmentation'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const t = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const [entry] = createArrivals(837294).between(t, t + 1, entryRegion(site, 150))
if (entry) {
  const { thermal, grainDensityKgM3 } = resolveMaterial(entry, 'reference')
  const settings = { ...breakupDefaults('split'), threshold: 10, fraction: 1, count: 8 }
  const result = fragmentFlight(entry, thermal, settings, { grainDensityKgM3 })
  console.log(result.events, result.budget)
}
```

For this 110.734 mg Geminid, the first 10 kPa crossing occurs at +1.011375 s and 85.026 km. The remaining 96.589 mg at 1,743.5 K divides into eight identical pieces. Their combined area rises by a factor of two. With equal shape, density and temperature, all area-dependent powers scale by the same factor at that instant, including the mechanical power used for light. The eight fragments share one representative trajectory. At +1.15 s instead, the remaining mass would be 57.617 mg, so the same count makes different pieces.

## State transfer

Each [segment](../src/simulation/fragmentation/segment.ts) uses the original [thermal RK4 step](thermal.md), including retries for fast evaporation. The solver starts its distance, temperature and velocity at the previous segment's **accepted** terminal state. The timestamp of that sample is also the birth time of the new segments. This representation keeps the left and right limits of power. A branch ending in `split` or `release` contributes light strictly before that instant. Its children own the instant itself. Distances and times remain relative to the original crossing even if the parent was outside the field of view.

- **Time** specifies elapsed seconds from the original entry. The step ends at that exact time.
- **Altitude** uses the first descent to a geodetic height in km. **Mass** compares remaining solid mass with a percentage of original mass.
- **Pressure** uses Γ ρ v² in kPa with air-relative speed. There is no factor of one-half in this convention. See [Henych et al., §2.6](https://arxiv.org/pdf/2512.14516#page=4).
- **Temperature** uses the body's uniform temperature in kelvin. It does not predict stress. **Heating** integrates incoming heat per unit projected area, Λ ρ v³ / 2, in MJ/m², before radiation or evaporation.

Thresholds already satisfied at entry act at zero elapsed time. For crossings bracketed by accepted trial steps, the [shared propagator](../src/simulation/physics/propagate.ts) reintegrates from the same state during 48 bisections. A coincident physical termination takes priority. An excursion wholly inside a step can be missed. The nominal step is at most 1 ms and can be reduced with `stepS` for convergence tests.

All pieces inherit the velocity vector. The model assumes no separation impulse, no fracture energy cost and independent exposure to the atmosphere. It omits shielding, lateral spread and secondary fragmentation of daughters. Equal fragments therefore remain superimposed. Unequal pieces, remnants and grains separate along the track through differential drag. At fixed density and shape, N equal pieces together have N^(1/3) times the original projected area. Changes in density alter this ratio. There is no synthetic flare or extra luminosity at release.

## Where mass goes

The chosen fraction applies to the mass **remaining at the trigger**.

- **Split** transfers this fraction into a group of 1–64 equal macro fragments. Any balance forms a separately integrated remnant. For an unequal pair choose a count of one and a fraction such as 0.25. One piece with a 100% transfer is a no-op.
- **Dust** releases the fraction into a bounded grain distribution immediately. Any remnant continues ablating.
- **Erosion** reserves at most the chosen fraction for progressive grain release. An onset record with zero transferred mass precedes the actual releases. No material moves when η is zero.
- **Combined** transfers the non-dust portion of the fraction immediately into macro fragments. The remnant can erode the reserved dust portion. The split and erosion onset then have equal timestamps but different parent IDs.

**Erosion law.** The prescribed potential transfer rate is η F v, where F is drag force and η is an effective erosion coefficient in kg/MJ. The solver accumulates drag work in joules at the same four RK stages as temperature and motion. The threshold uses η divided by 10⁶. For each packet, take the smaller of remaining release capacity and current mass, then divide that quantity by the number of batches left. Release the packet when accumulated potential reaches this threshold. The work integral then restarts for the new remnant. Vaporization can reduce the mass available for later packets. If the body exits or reaches a cutoff before a packet threshold, the untransferred mass remains part of the terminal ledger. This bounded quadrature approximates a continuous process. Coarse batches can produce artificial spikes, especially for fine grains. See [Pinhas et al., p. 3](https://arxiv.org/pdf/2404.07270#page=3) for the separate erosion and ablation mechanisms motivating the experiment.

**Grains.** [Grain groups](../src/simulation/fragmentation/grains.ts) integrate a number distribution proportional to m^(−s) over equal log-mass intervals, using the diameter limits in µm and the assigned grain density. The mass in each bin is proportional to its first moment. Its representative mass is the first moment divided by the zeroth moment. Multiplicity is the allocated mass divided by that representative mass. This preserves both integrated mass and the expected grain count, including the logarithmic limits at s = 1 and s = 2. A multiplicity can be fractional. The maximum grain mass cannot exceed available material. A packet smaller than one minimum grain becomes one undersized grain. Equal diameter bounds give a single size. Identical representative groups are a computational approximation also used in [Borovička et al., p. 7](https://arxiv.org/pdf/2006.07080#page=7).

**Scale and cost.** A spherical 7 µm grain at 3,000 kg/m³ weighs about 5.388 × 10⁻¹³ kg, below the original parent's 10⁻¹² kg floor. Daughter segments stop at 10⁻⁶ of their own birth mass, clamped to 10⁻²¹–10⁻¹² kg, unless the speed, surface or upper-shell limit is reached sooner. Cutoffs leave residuals. The 1,000 s elapsed limit belongs to the entire arrival. A request supports at most 32 mass bins and 32 release batches, with at most 256 erosion groups. The solver aborts an event at more than 384,000 accepted RK steps across all segments, roughly 29.3 MiB of diagnostic knot values before packing and temporary allocations. An interrupted calculation must never be counted as a completed physical event.

## Conservation checks

Every branch starts its own cumulative heating, radiation, carried heat and optical integrals at zero. At each handoff the weighted children's masses sum to the terminal parent's mass. Shared velocity and temperature preserve momentum, kinetic energy and sensible heat. Only evaporation within a segment spends latent heat. The separate system budget includes

- the sum of evaporated mass in each segment plus residual masses at physical endpoints, equal to the original mass,
- cumulative optical energy equal to τ times the difference between original kinetic energy and total residual kinetic energy, and
- the heat residual summed over all branches, using a common 280 K reference for sensible heat and heat carried away by evaporated material.

Each [physical branch](../src/simulation/fragmentation/types.ts) has ten Float64 values per knot. They are elapsed seconds, distance in m, speed in m/s, mass in kg, deceleration in m/s², evaporation rate in kg/s, dissipation in W, optical power in W, temperature in K and cumulative optical energy in J since branch birth. The incoming ray determines position and velocity. All values are **per representative body**. System totals weight extensive quantities once by multiplicity.

## Resolution study

Run `npm test -- src/simulation/fragmentation/physics.test.ts`. Tests include the original solution, transfer identities, pressure, heating and other triggers, optical and thermal budgets, relative grain cutoffs, one-size equivalence, power-law moments and refinement of both mass and release bins.

For the Chicago example above, sample total power every millisecond from entry until +1.499 s. Sum absolute differences from the 32-bin or 32-batch run and divide by its summed power. This tests numerical sensitivity within a fixed experimental prescription. The 32-point run is a comparison, not an exact solution.

| Varying quantity        |     4 |     8 |     16 |
| ----------------------- | ----: | ----: | -----: |
| Dust mass bins          | 1.16% | 0.29% | 0.056% |
| Erosion release batches | 7.37% | 3.03% |  0.98% |

The dust case releases one-third of the remaining mass at 93.5 km with diameters 7–90 µm and index 2. The erosion case starts at 2.5 kPa, has a 45% capacity, η = 0.2 kg/MJ, two mass bins, diameters 150–350 µm and index 2. Its sampled peak drops from about 2,490 W at four packets to 2,226 W at 32. This dependence matters when interpreting narrow flares.
