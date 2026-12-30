# Comets · Phase A — Scientific research and artistic direction

**December 28, 2026 · Direction reviewed. See the [Phase B interactive viewer](comet-prototypes.md).** [M14](history/roadmap.md#14-comets) follows the M9 retrospective on the local branch `codex/m14-comets`, based on `2e8bde8`. This study covers three historical apparitions. It supplies static visual targets, observing evidence and a test for later rendering techniques. The [Phase E guide](comet-observation.md) covers the subsequent integration in the main sky.

## Review the plates

With the project’s locked dependencies and Playwright Chromium already installed, run the following from the project root.

```sh
npm run study:comets
```

Open `release-evidence/comet-study/Comets.html` directly. The book embeds all 16 illustrations. It needs no server or network. External observation links require a connection. The command also writes the individual 1600 × 1000 WebP plates and `sightlines.json`. Pass `-- --out <directory>` to use a separate destination. The [builder](../tools/visual/comets/build.ts) uses the checked-in samples and stars with a disposable offline browser. Generated plates stay outside Git and the application build.

1. Choose **72° · Wide** and leave **Locate heads** off. Which comet would you notice unaided on the screen? The wide plate uses the ordinary [opening field](../src/observer/view.ts). The illustrations suggest an experience rather than a calibrated visual detection threshold.
2. Choose **32° · Study** to compare three silhouettes at the same scale. Try identifying the comets by shape alone. **12° · Detail** reframes the same instants around the inner tails. Faint structure may be easier to follow at this scale. A long tail can leave the frame. Select a plate to enlarge it and use Escape to return.
3. Compare N3 with N4 and M3 with M4. Look for gradual loss of the faint edge and the parts of the fan that remain above the skyline. The notes under each pair distinguish observer reports from artistic decisions.
4. In **Field notes**, compare the head’s location, the Sun’s altitude and the viewing geometry. The scale bar in the comparison refers to the center of each rectilinear frame. Angles stretch toward its edges.

**Adopted for the prototype comparison.** Judge discoverability at the usual wide field and use photographs to guide structure at higher magnification. Preserve a dense central brightening, a softer surrounding coma and uneven fading into the background. A faint, hard-to-find NEOWISE and an immediately striking McNaught should both be possible within the same visual treatment. Keep the reviewed plates as controls throughout Phase B.

## Reference observations and artistic choices

### NEOWISE · C/2020 F3 · July 2020

**The question is how far the eye can follow a fading plume.** On July 7 Bob King estimated a roughly 1.5° feature unaided, extending to about 3° in 10×50 binoculars. His July 14 account describes a 10° dust tail around 3° wide toward the end, seen from a dark site. His July 12 Duluth photograph has a stated time. The other two estimates do not fix our precise sites or instants. The date, geometry and sky changed between the reports. [Dawn observation](https://skyandtelescope.org/astronomy-news/comet-neowise-delights-at-dawn/) · [Evening observation and photographs](https://skyandtelescope.org/astronomy-news/observing-news/comet-neowise-dazzles-at-dusk/)

Use a pale, soft-edged plume, unequal brightness on its two sides and a subdued cooler branch. The two curved bands identified in the dust are distinct from the ion tail. Keep the subtler dust separation as a detail cue. A tracked composite shows much longer structures than a typical visual estimate. Keep sodium out of the ordinary silhouette. [Afghan et al. · Dust and sodium tails](https://iopscience.iop.org/article/10.3847/PSJ/ad856b/meta) · [NASA · The Long Tails of Comet NEOWISE](https://science.nasa.gov/image-article/apod-2020-july-16-the-long-tails-of-comet-neowise/)

- **N1** is a dawn approximation. **N2** uses July 12, 22:30 local daylight time at Duluth, equivalent to July 13, 03:30 UTC. **N4** is two evenings later at the same clock time and site. Check movement against the stars.
- **N3 → N4** holds the camera still over 45 minutes as the head sinks and twilight deepens. The two drawings use the same nominal tail extent and different contrast. A later controlled comparison should also freeze the comet itself and vary just the background.

### Hale-Bopp · C/1995 O1 · March and April 1997

**The question is whether two materials remain legible.** The March 30.86 UT record by GRA04 reports two approximately 13° tails in thin cloud, with position angles 348° for dust and 14° for gas. They are 26° apart across north. A separate binocular observation gives a 25 arcminute coma. The observing method matters. [International Comet Quarterly, April 1997, printed pp. 93, 98 and 129](https://ntrs.nasa.gov/api/citations/19980018179/downloads/19980018179.pdf#page=49)

Use a compact concentration, warm ivory dust sweeping outward and a finer, less luminous blue branch. Let a dark wedge separate them. At closer scale, vary the width and intensity of the ion strands along their length. A ten-minute guided photograph is a morphology reference. Preserve subtle color in the ordinary view. [NASA · Hale-Bopp, the Great Comet of 1997](https://science.nasa.gov/image-article/apod-2022-april-8-hale-bopp-the-great-comet-of-1997/)

**H1 → H2** uses the UTC timestamps of Greg Lyzenga’s guided California exposures near the Kelso dunes and east of Twentynine Palms. The coordinates approximate those sites. They differ from the visual report above. The camera bearing is fixed across the pair, but the sites and exposures differ. The illustrated tails take their relative shape from the visual reports. They do not reproduce a measured position angle at each camera location. [Lyzenga’s original plate log](https://www.physics.hmc.edu/faculty/lyzenga/lyzenga_files/halebopp.html)

### McNaught · C/2006 P1 · January 2007

**The question is whether a tail can remain convincing without a visible head.** At The Entrance, Australia, David Seargent described a curved tail of about 10° on January 18. On the next evening he traced at least 30° along a dramatic bend. The traced distance differs from a straight angular separation. The reports use fractional UT days. M1 and M2 are nearby rounded times. [Observation log · SEA](https://www.shopplaza.nl/astro/cometobs/06P1OBS.HTM) · [Observer key](https://www.shopplaza.nl/astro/cometobs/KEYOBS.HTM)

Use an asymmetric fan with a bright curved edge and irregular striae separated by darker lanes. Keep the ends diffuse. A uniformly striped or rapidly fluttering fan would suggest an aurora. The varying bands are an illustration of observed structure. Their detailed formation is outside this study. [NASA · McNaught’s dust structure](https://science.nasa.gov/svs/insights-on-comet-tails-are-blowing-in-the-solar-wind/)

**M3 → M4 is the defining test.** ESO published a pair from Paranal on the local evening of January 17. Our two UTC samples bracket geometric setting on January 18, with the same camera. The photographs establish the sequence. Their captions supply no exact exposure times. At M4 the head is 1.63° below the ideal horizon. A renderer that drops the whole object on the head’s visibility would lose the remaining fan. [ESO · Head visible](https://www.eso.org/public/images/eso0705g/) · [ESO · After setting](https://www.eso.org/public/images/eso0705f/)

## What the simulation should preserve

| Quantity               | Source and interpretation                                                                                                                                                              | Design consequence                                                                                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Apparent head position | A dated orbit and topocentric direction, with the observation site and UTC specified.                                                                                                  | Evaluate in the existing astronomical frame independently of camera direction or playback history. A dated record needs a stated coverage window.                                                                        |
| Coma                   | Dust and gas surround a much smaller nucleus. Visual observers report magnitude, angular diameter and degree of central concentration separately.                                      | Treat the bright center as the unresolved inner coma. Preserve size and concentration through zoom. Avoid a solid disk or a uniformly bright halo.                                                                       |
| Dust                   | Emission history, viewing geometry, gravity and radiation pressure shape the projected distribution. Particles with different ratios of radiation force to gravity separate over time. | Compare a lightweight approximation with a reference built from several release times and grain responses. Allow curvature and unequal edges. A path drawn backward from the head’s velocity would miss these behaviors. |
| Plasma                 | Solar wind carries ions generally away from the Sun. The projected anti-solar direction is a reference. Knots and streamers may depart from it.                                        | Keep the ion branch distinct from dust, even where they project nearly together. Preserve a quiet 1× view. Use time compression to examine longer evolution.                                                             |
| Local visibility       | The light spreads across a large area. Two comae with equal integrated light and diameters in a 1:2 ratio differ by a factor of four in mean surface brightness for similar profiles.  | Let local contrast determine how much of the tail can be distinguished. Check individual directions against the terrain, atmosphere and cloud field. A single stellar magnitude cutoff is inadequate.                    |

Sources for this interpretation include [NASA’s comet overview](https://science.nasa.gov/solar-system/comets/facts/), [the BAA visual observing guide](https://britastro.org/2018/the-visual-observation-of-comets), [Moreno’s COMTAILS study](https://www.aanda.org/articles/aa/pdf/2025/03/aa53458-24.pdf) and [NASA’s ion-tail sequence](https://science.nasa.gov/svs/comet-vs-sun/). A comet can even show an apparent sunward dust feature because of projection. [Lulin provides an example](https://science.nasa.gov/image-article/apod-2009-february-7-comet-lulin-tails/).

### Brightness needs its own evidence

The N1 query returns a Horizons total magnitude estimate of about +6.03. King estimated about +1.4 that dawn. The circumstances and estimation methods differ. This discrepancy is a reason to seek dated visual estimates before assigning historical brightness. A global offset inferred from this one comparison would be unjustified. Use the [JPL magnitude model](https://ssd.jpl.nasa.gov/horizons/manual.html) as a labeled estimate only when its applicability is clear. Show uncertainty or leave the number unavailable otherwise.

Separate the reported visual extent, the full modeled distribution and what remains visible in a particular sky. Even the plate colors and inner widths are art choices. At 1280 × 800, near the optical axis at 72° vertical, 1.5° spans about 14 CSS pixels and 25 arcminutes spans about four pixels. A stable small core and smooth fades are more important there than fine structure. Zoom should reveal structure without switching to a different comet.

## Historical geometry

The [ten fixed samples](../tools/visual/comets/reference.ts) were taken from NASA/JPL Solar System Dynamics Horizons observer tables on December 28, 2026. Bearings run clockwise from north. Altitudes are airless, relative to a geometric horizon. The Sun altitude comes from Emberwane. PA is Horizons `PsAng` in the sky plane, increasing eastward from celestial north. It is neither a screen rotation nor a measured dust position angle.

| Plate | Approximate site         | UTC              | Head azimuth | Head altitude | Sun altitude |       PA |
| ----- | ------------------------ | ---------------- | -----------: | ------------: | -----------: | -------: |
| N1    | Duluth, Minnesota        | 2020-07-07 09:00 |       41.50° |         6.49° |      −11.17° | 316.744° |
| N2    | Duluth                   | 2020-07-13 03:30 |      334.82° |         6.93° |      −12.09° | 348.972° |
| N3    | Duluth                   | 2020-07-15 02:45 |      325.18° |        14.61° |       −7.05° |   2.755° |
| N4    | Duluth                   | 2020-07-15 03:30 |      331.87° |        10.65° |      −12.34° |   2.985° |
| H1    | Kelso Dunes, California  | 1997-03-30 03:28 |      313.69° |        16.94° |      −18.08° |  20.368° |
| H2    | East of Twentynine Palms | 1997-04-06 03:48 |      309.83° |        17.04° |      −20.82° |  35.841° |
| M1    | The Entrance, NSW        | 2007-01-18 09:50 |      231.33° |         4.82° |       −8.91° | 153.784° |
| M2    | The Entrance             | 2007-01-19 10:20 |      225.54° |         1.77° |      −14.17° | 157.598° |
| M3    | Paranal, Chile           | 2007-01-18 00:10 |      234.78° |         3.80° |       −7.91° | 151.843° |
| M4    | Paranal                  | 2007-01-18 00:40 |      231.68° |        −1.63° |      −13.88° | 151.951° |

### Reproduce or update a sample

Use the [Horizons API instructions](https://ssd-api.jpl.nasa.gov/doc/horizons.html) and [observer quantity definitions](https://ssd.jpl.nasa.gov/horizons/manual.html). The six source queries used `format=json`, `COMMAND='DES=<designation>;'`, `OBJ_DATA='YES'`, `MAKE_EPHEM='YES'`, `EPHEM_TYPE='OBSERVER'`, `CENTER='coord@399'`, `COORD_TYPE='GEODETIC'`, `APPARENT='AIRLESS'`, `QUANTITIES='1,2,4,9,19,20,23,24,25,27'`, `CAL_FORMAT='CAL'`, `ANG_FORMAT='DEG'`, `CSV_FORMAT='YES'` and `EXTRA_PREC='YES'`. Inputs below are longitude east, latitude north and elevation in **kilometers**. The project stores elevation in **meters**. The responses identify DE441, with the following comet solutions.

| Rows  | Designation · record · solution | SITE_COORD            | START_TIME → STOP_TIME, UTC         | STEP_SIZE |
| ----- | ------------------------------- | --------------------- | ----------------------------------- | --------- |
| N1    | C/2020 F3 · 90004603 · JPL#31   | −92.10, 46.78, 0.200  | 2020-07-07 08:45 → 2020-07-07 10:15 | 15 m      |
| N2–N4 | C/2020 F3 · 90004603 · JPL#31   | −92.10, 46.78, 0.200  | 2020-07-13 03:30 → 2020-07-15 05:00 | 15 m      |
| H1    | C/1995 O1 · 90002260 · JPL#226  | −115.71, 34.89, 0.800 | 1997-03-30 02:28 → 1997-03-30 04:28 | 15 m      |
| H2    | C/1995 O1 · 90002260 · JPL#226  | −115.8, 34.13, 0.650  | 1997-04-06 02:48 → 1997-04-06 04:48 | 15 m      |
| M1–M2 | C/2006 P1 · 90003693 · JPL#27   | 151.50, −33.34, 0.010 | 2007-01-18 09:30 → 2007-01-19 11:30 | 10 m      |
| M3–M4 | C/2006 P1 · 90003693 · JPL#27   | −70.40, −24.63, 2.635 | 2007-01-17 23:20 → 2007-01-18 01:30 | 5 m       |

Retain the solution identifier when comparing later responses. Round selected numerical fields to at most six decimal places. The angular samples are already topocentric. Do not subtract the site twice or precess apparent right ascension and declination again. These sparse samples cannot interpolate an orbit or predict brightness for other sites. For future catalog work, evaluate a dated, locally packaged trajectory against independent observer tables at other dates and sites. Follow [JPL’s service policy](https://ssd-api.jpl.nasa.gov/doc/index.php) and the project’s [attribution review](../INSTALL-LICENSING.md#attribution-evidence). No live requests belong in the app.

The [geometry checks](../tools/visual/comets/geometry.test.ts) use the project’s sidereal time to turn the apparent equatorial values into horizontal coordinates. The maximum discrepancy against the ten corresponding Horizons rows was below 0.001° on each axis. Comparing the Emberwane Sun direction with Horizons gave less than 0.004° difference in elongation and 0.03° in projected anti-solar direction. These checks validate coordinate conventions. Both comet coordinate pairs come from the same ephemeris.

The [original illustrations](../tools/visual/comets/drawing.ts) use a hand-designed angular light profile evaluated over camera directions. Background stars use the existing [HYG 4.1 subset and credits](catalog.md) projected at the selected time. The silhouettes, twilight gradients, texture and contrast are illustrative. They omit actual local terrain, historical weather, planets, lunar illumination and the production optical model. No reference photograph is copied into the book.

## Observation interaction brief

Comets belong alongside stars and planets. The following are requirements for later phases. No comet controls ship in Phase A.

- **Choose a night.** A supported comet appears automatically at the chosen site and UTC when conditions allow. A dated record needs bounds, a common name and an unambiguous designation. Outside coverage, Find should explain the date range, separately from a computed below-horizon or poor-contrast result.
- **Find or identify.** Follow [existing star navigation](sky-navigation.md#identify-find-and-frame). Click or tap the visible head, use Find by common name or designation, or identify the center by keyboard. A visible tail should be discoverable even with a hidden head. A faint fan should never swallow ordinary star clicks. Use the existing crowded-field choice for ambiguous hits and retain meteor-head priority.
- **Focus deliberately.** Selecting opens the object card without moving the sky. Center points once, preserves zoom and supports Return to previous view. Indicate partial visibility when a tail survives. With the head below the horizon, explain why Center is unavailable and consider framing the visible tail. Never silently change the date, site or tracking behavior.
- **Explain what is visible.** Start with name, designation, direction, visibility and the main limiting condition. Include the selected object in Current view. Put coordinates, constellation, Earth and Sun distances, elongation, perihelion and dated brightness evidence in Details. Label observed, calculated and illustrated values separately. Avoid an unsupported detection percentage.
- **Offer a visit.** A dated example can park the visitor’s work. A separate action can propose an observing date in Observation settings while retaining their site, with the existing explicit restart and cancel rules. Favor a useful local viewing window over simply jumping to perihelion. Keep the calendar, orbital editing, fictional comets and appearance sliders outside this feature.

## Handoff to Phase B

The [Phase B study](comet-prototypes.md) carries forward the following review criteria. Use the same reference moments and three matched fields across candidate techniques. Start from the normal sky before enabling annotations. Compare a simple analytical tail, a projected dust distribution and a hybrid under identical conditions. The subsequent review selected the Hybrid approach for [Phase C.1](comet-catalog.md).

| Test                               | What would justify carrying a technique forward                                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1 and N4 at 72°                   | The head is stable during a slow pan. The faint plume can recede into twilight without a hard edge, artificial streak or blinking point.                                                                                                                |
| H1 and H2 at 32° and 12°           | A dark separation survives between two different materials. Restrained color, soft boundaries and fine variation remain legible without an oversized nucleus.                                                                                           |
| M3 and M4                          | The head sets without hiding visible dust. Crop the head offscreen as an independent test. At the same instant the tail remains fixed against the stars when the camera pans across north.                                                              |
| Same instant, different foreground | Put the same view behind a ridge, a moving cloud and a gap. Vary the background independently. Direct extinction must be applied once. The current comet must never disappear solely because its center sample was hidden.                              |
| Time and display                   | Direct seek, rewind and continuous playback agree at the same instant. Test gentle 1× motion separately from night-to-night changes. Vary quality without moving the head or changing readings. Check 390 × 844 and desktop at the same vertical field. |

Keep the study’s preferred early frames for side-by-side review. Compare visual results before choosing a performance compromise. Later phases own continuous positioning, production integration, object selection and historical qualification.

## Phase A verification

On December 28, 2026, the ten sampled rows matched the six cached Horizons responses at the stored precision. The default study command reproduced the book and its geometry byte for byte on the same Mac. Future browser versions may encode images differently.

- Opened the standalone file offline in Playwright Chromium 160, Firefox 162 and WebKit 27.2. Each loaded 16 distinct illustrations, switched the three scales, showed head markers, enlarged a plate and returned keyboard focus on Escape. Checked widths from 320 to 1420 CSS pixels, including short landscape. No external requests or page errors were observed. These were desktop browser engines.
- The 13 new geometry cases passed. The project engineering check passed 2,118 unit tests, lint, formatting, license verification, strict types and production build. All 80 built application files matched the previous P5 inventory. The existing Vite entry-size warning remains.
- Phase A covers static illustrations. Its checks exclude animation, device performance, historical photometric accuracy and in-app comet interactions.
