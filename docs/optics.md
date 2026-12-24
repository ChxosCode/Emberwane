# Atmospheric transmission and sky brightness

[Environment](../src/simulation/visibility/environment.ts) takes an [astronomical snapshot](astronomy.md) and a copy of the observing conditions. It computes the Moon and background terms once. The returned `sample` function evaluates a horizontal direction in degrees. `zenith` is a sample directly overhead. All calculations work offline.

```ts
import { observeAt } from './src/astronomy/observation'
import { defaultConditions, environment } from './src/simulation/visibility/environment'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const sky = observeAt({ epochUtcMs: Date.UTC(2024, 11, 14, 8), site }, 0)
const normal = environment(sky)
const moonOff = environment(sky, { ...defaultConditions, moonlight: false })
const west = normal.sample({ azimuthDeg: 270, altitudeDeg: 45 })
```

At the Chicago coordinates on December 14 at 08:00 UTC, the default clear-sky assumptions produce the following illustration. The preset models a hypothetical site with a dark sky. The simulator has no measured local light pollution or weather data.

| Year | Geometric Moon altitude | Lit disk from site | Zenith V mag/arcsec² | Zenith stellar limit |
| ---- | ----------------------- | ------------------ | -------------------- | -------------------- |
| 2024 | +46.14°                 | 98.26%             | 18.52                | +5.42                |
| 2026 | −55.17°                 | 22.83%             | 21.70                | +6.52                |

Disabling moonlight in the 2024 example restores 21.70 at zenith while leaving the lunar position, phase and meteor flights intact. The two years have different arrival sequences. Use one fixed UTC with overrides to study the same meteor under different skies.

For the [clear-sky comparison and validation record](clear-sky.md), add `atmosphere: 2` to the observation inputs to select the new optical profile. The original observer and new model share the validated direct-light and contrast calculations below. GPU texture values never determine reported magnitudes.

The [Phase C experiment](procedural-clouds.md#follow-the-moonlit-geminid) applies direct cloud transmission after the existing clear loss. Main application reports still describe clear skies.

## Light from a meteor

[Direct transmission](../src/simulation/visibility/atmosphere.ts) uses the [Young (1994) approximation](https://doi.org/10.1364/AO.33.001108) for relative optical air mass X as a function of geometric elevation. We normalize its rounded coefficients to X = 1 at zenith. The horizon gives X ≈ 31.735. For negative elevations the horizon value bounds the approximation. Visibility checks handle the Earth separately. This approximates a full column of air for high-altitude light sources. Accuracy decreases at low elevation, particularly with variable aerosols.

The coefficient k is the local extinction in V magnitudes per air mass. Select it for the site's elevation and clarity. There is no automatic weather or elevation correction to k. For zero extinction all direct light survives. At k = 0.20, about 83% survives at zenith and 36% at 10°.

```text
geometric magnitude = absolute magnitude + 5 log₁₀(distance in km / 100)
direct loss         = kX
received magnitude  = geometric magnitude + kX
transmission        = 10^(−0.4 kX)
```

The V band approximates the broadband [flight photometry](flight-model.md). These measurements are independent of display gain or tint.

## Moon

[The Moon calculation](../src/astronomy/lunar.ts) takes Astronomy Engine's geocentric J2000 vector at the snapshot's TT and subtracts the site in the rotating Earth frame. For orientation it also returns the unit vector from the Moon toward the Sun in the observer's east, north and up axes. The phase angle is the angle at the Moon between rays toward the Sun and toward the observer. Lit fraction is (1 + cos phase) / 2. Angular diameter assumes a spherical radius of 1,737.4 km. This geometry includes lunar parallax. The numerical model omits light-time, aberration, horizon refraction, eclipses and Earth illumination of the lunar night side. The [visual disk](moon-and-atmosphere.md) separately applies a rotating Moon-fixed surface and a display approximation of earthshine.

The [lunar tests](../src/astronomy/lunar.test.ts) compare against [NASA/JPL Horizons DE441, Chicago 2024–26](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='301'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='OBSERVER'&CENTER='coord@399'&COORD_TYPE='GEODETIC'&SITE_COORD='-87.6298,41.8781,0.180'&START_TIME='2024-12-14%2008:00'&STOP_TIME='2026-12-14%2008:01'&STEP_SIZE='365%20d'&QUANTITIES='4,10,13,20,24'&ANG_FORMAT='DEG'&APPARENT='AIRLESS'&RANGE_UNITS='KM'&EXTRA_PREC='YES'). To reproduce the [API request](https://ssd-api.jpl.nasa.gov/doc/horizons.html), select Moon 301, geodetic Earth site −87.6298°, +41.8781°, 0.180 km, airless observer quantities 4, 10, 13, 20 and 24, with range in km and extra precision. Start on 2024-12-14 at 08:00 UTC and step by 365 days through 2026-12-14. The test tolerances are 0.003° in horizontal coordinates, 0.02° in phase, 0.02 percentage points in lit fraction, 0.5 arcsec in diameter and 100 km in range for these fixtures. Horizons includes additional apparent-position corrections and Earth orientation data.

## Directional background

The model adds all contributions in cd/m² before converting back to V magnitudes per square arcsecond. The zero point uses 2.54 × 10⁻⁶ lux for a magnitude-zero star, or about 108,065 cd/m² for zero mag/arcsec². The sample reports the fractional contributions of artificial light, moonlight and sunlight. The remainder represents the natural night background.

- The configured sky brightness includes natural and artificial light at the moonless zenith. We assume a 22.0 mag/arcsec² natural floor within the preset range, and attribute excess luminance to artificial light. Following [Krisciunas and Schaefer (1991)](https://doi.org/10.1086/132921), the natural term varies as Xₛ × 10^(−0.4 k (Xₛ − 1)), where Xₛ = (1 − 0.96 cos² elevation)^(−1/2) is their scattering air mass. This quantity saturates at five at the horizon. Artificial light uses an assumed multiplier 1 + 0.6 (Xₛ − 1), symmetric in azimuth.
- Scattered moonlight uses [equations 15 and 18–21 of the same paper](https://articles.adsabs.harvard.edu/pdf/1991PASP..103.1033K#page=6). The lunar phase, elevation, extinction coefficient, angular separation and target elevation determine the additional luminance. The code converts nanolamberts to cd/m² by multiplying by 10⁻⁵/π. The small-angle and wide-angle aerosol fits meet near 8.5°. We bound the near-disk enhancement at its 1° value, taper the light between 0° and 2° Moon altitude and set it to zero below the horizon. These adjustments approximate the behavior where the empirical model is least reliable.
- For the Sun 5° to 15° below the horizon, [Patat et al. (2006), table 1](https://arxiv.org/pdf/astro-ph/0604128#page=4) gives the V-band fit 11.84 + 1.518d − 0.057d², with d the solar depression in degrees minus five. We subtract the assumed natural floor before combining with the other sources. Additional sunlight tapers to zero by 18° depression. For shallower depression we interpolate to 6 mag/arcsec² at the horizon. Daytime zenith brightness approaches 3.5 mag/arcsec² exponentially with an 8° angular scale. A simple directional term brightens the horizon and the region toward the Sun while preserving the zenith value. The directional variation and extensions outside the fitted range are illustrative. Paranal observations do not represent all sites.

## Stellar sensitivity

The automatic stellar limit uses [Crumey (2014), equations 26–27 and 32–33](https://arxiv.org/pdf/1405.4209#page=10) with an assumed experienced observer field factor F = 1.4. Below 0.005 cd/m² we use the dark-adapted point-source relation. Above 5 cd/m² we use the bright-light relation. To avoid a small reversal near the intersection of those fitted branches we interpolate the limiting magnitude linearly in log luminance between the two bounds. This interpolation, the use of the same observer factor across regimes and any daylight estimates of meteor perception are experimental. This steady threshold serves as the baseline for the separate [observer recovery experiment](recovery.md).

The output is a **zenith-equivalent stellar catalog magnitude** for the sampled background. We take F to include reference zenith extinction of 0.20 mag and add 0.20 − k plus the user's sensitivity offset. A manual limit supersedes this entire estimate in every direction, leaving the physical sky brightness unchanged.

For a meteor of geometric magnitude m, compare this limit against m + k(X − 1). Equivalently, compare the limit plus k to the received magnitude m + kX. This counts the one zenith air mass already represented by the stellar limit exactly once.

The [optics tests](../src/simulation/visibility/environment.test.ts) recover published scattered-light examples from Krisciunas and Schaefer table 2, the V-band twilight fit and Crumey's dark-sky reference. Additional checks cover monotonicity, bounded transmission, manual overrides and continuity through sunrise. Run `npm test -- src/astronomy/lunar.test.ts src/simulation/visibility/environment.test.ts`.
