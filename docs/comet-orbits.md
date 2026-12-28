# Comets · C.2.2 — Sun-centered launch states

Dust must start at the nucleus position and velocity at release. The [C.1 observer tracks](comet-catalog.md) locate the head at reception and already include light travel and apparent-direction corrections. Using them directly as launch states would move a grain to the wrong epoch and place Earth at the origin.

[orbitAt](../src/astronomy/comets/orbits.ts) takes a comet ID and the physical UTC instant in Unix milliseconds. It returns a geometric vector from the Sun to the comet in equatorial ICRF axes, in km, with the corresponding velocity in km/s. Supply the release time, accounting for the head's light travel time once when deriving a release from a viewing time. The query returns `null` outside its numerical support. The extra 150 days before the C.1 guard interval supply dust history only. The [catalog](../src/astronomy/comets/catalog.ts) keeps its original observing windows.

## Sources and reproduction

Credit NASA/JPL Solar System Dynamics, [Horizons](https://ssd.jpl.nasa.gov/horizons/), API 1.2, DE441. Retrieved December 28, 2026. The [preparation script](../tools/visual/comets/prepareDust.py) checks the pinned C.1 orbit solutions, Sun center, reference plane, output units and every UTC epoch. The [vector queries](https://ssd-api.jpl.nasa.gov/doc/horizons.html) use `CENTER=500@10`, `REF_PLANE=FRAME`, `REF_SYSTEM=ICRF`, `VEC_CORR=NONE`, `TIME_TYPE=UT`, `VEC_TABLE=2` and `OUT_UNITS=KM-S`. Horizons handles dynamical time internally. The calendar labels on these modern dates are UTC. Each segment uses elapsed SI seconds from the [UTC offsets](../src/astronomy/time.ts), including the leap at the end of June 1997. The viewer cannot address 23:59:60 separately.

The [numerical table](../src/astronomy/comets/data/dustOrbits.ts) stores positions rounded to the nearest meter and velocities rounded to nine decimal places in km/s. The three source responses remain in a local cache outside Git. Runtime queries are offline. Check licensing and attribution before production distribution.

With Python 3.9 or later, verify the derived file against the archived cache and run the focused checks.

```sh
python3 -B tools/visual/comets/prepareDust.py --cache /path/to/raw
npm test -- tools/visual/comets/orbits.test.ts
```

To deliberately refresh, choose a new cache and use `--fetch`. Requests run sequentially under the [service policy](https://ssd-api.jpl.nasa.gov/doc/index.php). Review the results and use `--write` separately to replace the table. Pinning the solution and preserving the original responses allow a repeatable check even if Horizons changes.

## Interpolation checks

For each half-day, subdivide to six hours if any source sample is within 0.80 au. Use three-hour intervals within 0.42 au and retain every 90-minute sample inside 0.25 au. A cubic Hermite curve joins the geometric positions using the endpoint velocities. Its derivative gives the launch velocity. The preparation script compares the rounded reconstruction with every omitted 90-minute sample.

| Comet     | Solution | UTC knots, inclusive      | Retained | Withheld | Max position error | Max velocity error |
| --------- | -------- | ------------------------- | -------: | -------: | -----------------: | -----------------: |
| Hale-Bopp | JPL#226  | Aug 3, 1996 – Jul 2, 1997 |      667 |    4,662 |            13.74 m |          0.95 mm/s |
| McNaught  | JPL#27   | Jul 3, 2006 – Apr 2, 2007 |      806 |    3,563 |            86.68 m |         12.08 mm/s |
| NEOWISE   | JPL#31   | Jan 2 – Oct 2, 2020       |      737 |    3,648 |            58.11 m |          7.80 mm/s |

McNaught passes close enough to the Sun that a three-hour segment hid a velocity error between the regular probes. The separate C.1 perihelion query supplies geometric vectors every 15 minutes. Rotating the J2000 ecliptic vectors by the table's stated obliquity of 84,381.448 arcseconds revealed a 63.8 mm/s discrepancy at 18:45 UTC on January 12. With the denser knots, the 40 off-knot perihelion checks for McNaught stayed within 14.46 m and 7.95 mm/s. The regression suite retains two of those probes.

The maxima in the table are rounded up. The checks reject interpolation residuals reaching 100 m or 15 mm/s at these withheld epochs. The [TypeScript tests](../tools/visual/comets/orbits.test.ts) also bracket each independently tabulated C.1 perihelion within half a minute, compare delayed solar distances at four landmarks per comet and cover the 1997 leap. These checks measure interpolation against the same ephemerides. Neither the true orbital uncertainty nor the historical dust tail's accuracy follows from these residuals.
