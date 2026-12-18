# Geminid spectral emission

The [emission model](../src/simulation/emission/index.ts) predicts a relative spectral shape at a specified speed, independently of the solver's [instrumental optical power](photometry.md). It is a controlled color experiment. A visual change leaves the flight, total optical energy, reference magnitude, and detection statistics intact.

## What the measurements constrain

[Betzler & Sekiguchi (2024), section 2 and tables 7 and 22](https://doi.org/10.1093/mnras/stae763) measured sensitivity-corrected intensities in arbitrary counts. Their sample includes 491 Geminids. The whole-sample median Na/Mg is 0.24. Their normal spectral class has a median Na/Mg of 0.56. The full Geminid sample has median Fe/Mg of 0.29. Version 1 uses those ratios as proxies for integrated relative energies of unresolved groups.

| Profile ID | Na/Mg | Fe/Mg | Selected groups' share of Y | Purpose                                                      |
| ---------- | ----: | ----: | --------------------------: | ------------------------------------------------------------ |
| `geminid`  |  0.24 |  0.29 |                         50% | Pair of sample medians                                       |
| `normal`   |  0.56 |  0.29 |                         50% | Change Na/Mg to the normal-class median and hold Fe/Mg fixed |
| `depleted` |     0 |  0.29 |                         50% | Suppress the selected Na group entirely                      |
| `neutral`  |     — |     — |                          0% | Use the smooth background alone                              |

The 50% starting value is an explicit experimental choice. The three measured intensities cannot establish the fraction of visible light coming from these groups. The paired medians need not belong to any single measured event. A zero Na group means zero modeled line contribution, with the underlying continuum still present. None of these controls measures an elemental mass fraction or a probability of encountering a particular composition.

The [group definitions](../src/simulation/emission/spectrum.ts) use the survey's 518.2 nm Mg I and 589.2 nm Na I features. The individual [Mg I triplet](https://physics.nist.gov/PhysRefData/Handbook/Tables/magnesiumtable2.htm) near 516.7, 517.3 and 518.4 nm and [Na I doublet](https://physics.nist.gov/PhysRefData/Handbook/Tables/sodiumtable2.htm) near 589.0 and 589.6 nm are unresolved. Laboratory line strengths do not specify their meteor intensities. The Fe I group uses a uniform band over the survey interval of 526.9–544.1 nm. This is an approximation to many overlapping features. Other Fe lines, atmospheric species, ionization, differential ablation and independently glowing gas are outside this model.

## From line ratios to a spectrum

The grid has 401 bins at integer wavelengths from 380 through 780 nm. For each unresolved feature, split its integrated intensity linearly between adjacent samples to retain its centroid. Integrate the rectangular Fe band against those same linear weights, including its fractional ends. Therefore the 518 and 519 nm bins sum to the full Mg group, the 589 and 590 nm bins cover Na, and the 526 through 545 nm bins cover Fe. Compare integrated, background-subtracted groups. The apparent widths and maximum bin heights depend on the numerical grid.

For spectral energy bins S, compute XYZ by summing S times each of the [CIE 1931 2° observer functions](https://doi.org/10.25039/CIE.DS.xvudnb9b). Normalize the entire blend of line groups to Y = 1. Y serves as a photopic brightness reference for color comparison. It carries no absolute energy calibration.

The remaining light uses a deliberately smooth spectrum B with D65 white chromaticity. A flat energy spectrum would give a different white point. Its shape is synthetic. To reproduce the coefficients in the source, let u = (wavelength in nm − 580) / 200 and B = a + b u + c u². Construct a three-by-three matrix with rows for each color-matching function f and columns equal to the sums of f, f u and f u². Solve for (a, b, c) with target XYZ = (0.3127 / 0.3290, 1, 0.3583 / 0.3290). This gives positive B throughout the grid and unit linear RGB.

For line share L, the combined spectral shape is (1 − L) B + L S, where S is the normalized line blend. This makes L a **fraction of modeled Y**. Normalizing each atomic line separately would destroy the relative intensities. The [linear color conversion](../src/simulation/emission/colorimetry.ts) uses [the W3C D65 XYZ and sRGB matrices](https://www.w3.org/TR/css-color-4/#color-conversion-code). Since this transform is linear, the renderer can interpolate two precomputed colors. Only the inspector and offline studies need all 401 bins.

## Optional variation with speed

Each profile starts with a constant spectrum. With evolution on, multiply the configured line share by min(1, speed / entry speed)². This is the fraction of initial kinetic energy **per unit mass** retained during deceleration, capped at one. Its use as a line contrast factor is a hypothesis. It changes all three groups together and preserves the chosen ratios. No extra light is emitted. [Abe et al. (2020)](https://doi.org/10.1016/j.pss.2020.105040) found no consistent early sodium enhancement in their Geminid light curves.

Use the speed at the original 120 km crossing for every descendant, including grains. Equal-speed daughters inherit the parent's spectral shape at transfer. Subsequent deceleration can separate their colors. The empirical trajectory has constant speed, so this experiment has no visible effect there. The two speeds are available in both compact and full histories, and the model never uses a future peak, time since a split, or the number of rendered frames.

## Atmosphere and display

Each observer sample uses [range and gray extinction](optics.md) once. For the color alone, the atmospheric approximation uses the same channel factors as the [sky](sky-rendering.md), then normalizes back to unit Y. For loss A in magnitudes the factors are (1, 2^(−0.105A), 2^(−0.25A)). A spectrally narrow source can have negative linear RGB coordinates. To avoid reversing its brightness at high extinction, add an equal offset p = max(0, −R, −G, −B) before the factors, normalize the resulting color to Y = 1, then multiply by 1 + p and subtract p from each channel. The offset is zero for nonnegative colors. This is an illustrative display tint. A wavelength-dependent atmospheric calculation would require additional data.

Spectral colors remain signed through linear mixing. The diagnostic swatches use fixed display luminance Y = 0.5, reducing chroma toward gray only as needed for all three channels to fit sRGB. They are encoded with the sRGB transfer function. A dark source has no intrinsic swatch. A bright trail may have a different color from the head because each historical exposure sample carries its own color. The swatches do not model the eye's declining color sensitivity at night or the detector's spectral response.

## Reproducibility

Record `emissionVersion` and the complete `EmissionSettings` object with the source flight and observation conditions. The [tests](../src/simulation/emission/emission.test.ts) verify the grid, integrated group ratios, signed linear colors, neutral chromaticity, high extinction and gamut mapping. For the observational comparisons, see [emission validation](emission-validation.md).

```ts
import { compileEmission, emissionProfiles, swatch } from './src/simulation/emission'

const model = compileEmission({ ...emissionProfiles.geminid, evolution: true })
const color = model.color(17.5, 35)
const shape = model.spectrum(17.5, 35)
console.log(model.lineShare(17.5, 35), swatch(color), shape.length) // 0.125, preview, 401
```

The [local observer table](../src/simulation/emission/cie.ts) is extracted from the [Colour 0.4.7 color matching functions](https://github.com/colour-science/colour/blob/v0.4.7/colour/colorimetry/datasets/cmfs.py). From the dictionary named `CIE 1931 2 Degree Standard Observer`, retain each XYZ tuple for wavelengths 380 through 780 in ascending order. The values are preserved at double precision without interpolation.

## Attribution

The underlying dataset is the International Commission on Illumination’s [CIE 1931 standard observer color-matching functions](https://doi.org/10.25039/CIE.DS.xvudnb9b), Vienna, 2019, CIE 018:2019 Table 6. The [CIE metadata](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv_metadata.json) records [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Emberwane’s 401-sample subset retains that license. The source file and [deployed Colour notice](../public/colour-LICENSE.txt) also include the [BSD 3-Clause notice for Colour](https://github.com/colour-science/colour/blob/v0.4.7/LICENSE).
