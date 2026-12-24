# Moon, planets and atmospheric appearance

[Phase B](clear-sky.md) uses the same crossing, geometry and validated contrast readings in this guide. The diffuse lunar color follows atmospheric scattering. Older saved skies preserve their original rendering.

## Watch the same meteor twice

1. In the observation view choose **Explore → Moonlit Geminids**. At 1× look just below and left of the Moon after about eight seconds. The bright point above the meteor is Jupiter.
2. Pause. Choose **Sky → Atmosphere → Sky conditions** and clear **Moonlight**. Close Sky and choose **Watch again** in the activity panel beside playback. Replay restores the featured framing and keeps Moonlight off. This override removes both the disk and scattered moonlight. It leaves the trajectory, atmospheric transmission and observer seed intact.
3. Choose **Inspect** beside **Watch again**. Flight opens at the exact Empirical peak, 901.742 ms after entry. The UTC readout shows completed milliseconds (08:06:07.990), while the nearest millisecond is 08:06:07.991. In Flight open **Observing conditions** and toggle **Moonlight**. The reference observer faces 265° throughout. The camera is independent.
4. **Leave example** restores the parked observation and saved experiment. Switching among examples keeps that same way back.

The example uses Chicago's coordinates (41.8781° N, 87.6298° W, 180 m), Open Prairie, 14 December 2024 at 08:06:00 UTC, the Empirical model, shower seed 837294, cutoff 0.2 mg, observer seed 1, dark rural sky and 0.20 mag per air mass. The opening view is azimuth 261°, elevation 40°, vertical field 42°. These are illustrative observing conditions.

The generated entry `GEM.1.v1.837294.stream.2v8wx0.1.10.0` has mass 52.55 mg. Its luminous interval runs from +7.630 to +8.158 s. At 08:06:07.991 UTC its brightest received light lies at azimuth 256.15°, elevation 34.00°, about 13.44° from the 98.27%-lit Moon.

| Modeled result                                   | Moonlight on | Moonlight off |
| ------------------------------------------------ | -----------: | ------------: |
| Brightest received magnitude                     |        +1.72 |         +1.72 |
| Local background at that direction (mag/arcsec²) |        17.12 |         21.27 |
| In-field detection probability                   |       34.54% |        71.43% |
| Seeded observer                                  |       Missed |          Seen |

This is one [modeled sighting](sightings.md). The probability does not control whether a meteor is drawn. It also does not estimate the probability of a particular person noticing the event on a screen. The whole-sky numerical brightness field, stellar sensitivity and generated meteor populations are unchanged.

## A closer look

With the sky paused, choose **Sky → Atmosphere → Sky conditions** and select the altitude next to **Moonlight**. This centers the Moon once. The compact panel folds out of the way. Pinch, use the wheel, or focus **Field of view** and press Home for 2°. Expand **Moon details** for phase, illuminated fraction, distance, angular diameter and azimuth. A geometric position above zero elevation can still be behind terrain. The sky keeps rotating during playback.

The apparent lunar diameter is distance-dependent. A centered 0.5° disk covers about 4.8 CSS pixels at 72° and 200 at 2° on an 800-pixel-high canvas. At ordinary scale the phase, limb and glare dominate. At narrow fields the mapped surface becomes legible. The fictional demo retains 30°–108° and inspection retains 1°–108°. **Reset view** restores the starting direction and field of the current example.

For a crescent, set Chicago to 14 December 2026 at 00:30 UTC. For a near-quarter Moon use 17 December 2026 at 00:00 UTC. Waxing and waning follow the geocentric ecliptic longitude difference. Principal phase labels use the nearest 0.1° around the quarter axes. The illuminated fraction and solar phase angle are computed from the actual observer's position.

See the [planet guide](planets.md) for Mercury, Venus, Mars, Jupiter and Saturn. Open **Astronomical details** for bearings and elevations above the geometric horizon. **Planets** in the live conditions panel changes the display only. It does not change positions, meteor counts or the existing 8,870-star catalog.

## Lunar surface and orientation

The local [2K color asset](../src/assets/lunar-surface.jpg) is the unmodified 2025 [CGI Moon Kit color mosaic](https://svs.gsfc.nasa.gov/4720/) from NASA’s Scientific Visualization Studio, Ernie Wright, based on Lunar Reconnaissance Orbiter camera and laser altimeter team data. NASA supplies a display-oriented color map with reconstructed polar coverage. This asset is used exclusively for presentation. Source [lroc_color_2k.jpg](https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg), SHA-256 `f7130a1822681fa7512d7dcfd40db8c10b9ba4f06777910348698260ed7a2170`. The reference JPEG is 457,942 bytes. A mipmapped 2048 × 1024 RGBA8 upload occupies about 10.7 MiB.

The [loader](../src/renderer/lunarSurface.ts) starts when the enabled Moon first reaches the geometric horizon, including a partial disk. It checks the integrity digest and decoded dimensions. The observer retains the decoded image across observation changes and graphics recovery. The phase and angular size remain available while loading and on failure. In the live conditions panel **Retry** refetches a failed download or reinstalls a retained map after an upload failure. A retry leaves the clock, camera and current meteor alone.

[RotationAxis](https://github.com/cosinekitty/astronomy/tree/master/source/js#RotationAxis) supplies the pole and prime meridian angle at the snapshot's terrestrial time. The [lunar frame](../src/astronomy/lunarOrientation.ts) places the 0° meridian, 90° east meridian and north pole in local east, north and up coordinates. The renderer applies its existing world convention, interpolates rotation between adjacent UTC seconds and inverts it for surface lookup. The topocentric viewing ray accounts for the observer's perspective. There is no additional libration displacement.

The [lunar shader](../src/renderer/shaders/lunar.glsl) intersects the viewing ray with a sphere at the correct angular radius. The dot product of the surface normal and the Moon-to-Sun direction gives the illuminated side. A blend of Lommel-Seeliger and diffuse shading keeps the full Moon bright toward its limb. A softened highlight response retains maria contrast. The near-limb optical glow favors the illuminated side. Earthshine is a restrained display approximation strongest for crescent phases, attenuated in a bright atmosphere and near conjunction. It does not enter the astronomical or perception models. Relief, topographic shadows, atmospheric refraction, eclipse modeling and telescopic tracking remain outside this feature.

## Sky and twilight

The [atmosphere shader](../src/renderer/shaders/atmosphere.glsl) reuses the directional sky brightness, artificial, lunar and solar fractions, and the altitude-dependent extinction table from the [optical model](optics.md). Cool night air and the warmer city contribution vary independently. The solar direction determines a warm band and a cooler opposing arch with a restrained pink edge. All gradients are display approximations. The physical field still owns distributed moonlight. Only narrow glare and disk lighting are added in the visual layer. There is no extra full-screen pass.

For a dawn sequence, start Chicago on 14 December 2026 at 11:20 UTC. Disable both meteor layers, reset the view, face southeast near azimuth 120°, and run at 60×. The Sun passes −18°, −12° and −6° near 11:30, 12:04 and 12:39 UTC. Its geometric center crosses zero elevation near 13:16 UTC. These [twilight conventions](https://aa.usno.navy.mil/faq/RST_defs) refer to the geometric Sun. The displayed terrain and the absence of refraction affect the apparent timing of sunrise.

## Verification

```sh
npm test -- lunarOrientation lunarSurface moonPhase planets examples
npm run check:galaxy-shader
npm run check:stars
npm run test:e2e -- e2e/moonlit-geminids.spec.ts e2e/lunar-surface.spec.ts e2e/planets.spec.ts e2e/sky-observation-controls.spec.ts
```

The [orientation tests](../src/astronomy/lunarOrientation.test.ts) compare sub-observer and sub-solar positions against JPL Horizons DE441 in the MOON_ME system, including both hemispheres and the near-new phase. To reproduce, query the [Chicago](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=%27301%27&OBJ_DATA=%27NO%27&EPHEM_TYPE=%27OBSERVER%27&CENTER=%27coord%40399%27&COORD_TYPE=%27GEODETIC%27&SITE_COORD=%27-87.6298%2C41.8781%2C0.18%27&TLIST=%272024-12-14%2008%3A06%3A00%27%2C%272026-12-14%2000%3A30%3A00%27%2C%272026-12-17%2000%3A00%3A00%27%2C%272026-07-14%2000%3A00%3A00%27&TLIST_TYPE=%27CAL%27&QUANTITIES=%274%2C10%2C13%2C14%2C15%2C17%2C24%27&ANG_FORMAT=%27DEG%27&APPARENT=%27AIRLESS%27&CSV_FORMAT=%27YES%27&EXTRA_PREC=%27YES%27) and [Chile](https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND=%27301%27&OBJ_DATA=%27NO%27&EPHEM_TYPE=%27OBSERVER%27&CENTER=%27coord%40399%27&COORD_TYPE=%27GEODETIC%27&SITE_COORD=%27-70%2C-30%2C1.8%27&TLIST=%272024-12-14%2008%3A06%3A00%27%2C%272026-12-14%2000%3A30%3A00%27%2C%272026-12-17%2000%3A00%3A00%27%2C%272026-07-14%2000%3A00%3A00%27&TLIST_TYPE=%27CAL%27&QUANTITIES=%274%2C10%2C13%2C14%2C15%2C17%2C24%27&ANG_FORMAT=%27DEG%27&APPARENT=%27AIRLESS%27&CSV_FORMAT=%27YES%27&EXTRA_PREC=%27YES%27) airless observer tables. Quantities 14 and 15 report east-positive longitudes and latitudes. The maximum difference in the eight fixtures is below 0.01° and the tolerance is 0.02°. A separate interpolation test crosses UTC midnight and reverses the seek.

The [shader check](../tools/check-galaxy-shader.mjs) also samples 281 modeled dawn skies at 30-second intervals, compares the solar and opposite horizons, checks the ordering of artificial brightness, and isolates direct lighting from atmosphere, texture and earthshine for the lunar area check. On Chromium 160 and Apple M5 Metal, the greatest zenith brightness step was one 8-bit level. Nominal 20%, 50% and 98% lunar disks measured 20.56%, 50.85% and 98.97% at 384 pixels high and a 2° field. The check measures rendered coverage with a small threshold above the sky, including partially covered limb pixels.

### Performance

Run `npm run bench:stars -- <preview-url>` against a production preview, optionally with `DPR=1`. With a 1280 × 800 CSS viewport, Chromium 160 and ANGLE Metal on Apple M5, both 1× and 2× density sustained 60 catalog and planet submissions per second during the opening, Galactic survey view, magnified Moon and panning. At 2° the 95th percentile interval between animation callbacks was 18.7 ms or less in both lunar runs. The fixed lunar view refreshed the cached sky on 20 of 120 frames at 1× and 38 at 2×. Panning refreshed it every frame. Settled pauses submitted no star, planet or diffuse draws. These short samples measure submission cadence on this machine. GPU completion time and mobile hardware performance were outside the test.
