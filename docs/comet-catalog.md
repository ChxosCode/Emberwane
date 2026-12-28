# Comets · Phase C.1 — Historical catalog and astronomical positioning

**December 28, 2026 · Position study complete.** Choose an observation time and a terrestrial site within one of three historical apparitions. The calculated head moves against the stars, and the illustrated tails rotate with the projected anti-solar direction. Changing location updates the topocentric geometry and sky.

**Fixed Hybrid** identifies the Phase B illustration used throughout each apparition. Tail shape, angular extent, central concentration, plasma detail and source brightness stay fixed. Local light, terrain and cloud cover still affect what appears. These images cannot establish historical brightness, detectability or the measured length of a tail. The [C.2.1 study](comet-activity.md) adds an evolving model alongside this reference.

## Start a study

Run `npm run study:comets:live` from the project root and open `http://127.0.0.1:5197/?phase=c1` for Fixed Hybrid. This C.1 link opens Hale-Bopp in California at 03:28 UTC on March 30, 1997, paused at a 32° vertical field. The viewer uses a locally built snapshot. Restart the command after editing a study file. Control+C stops it.

| Comet                 | Supported UTC dates, inclusive | Fixed model | Perihelion UTC | Closest to Earth UTC |
| --------------------- | ------------------------------ | ----------- | -------------- | -------------------- |
| Hale-Bopp · C/1995 O1 | Jan 1 – Jun 30, 1997           | H1          | Apr 1, 03:11   | Mar 22, 11:59        |
| McNaught · C/2006 P1  | Dec 1, 2006 – Mar 31, 2007     | M2          | Jan 12, 19:09  | Jan 15, 11:13        |
| NEOWISE · C/2020 F3   | Jun 1 – Sep 30, 2020           | N4          | Jul 3, 16:16   | Jul 23, 01:05        |

These dates define 424 days of position data. Each interval begins at midnight and includes the final day through 23:59:59.999. Encounter times are geometric minima rounded to the nearest minute. The instant of closest Earth approach refers to the center of Earth. Neither landmark guarantees favorable local viewing.

- **Choose the comet** at upper left. Each opens a representative observation with its own original site and framing. The **Phase B** link opens the corresponding original [A/B/C comparison](comet-prototypes.md) in another tab at its reference site and date.
- **Choose the clock** to set a UTC date and time to the second. Invalid input leaves the sky intact. Apply pauses. Cancel or Escape resumes a previously playing sky. All times use UTC regardless of browser time zone.
- **Step** a day with −1d / +1d or the bracket keys. Week steps are also available under **Jump**. These preserve the UTC time of day and stop at the first or last available day. J / L step a minute, Shift adds steps of ten minutes. Home and End on the sky seek to the limits. The scrubber switches between **All dates** and **2 hours**.
- **Jump** to a physical encounter or a [Phase A reference time](comets.md#historical-geometry). Jump changes time only. Use **Location** to select a reference site or enter a latitude, east-positive longitude and WGS 84 elevation in meters. Apply pauses at the displayed UTC and retains the current zoom, terrain, lighting and weather.
- **Follow** or T tracks the head. The default camera stays fixed. Follow updates azimuth below the horizon while holding elevation at zero so a surviving tail can remain in frame. Turning manually releases Follow. Zooming keeps it. F centers once above the horizon. Use H for the unobstructed sky and ? for the study guide.
- **Play** at 1×, 10×, 60×, 600× or 3,600×. At the highest speed a day takes 24 seconds. Playback stops at the end of the catalog interval. Play there restarts at the beginning. R replays up to 15 seconds of viewing at the selected rate and restores the previous playback state.
- **Sky** reports airless angles, topocentric apparent equatorial coordinates in ICRF axes, distances, phase, solar elongation, projected anti-solar angle and motion against the stars. Position angles increase east from celestial north. The direction of the projected Sun-to-comet radius is an orientation reference. It is distinct from the measured direction of a particular dust stream.

### Three observations to try

Use these queries at the local root. The historical links reuse the original observer, clock and framing. The same Hybrid model stays active for all dates of that comet.

| Query                       | Comparison                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `?phase=c1&comet=hale-bopp` | Step a week with a fixed camera and return. Repeat with Follow on. Compare the background stars and head altitude.                                                        |
| `?phase=c1&scene=N2`        | Open Sky and step two successive days at 03:30 UTC in Duluth. The anti-solar angle passes from approximately 349° through 356° to 3° without reversing direction.         |
| `?phase=c1&scene=M3`        | Start at Paranal at 00:10 UTC on January 18, 2007. Play at 600× or jump to M4. The head sets, and dust remains above the horizon. Try the same instant from The Entrance. |

Use `?phase=b` to open the original study. Old `?scene=M3` links still select Phase B. The standalone Phase A book is unchanged. No study controls are added to the main app. The research viewer neither reads nor writes personal scenarios.

## Astronomical model

The [catalog](../src/astronomy/comets/catalog.ts) identifies apparitions separately from the study models. Each entry carries a designation, aliases, record number, source solution, scientific revision, encounters and explicit bounds. The [pure query](../src/astronomy/comets/index.ts) takes the same snapshot as [planetsAt](planets.md#astronomy). An out-of-range instant returns no comet. A below-horizon head still has a position. The model never consults the camera, the selected shower, playback speed or elapsed frame history.

The [six-hour tracks](../src/astronomy/comets/data/tracks.ts) contain airless apparent geocentric vectors in equatorial ICRF axes, with light travel, deflection and aberration already included in the directions. [Centered cubic interpolation](../src/astronomy/comets/trajectory.ts) operates on Cartesian components in kilometers. Signed differences unwrap the position angles. A guard day on either side supplies endpoint slopes without extending the advertised interval.

Subtract the site's inertial position once and rotate through Emberwane's [shared astronomical frame](astronomy.md). The site correction treats the geocentric apparent vector as a finite-distance target. It approximates the small observer-dependent corrections to aberration and light time. The shared frame uses UTC for UT1 and omits polar motion and atmospheric refraction. Angular motion uses a one-minute centered difference with site rotation, shortened near the boundaries.

The geocentric phase angle and position angle reconstruct the direction away from the Sun. Project that vector onto the local tangent plane to account for the change of observer. The returned east, north, up tangent avoids a rotation through a full circle as a position angle crosses north. The catalog retains the projected negative heliocentric velocity angle as a geocentric reference for future dust work. The renderer uses the projected radius for orientation. The site changes the projection without regenerating the dust.

## Data and reproduction

Credit NASA/JPL Solar System Dynamics, [Horizons](https://ssd.jpl.nasa.gov/horizons/), API 1.2, DE441, retrieved December 28, 2026. The [preparation tool](../tools/visual/comets/prepare.py) pins Hale-Bopp JPL#226, McNaught JPL#27 and NEOWISE JPL#31. It validates source identifiers, coordinate conventions, site, UTC rows and response format. The 18 original responses stay in a local cache outside Git. Only derived numerical values and source information enter this research branch. Recheck source terms and attribution before production distribution.

The [Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html) defines observer quantities 45, 19, 20, 23, 24 and 27. Quantity 4 adds an independent local direction for the test sites. Six short geometric vector tables use the zero crossing of position dotted with velocity to locate perihelion and Earth approach. Those physical encounters can differ slightly from the minima of light-time-delayed apparent ranges.

The runtime requires no external service. With Python 3.9 or later and the archived cache, verify the generated files offline.

```sh
python3 tools/visual/comets/prepare.py --cache /path/to/raw --compare-strides
npm test -- tools/visual/comets --silent=false --reporter=verbose
npm run review:comets
```

The last command requires the local viewer and Playwright Chromium. It runs the [dust](comet-dust.md) and [activity](comet-activity.md) reviews before the [historical position review](../tools/visual/comets/reviewHistory.ts) and Phase B comparison. It writes to a fresh ignored evidence folder. Use `-- --url http://127.0.0.1:5197/ --out <new-directory>` for custom locations.

For an intentional data refresh, use a new cache directory and add `--fetch` to retrieve missing tables. Follow the [JPL service policy](https://ssd-api.jpl.nasa.gov/doc/index.php) and [API specification](https://ssd-api.jpl.nasa.gov/doc/horizons.html). Requests are sequential. The tool stops on a source mismatch. Review changes before explicitly using `--write` to replace the tracked samples and site fixtures. Neither command is part of ordinary application startup or builds.

## Verification

The three-hour source series contains 3,443 rows including guard days. The fixed six-hour choice retains 1,723 knots. These are the largest interpolation discrepancies at withheld geocentric samples across the three comets.

| Interval | Withheld samples | Head separation | Earth range | Anti-solar angle |
| -------- | ---------------: | --------------: | ----------: | ---------------: |
| 12 hours |            2,544 |          1.705″ |   890.86 km |         0.09151° |
| 6 hours  |            1,696 |          0.047″ |    27.07 km |         0.00544° |

The [87 site fixtures](../tools/visual/comets/fixtures/observers.ts) from Chicago, Cape Town and Tromsø use separate observer queries between knots. Maximum measured local head separation was 0.00201° or about 7.2 arcseconds, inside the one-arcminute target. The largest projected anti-solar angle discrepancy was 0.00202°. These comparisons check interpolation and local projection against the same underlying orbital solutions. They cannot establish historical photometry or absolute orbital uncertainty.

The [position checks](../tools/visual/comets/position.test.ts) also cover the ten original sightlines, overhead transit, celestial north, both poles, date limits, site changes and fractional UTC replay. Browser checks cover the original comparisons, both timeline scales, input correction, stepping, site relocation, accelerated replay and tracking through setting. Physical devices and sustained performance await later qualification.

The local engineering check passed 2,170 tests across 318 files, including 65 comet tests, plus strict types, formatting, lint, license verification and production build. The existing Vite entry-size warning remains. All 80 production files matched the M9 P5 inventory. All 40 original Phase B sky-only and A/B/C captures matched the previous local Chromium run byte for byte.

The Chromium viewer review included the Paranal M3 link, fixed framing, the M4 horizon, custom coordinates and 3,600× replay. Playwright WebKit passed the timeline checks at desktop and phone widths after correcting native selector height. Playwright Firefox completed a narrower layout and navigation check and logged a browser microtask scheduling warning. None of these runs used physical phones.
