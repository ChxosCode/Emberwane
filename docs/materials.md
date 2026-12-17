# Meteoroid material profiles

The [material sampler](../src/simulation/materials/index.ts) assigns physical properties to a [120 km arrival](arrivals.md). The entry ID, mass, position, incoming velocity and UTC are unchanged. The Classical and Thermal models use the same aerodynamic properties. [Empirical pulses](flight-model.md) are independent of the material assignment.

## Three controlled comparisons

The relative weights below specify the chance of drawing a family for each arrival. Each range gives the minimum, mode and maximum of a triangular distribution. All densities are in kg/m³.

| Profile              | Family                 | Probability |          Bulk density |
| -------------------- | ---------------------- | ----------: | --------------------: |
| 3D reference         | Reference body         |        100% |        2,000 constant |
| Variable density     | Aggregate              |        100% | 1,400 / 2,000 / 2,600 |
| Experimental mixture | Porous aggregate       |         25% |   800 / 1,150 / 1,500 |
| Experimental mixture | Intermediate aggregate |         55% | 1,500 / 1,850 / 2,200 |
| Experimental mixture | Compact particle       |         20% | 2,200 / 2,600 / 3,000 |

The **3D reference** reuses the original frozen physical parameters. **Variable density** adds spread at the same population mean of 2,000 kg/m³. **Experimental mixture** changes the mean to 1,825 kg/m³ as well as the distribution. The profile means are expectations over incoming particles. The average of a finite sample, especially a subset selected for brightness, will usually differ. Family weights and density ranges are illustrative assumptions. They have no fitted Geminid abundances.

For all three profiles the grain density is an assumed 3,000 kg/m³. The reported void fraction is `1 − bulk density / grain density`. This describes an idealized aggregate of one solid material. Only the bulk density enters the intact-body equations. When [fragmentation](fragmentation.md) is enabled, solid grain groups use the assigned grain density and the experimental Mixed structures option also uses porosity to vary eligibility and pressure thresholds. Porosity does not trigger breakup, change composition or modify thermal coefficients. The [observed Geminids](observed-thermal.md) provide checks on predicted light and motion, with important uncertainties in mass, geometry and fragmentation.

Other parameters retain the 3D values, including spherical projected shape, drag coefficient 1, Classical ablation coefficient 0.01 s²/km² and Thermal removal energy 6 MJ/kg. The [Classical](entry.md) and [Thermal](thermal.md) mass-loss laws use separate parameters. Both default to the same [photometry](photometry.md). A change to a particle's bulk density also changes its volume-equivalent diameter and projected area at fixed mass. At the same mass, shape factor divided by density to the two-thirds power determines the projected area up to a constant factor. Flight observations alone may therefore be consistent with multiple shape and density pairs.

## Reproducing a material

```ts
import { resolveMaterial, profileKey } from './src/simulation/materials'

const entry = { id: 'GEM.1.v1.837294.stream.2z03k8.1.11.0' }
const sample = resolveMaterial(entry, 'mixture')
console.log(profileKey('mixture'), sample.familyName, sample.thermal.bulkDensityKgM3)
```

For the Chicago example entering December 14, 2026 at 08:01:26.533 UTC, this returns `material-v1.mixture.1`, Compact particle, about 2,805.10 kg/m³. Its implied porosity is 6.50%. Under Variable density the same entry receives about 2,307.65 kg/m³.

Each draw uses a fresh [seeded stream](../src/simulation/arrivals/sampling.ts) keyed by entry ID, sampler version `material-v1`, realization number and field name. The default realization is zero. The field `family` selects the weighted category, then each property uses its own inverse cumulative distribution. Keeping profile and family out of these keys preserves the underlying percentile for paired experiments. In a mixture this percentile is conditional on the selected family. Entry order, filters, observer settings and camera direction are absent from all draw keys.

For repeated material trials on a fixed particle, pass a nonnegative integer as the third argument to `resolveMaterial`. Compare distributions over the same realization numbers across recipes. These trials measure uncertainty conditional on the particle. Changing the incoming shower seed instead changes the arrivals. To reproduce a trial, retain the entry ID, sampler and profile versions, realization and any explicit experimental overrides. A profile revision belongs in solution cache keys even though it does not reroll the percentiles. Family ordering affects the cumulative weights and must be versioned along with the physical settings.

## Extending the presets

Use `prepareMaterialProfile` to validate and snapshot a new recipe for an offline experiment. Its `resolve(entry, realization)` method produces frozen `classical` and `thermal` inputs. Missing properties fall back to the reference values. Optional `properties` can specify additional constant, uniform or triangular distributions using the SI field names of `ThermalMaterial` and the independent Classical coefficient `ablationS2M2`. The sampler assumes conditional independence of property draws within each family. To express correlations, define weighted families with distinct parameter sets.

```ts
import { materialProfiles, prepareMaterialProfile } from './src/simulation/materials'

const trial = prepareMaterialProfile({
  id: 'range-check',
  version: 1,
  name: 'Uniform density control',
  description: 'Test a flat density distribution at fixed removal energy.',
  families: [
    {
      ...materialProfiles.variable.families[0]!,
      bulkDensityKgM3: { kind: 'uniform', min: 1400, max: 2600 },
      properties: { heatOfAblationJKg: { kind: 'constant', value: 6e6 } },
    },
  ],
})
const material = trial.resolve({ id: 'sample-1' })
```

The validator checks family IDs, positive finite weights, distribution bounds, the density ordering and thermal parameter limits. In particular, even the largest possible heat transfer must respect the drag energy budget at the smallest possible drag coefficient. A custom recipe is local to the caller. Recheck the [numerical discovery bounds](numerical-region.md) and solver performance before adding any new material family to full-sky observation.

Run `npm test -- src/simulation/materials` for the versioned Chicago example, query-order invariance, parameter validation, inverse-CDF checks, paired profile edits and a 10,000-realization check of weights and means.
