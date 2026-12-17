# The astronomical foundation

The [observation function](../src/astronomy/observation.ts) evaluates a chosen UTC instant independently of playback history, renderer or camera. Inputs use degrees, east-positive longitude and WGS 84 ellipsoidal elevation in meters. Cartesian positions use kilometers. Directions may be unit vectors.

The optional third argument to `observeAt` selects the [shower definition](showers.md). Use `snapshot.radiant` for the calendar position, or `streamSky(snapshot)` for the active physical mean. The compatibility field `snapshot.geminids` stays empty for other showers. The precise study view uses the inspected population’s mean at its cursor time.

```ts
import { observeAt } from './src/astronomy/observation'
import { parseUtc } from './src/astronomy/time'

const observation = {
  epochUtcMs: parseUtc('2026-12-14', '08:00:00'),
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
}
const opening = observeAt(observation, 0)
const oneHourLater = observeAt(observation, 3600)
```

## Time and Earth rotation

A simulation epoch is a Unix timestamp in milliseconds. Each sample adds elapsed seconds to this fixed origin. The UI accepts UTC start years 1900–2100 and ground elevations from −500 to 10,000 m. The core accepts fractional seconds and orbital positions. A browser day has 86,400 seconds. There is no individual sample for 23:59:60.

The time module distinguishes Julian dates on the UTC and Terrestrial Time scales. J2000.0 is JD 2451545.0 **TT**, corresponding to 2000-01-01 11:58:55.816 UTC. TT is 32.184 seconds ahead of TAI. [US Naval Observatory](https://aa.usno.navy.mil/faq/TT)

For dates from 1972 the engine uses [IERS leap-second offsets](https://hpiers.obspm.fr/iers/bul/bulc/Leap_Second.dat) through Bulletin C 72. Future dates keep the last known offset. Review this table when IERS announces changes. Earlier dates use Astronomy Engine's estimated ΔT with civil time as an approximation for UT1. Historical and future scenarios are estimates.

[Astronomy Engine](https://github.com/cosinekitty/astronomy/tree/master/source/js) supplies the heliocentric Earth ephemeris, precession, nutation and Greenwich apparent sidereal time. Its adapter lives in [ephemeris.ts](../src/astronomy/ephemeris.ts). We approximate UT1 by UTC and omit polar motion. Local apparent sidereal time adds the east-positive longitude to Greenwich apparent sidereal time and wraps at 360°. See the [USNO sidereal time reference](https://aa.usno.navy.mil/faq/GAST).

## Coordinate flow

| Frame                             | Convention                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Earth-centered inertial (ECI)     | Mean equator and equinox of J2000. Right ascension is in degrees from +X toward +Y, declination toward +Z. |
| Earth-centered Earth-fixed (ECEF) | +X intersects the Greenwich meridian on the equator, +Y points to 90° east, +Z to the North Pole.          |
| East, north, up (ENU)             | Local geodetic axes. Azimuth runs clockwise from north. Altitude is measured from the local tangent plane. |
| Three.js                          | Local east, up, south. World coordinates are (E, U, −N).                                                   |

ECI directions first rotate to the true equator of date and then by negative Greenwich apparent sidereal angle about the polar axis. The inverse uses the transpose of this orthonormal basis. These rotations apply to positions and directions. Transforming velocities between rotating frames will also require a rotation-rate term.

For a finite object, convert the ECEF position to local coordinates by subtracting the observer's position before rotating. A distant radiant needs rotation only. The geometric Sun altitude uses a finite observer-to-Sun vector. At a vertical direction the reported azimuth defaults to zero.

[Earth geometry](../src/astronomy/earth.ts) uses the [WGS 84 ellipsoid](https://epsg.io/7030-ellipsoid). The atmospheric volume is an adjustable shell between two ellipsoids. Increasing each semiaxis by the height approximates a constant geodetic altitude. The default 0–120 km interval is a modeling boundary. [Atmospheric transmission](optics.md) and [physical crossings](arrivals.md) are separate calculations.

- `rayEllipsoidInterval` gives forward distances inside an ellipsoid. A tangent has zero path length.
- `atmosphereIntervals` returns every geometric shell segment, including any beyond Earth. Use `earthOccludes` for a finite target and `isBelowHorizon` for a distant direction.
- The map reports the range to the 120 km boundary along the center of the camera. The radiant guide uses the local zero-altitude horizon, including at sites below the reference ellipsoid. It ignores atmospheric refraction, horizon dip and the decorative terrain.

## Solar longitude and radiant

The shower model uses the geometric Earth-to-Sun direction in the **mean J2000 ecliptic**. The snapshot separately exposes apparent solar longitude relative to the true equinox of date. At the Chicago example these are about 261.96° and 262.33° respectively. Substituting the latter would shift the shower phase.

The [2026 IMO Meteor Shower Calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=20) supplies the nominal peak at 262.2° solar longitude, RA 112° and declination +33°. [Table 6](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=26) supplies rounded daily drift anchors. With either Geminid layer enabled, the [GMN stream model](kinematics.md) replaces the calendar guide so the mean radiant and the simulated dispersion share a consistent reference. With both layers off, the [radiant model](../src/astronomy/radiant.ts) approximates solar motion as uniform across this short arc and returns no direction outside the representative 251.46°–268.74° season. This is a mean geocentric direction before observer-velocity corrections, gravitational zenith attraction and individual meteor dispersion.

The map rotates [8,870 HYG stars](catalog.md) with the calculated frames. The [display](stellar-rendering.md) interpolates celestial orientation between adjacent UTC seconds. The [diffuse map](milky-way.md) uses the Galactic axes of [Gaia DR3 Eq. 4.62](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html) in the same celestial frame as the stars. [Lunar position, sky brightness and direct extinction](optics.md) use the same site and time. The same coordinate transforms feed the [luminous flight renderer](flight-rendering.md).

## Solar-system display

The Moon and [five naked-eye planets](planets.md) use site-relative directions. Planet anchors and the [lunar body frame](moon-and-atmosphere.md) are derived independently of the event generator. Their shared observer rotation aligns them with the stars at fractional UTC. Directions omit refraction. No ephemeris network call occurs at runtime.

## Independent checks

Run `npm test`. [Reference values](../src/astronomy/reference.json) come from [ERFA](https://github.com/liberfa/erfa), independent of the JavaScript library. A [Python script](reference-astronomy.py) can regenerate the fixtures offline once PyERFA is installed. Python is optional for development and unnecessary at runtime.

The tests cover J2000, the Chicago example, a southern site and both sides of a longitude wrap. They compare a fixed J2000 direction of 112°, +33° before applying seasonal drift. A separate test checks the drift against the IMO table.

| Quantity                                                                                                          | Acceptance tolerance for the fixtures |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------: |
| Greenwich apparent sidereal angle                                                                                 |                               0.0002° |
| Each solar longitude                                                                                              |                                0.001° |
| Local altitude and azimuth of the fixed reference                                                                 |                     0.001° and 0.002° |
| [EPSG geographic conversion](https://epsg.io/9602-method) and [local frame](https://epsg.io/9836-method) examples |                                  1 mm |

These tolerances test numerical transformations. The IMO radiant inputs have whole-degree precision and real meteors exhibit dispersion. The guide cannot predict individual events.
