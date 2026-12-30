# Five bright planets

Open **Sky → Observation** and expand **Astronomical details** for the planets above the geometric horizon. Azimuth increases clockwise from north. Bright sky, haze, an intervening lunar disk or the landscape can obscure a listed object. **Planets** in **Sky → Stars & planets → Sky display** hides or restores their light without changing the time, astronomical readings, observer field or meteor statistics. While inspecting a flight, the same setting is in **Observing conditions**.

## Where to look

- In the opening Chicago observation, pause and rewind to 08:01:20 UTC on 14 December 2026. Turn southeast to azimuth 124°, elevation 45°. Jupiter is just above center. Mars is lower and to the left. Switch **Planets** off and back on to identify the pair.
- In **Explore → View the Milky Way**, turn west-northwest to azimuth 293°, elevation 15°. Venus is especially bright in this part of the Chile sky on 14 July 2026 at 00:00 UTC.
- In the Chicago sky at 08:06:08 UTC on 14 December 2024, Jupiter is near azimuth 255°, elevation 49°, and the nearly full Moon is around 266° and 45°. Changing **Moonlight** affects sky contrast and the numerical observer. The planet toggle affects presentation only.
- To test twilight, set Chicago on 22 November 2026 at 12:10 UTC and face southeast. Mercury is at 118° and 11° while Venus is at 129° and 24°. Compare their contrast as the Sun approaches the horizon.

## Astronomy

The pure [planet sample](../src/astronomy/planets.ts) is evaluated separately from meteor generation and the physical sky grid. It uses the observation's terrestrial time and [Astronomy Engine](https://github.com/cosinekitty/astronomy/tree/master/source/js) 2.1.19. The geocentric J2000 vectors from `GeoVector` include light travel time and aberration. Subtract the site's WGS 84 position in the same axes, then rotate that ray into the shared local east, north, up basis. Right ascension and declination describe the site-relative direction in J2000 axes. Atmospheric refraction is omitted throughout.

Apparent equatorial diameter is twice the arcsine of the [JPL equatorial radius](https://ssd.jpl.nasa.gov/planets/phys_par.html) divided by site range. Rings are excluded from the diameter. The Earth-based phase angle, illuminated fraction, heliocentric range and visual magnitude come from `Illumination`, which includes a ring tilt term for Saturn. These photometric quantities are approximate and geocentric. The rendered magnitude includes local line-of-sight extinction exactly once.

## Rendering

The [five-source geometry](../src/renderer/planets.ts) shares the [stellar profile](stellar-rendering.md) and the sky's two adjacent UTC snapshots. It interpolates inertial unit vectors between those anchors, then applies the same fractional sidereal rotation as the stars. There is no accumulated orbital state. Consecutive seconds reuse the common endpoint. At fixed UTC and site, camera motion and display adjustments reuse the planet attributes.

The [stellar vertex shader](../src/renderer/shaders/stars.vert.glsl) compiles a separate planet variant. It uses restrained display tints, the same air loss, sky contrast and masking as the stars, and a compressed brightness response above the stellar range. The bright end broadens into a soft halo. At narrow fields each normalized optical component gains the variance of a projected uniform disk, D²/16 per axis for diameter D in pixels. Integrated light is conserved. These points do not depict individual surface features, resolved phases, moons or rings.

Scintillation uses stable per-planet phase keys, with a visual modulation factor of `0.08 / (1 + diameterArcsec / 12)` relative to the bright-star profile at the same elevation. Planets retain their own tint throughout. Turning off twinkling disables both. **Detailed** changes stellar and planetary contrast without changing their positions or magnitudes.

Planets share the regular, flash and Recovery compositing paths. The Recovery preview subtracts the delayed deficit from the planet display margin, with the same threefold emphasis in Diagnostic. All 8,870 Hipparcos indices and their scientific response values remain independent. No planetary illuminance enters sky brightness, meteor detectability, flash histories or the terrain lighting calculation.

## Validation

```sh
npm test -- src/astronomy/planets.test.ts src/renderer/planets.test.ts
npm run check:stars
npm run test:e2e -- e2e/planets.spec.ts e2e/stellar-observation.spec.ts
```

The [independent fixtures](../src/astronomy/planets.test.ts) use [JPL Horizons observer tables](https://ssd.jpl.nasa.gov/horizons/manual.html). To reproduce them use the [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html) with the UTC instants in the tests, `CENTER='coord@399'`, `COORD_TYPE='GEODETIC'`, `APPARENT='AIRLESS'`, `ANG_FORMAT='DEG'`, `EXTRA_PREC='YES'` and quantities 4, 9, 10, 13 and 24. The site triplets are east longitude, latitude and elevation in kilometers. Chicago uses `-87.6298,41.8781,0.18` and Chile uses `-70,-30,1.8`. [Example query for Jupiter at the opening](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=%27599%27&OBJ_DATA=%27NO%27&EPHEM_TYPE=%27OBSERVER%27&CENTER=%27coord%40399%27&COORD_TYPE=%27GEODETIC%27&SITE_COORD=%27-87.6298%2C41.8781%2C0.18%27&TLIST=%272026-12-14%2008%3A01%3A20%27&TLIST_TYPE=%27CAL%27&QUANTITIES=%274%2C9%2C10%2C13%2C24%27&ANG_FORMAT=%27DEG%27&APPARENT=%27AIRLESS%27&CSV_FORMAT=%27YES%27&EXTRA_PREC=%27YES%27).

| Body    | JPL ID | Visual magnitude tolerance |
| ------- | -----: | -------------------------: |
| Mercury |    199 |                       0.10 |
| Venus   |    299 |                       0.05 |
| Mars    |    499 |                       0.10 |
| Jupiter |    599 |                       0.05 |
| Saturn  |    699 |                       0.15 |

Across ten fixtures covering both sites, the largest angular error was 12.4 arcseconds and the largest absolute magnitude difference was about 0.114, both for Saturn. The tests bound angular separation at 60 arcseconds, diameter error at 0.02 arcseconds, illumination error at 0.1 percentage point and phase error at 0.05°. These tolerances are specific to these samples. Different brightness models can disagree more strongly in other orbital configurations.

The renderer tests exercise fractional seconds, midnight, changes of site, reverse seeks and composition through an active flash and Recovery. The [WebGL probe](../tools/check-stars.mjs) checks the bright end, reduced scintillation, angular broadening, loss of visibility and disk occlusion. On Chromium 160 with Apple M5 Metal, a neutral 45″ source at V −4.85 retained 99.998% of its integrated display light as focal length increased from 550 to 46,000 drawing pixels. The [browser test](../e2e/planets.spec.ts) compares pixels at the opening Mars and Jupiter coordinates with the layer on, off and restored at fixed UTC.
