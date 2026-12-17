# Atmospheric density for numerical entry

The [density profiles](../src/simulation/atmosphere/index.ts) return local atmospheric mass density in kg/m³ at geometric altitude in meters. The drag and ablation equations use this density at the meteoroid. The [optical model](optics.md) separately describes the path from the meteor to the observer. Changing the observer's sky brightness or haze leaves the physical atmosphere unchanged.

```ts
import { standard1976, exponentialAtmosphere } from './src/simulation/atmosphere'

const rho90 = standard1976.densityAt(90_000) // 3.416e-6 kg/m³
const example = exponentialAtmosphere(rho90, 5600, 90_000)
const rhoOneScaleHeightUp = example.densityAt(95_600) // rho90 / e
```

## U.S. Standard Atmosphere, 1976

The source is NOAA, NASA and USAF, [U.S. Standard Atmosphere, 1976](https://ntrs.nasa.gov/citations/19770009539), NASA-TM-X-74335. NASA identifies the report as a U.S. government work with public use permitted. The profile uses the tables in Part 4, [Table I, Geometric Altitude, Metric Units](https://ntrs.nasa.gov/api/citations/19770009539/downloads/19770009539.pdf#page=68).

To reproduce the data, use printed pages 53, 55, 57, 59, 61, 63, 65, 67 and 68 (PDF pages 68, 70, 72, 74, 76, 78, 80, 82 and 83). Select each multiple of 1,000 m in the **Z** column from 0 through 120,000 m inclusive. Read the **ρ (kg/m³)** column, carrying forward the printed exponent when omitted. The intervening tables indexed by geopotential height H have different values. The 121 samples are transcribed directly into TypeScript, so no download, regeneration or third-party package is needed.

At each knot the function returns the printed value. Within each interval, let f be the fraction of the kilometer traveled upward. The interpolated density is

```text
ρ = exp(ln ρ₀ + f (ln ρ₁ − ln ρ₀))
```

This gives a local exponential falloff with a continuous density and piecewise constant logarithmic slope. The [tests](../src/simulation/atmosphere/index.test.ts) compare selected intermediate samples with the original rows. The interpolation error varies with height, especially across changes in temperature gradient. At 51,500 m the relative error is about 0.2%. The result is a reference atmosphere without local, seasonal or solar variations. The simulation treats geometric height above the WGS 84 reference surface as a proxy for altitude above mean sea level. Samples outside the bundled 0–120 km interval throw `RangeError`.

## Exponential reference

`exponentialAtmosphere(ρref, H, zref)` evaluates `ρref × exp((zref − z) / H)` with positive scale height H in meters. The reference altitude defaults to 0 m. The 5,600 m scale height in the example is illustrative. A zero reference density gives exact vacuum. This analytical model accepts any finite altitude and rejects invalid parameters or a positive density that overflows or underflows. It provides a controlled way to test entry dynamics with known atmospheric behavior.
