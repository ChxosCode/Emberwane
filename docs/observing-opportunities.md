# Observing opportunities

**O1 · Astronomical discovery and opportunity generation** is implemented in a local study. The opening times come from Emberwane’s sky model. The ordinary application and the testing site retain the [R1–R3 experience](realignment-retrospective.md). **O2 · Discovery experience and integration** will bring the selected L · Unified Guide to Explore.

## Review the generated skies

Run `npm run study:opportunities` and open `http://127.0.0.1:5198/`. Run `npm run study:opportunities -- --port 5298` to change the port. Restart the command after editing the study. It serves a standalone Vite build in memory on loopback.

1. **Chicago demo** selects the night containing 21:00 CDT on 18 May 2026. Compare the crescent Moon and Venus in Wide and Narrow. The search recommends 20:45, within a sampled window from 20:33 to 21:52. The selected clock identifies the observing night. Each result has its own opening.
2. Select **Milky Way before dawn**. Replay follows the southern sky from 02:58 to 04:28 on 19 May. At 600× the interval takes nine seconds. The study holds the end frame for comparison. Opening returns to the first frame.
3. In the same Chicago search choose **Scattered** clouds and **Mountain Valley**. Try **Moon and planets** to isolate the earlier pair. Inspect the visibility note and compare with clear Open Sky. The first cloud render can take several seconds to prepare.
4. Use **Upcoming 30 nights** for a Venus–Jupiter encounter or **Next 12 months** with **Meteors** for the two showers. Watch at 1× to sample the natural stream. A recommended window promises no individual crossing.
5. Try **Around the world** with **Geography** for a midnight Sun and polar night. Compare the summer and winter tracks in portrait. **Comets** here opens the three dated apparitions at their example sites. **Highlights** with Comets searches at the selected site instead.
6. Choose **Sample another** to review a repeatable sequence from the current result set. This is a diagnostic for variety. The concealed Surprise me experience belongs to O2.

The [viewer](../tools/visual/opportunities/Viewer.vue) exercises real scenario activation, camera projection, terrain, clouds and astronomical rendering. Its review controls and numerical diagnostics are development tools. It does not open the Library, save a site preference, or read or replace the observer’s private session. Reviewing suggestions requires no new data service, account or location permission.

## Search contract

Use [createDiscovery](../src/opportunities/client.ts) on demand. A request supplies an observer site, place name, time zone, simulated UTC instant and horizon. Optional inputs include a family, result limit, viewport and reserved pixels, local conditions, landscape mask and layer switches. The [types](../src/opportunities/types.ts) describe the serializable boundary. The review viewer offers 18 sample sites. The engine accepts arbitrary valid observer coordinates.

The clock, camera, terrain arrays and saved observations are caller-owned. Only the worker receives a copy for a search. A newer request, AbortSignal or disposal cancels a pending search. The client terminates the worker, ignores late replies, and caches up to four completed searches keyed by exact inputs and immutable terrain identity. The ordinary app has no discovery startup or frame-loop work.

| Horizon          | Coverage                                                                                                                                                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Selected night   | Local noon through the following local noon. The hours after midnight belong to the previous evening.                                                                                                                                     |
| Recent           | Seven preceding local observing dates.                                                                                                                                                                                                    |
| Upcoming         | Thirty following local observing dates.                                                                                                                                                                                                   |
| Year             | Rolling twelve calendar months starting at the next local noon. Clamp a missing leap-day anniversary to February 28.                                                                                                                      |
| Around the world | Evaluate [seasonal sample dates](../src/opportunities/sites.ts) at curated destinations in the selected local year, plus separately identified historical comet visits. Calculated travel uses favorable natural conditions and Open Sky. |
| Highlights       | Selective searches at the chosen site around seven historical or future planetary dates between 1969 and 2099, plus the three supported comet apparitions. A site can have no match.                                                      |

The [calendar](../src/opportunities/calendar.ts) resolves time-zone changes and skipped dates before converting to UTC. The supported span is 1900–2100 inclusive. Search bounds are half-open. Reported viewing windows contain the first and last qualifying **samples**, not precise event contacts. A transition’s interval describes the replay itself. Its end can deliberately show a washed-out sky. UTC remains authoritative when labels cross midnight or repeat during a clock change.

## What earns a recommendation

The [search](../src/opportunities/search.ts) evaluates Emberwane’s existing [observer-relative sky](../src/astronomy/observation.ts). It groups consecutive samples by subject, keeps a bounded shortlist and refines it in both directions. The coarse step is five minutes for one night, fifteen for the nearby horizons and thirty for the year and worldwide seasons. Selected planetary highlights use ten minutes. Local refinements use two or five minutes and test the edges at one minute. The search omits ordinary windows shorter than five minutes. These are product heuristics. A short, low or marginal event can be missed.

| Family                 | What the calculation checks                                                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moon and planet        | A recognizable lit disk, apparent separation, lunar limb clearance, solar altitude and the planet’s local contrast.                                                                                       |
| Planetary grouping     | Two or three distinct bright points, evaluating the weakest sightline. Near blends and apparent lunar overlaps are excluded.                                                                              |
| Moonless darkness      | The geometric Sun below −18° and the upper lunar limb below the astronomical horizon.                                                                                                                     |
| Milky Way              | Elevation of the Galactic center and directional sky brightness. Offer a dawn sequence when the light changes in time.                                                                                    |
| Meteors                | Positive physical stream activity above the viewing threshold, local radiant altitude and a dark field offset from the radiant. The generator and seed stay untouched.                                    |
| Comets                 | Dated track, activity, extinction and coma contrast. Reuse [the existing local search](comet-observation.md#two-ways-to-visit-a-comet) for highlights and the reviewed comet cameras for worldwide dates. |
| Twilight               | Morning or evening solar depression and the horizon glow.                                                                                                                                                 |
| Moonlight              | Lunar phase and elevation in a sufficiently dark sky, with a rising sequence when the Moon climbs appreciably.                                                                                            |
| Astronomical geography | Solar extrema and a sampled 24-hour cycle at high latitudes, with clearance from the horizon. Avoid the [extreme polar bearing limitation](milestone-14-retrospective.md#what-remains-open).              |
| Stars                  | Recognizable patterns with every named anchor above the elevation and contrast thresholds. Twenty-one [catalog](catalog.md) anchors cover six patterns.                                                   |

Local candidates use clear, dark-rural reference conditions with natural solar and lunar illumination. [Configured visibility](../src/opportunities/visibility.ts) evaluates the proposed directions separately with the chosen atmosphere, light pollution, aurora, clouds, terrain and relevant layer switches. The viewer preserves the original weather epoch during local jumps. Foreground scenes are illustrative. Cloud checks concern simulated weather, never a forecast.

The [selector](../src/opportunities/selection.ts) favors viable views, duration and varied subjects. With room for multiple results it keeps the leading natural candidate and its warning when another direction is clearer. The internal score is a heuristic for review, never a probability. Surprise selection uses its own deterministic stream, supports a site restriction, avoids recent repeats when possible and excludes blocked views.

[Framing](../src/opportunities/framing.ts) fits the projected targets, including resolved disk margins, to the usable upright viewport. [Transition paths](../src/opportunities/track.ts) add four subsequent sightlines through the end frame. Changing aspect can reframe the same identity. A still window can survive when a complete accelerated shot cannot fit. The weather and terrain checks sample the opening and moving targets along these paths. They cannot account for every intervening gap, every meteor, the full extent of a diffuse field, or the entire tail of a comet.

## Verification and next decision

Run `npm test -- src/opportunities tools/visual/opportunities` for the focused contract tests. They include civil clock changes, polar and horizon cases, natural versus configured visibility, deterministic selection, supported comets, disk clearance, motion paths and worker cancellation. The viewer should also be reviewed visually at both aspect ratios. Automated browser previews do not establish physical-device performance.

**O2 · L — Unified Guide** keeps the featured recommendation in a stable position and shows the remaining moments below in Times or Photos. It will integrate direct worldwide visits, contextual suggestions, Surprise me, the collapsed visit bar, optional Watch actions and one-step restoration of the original observation. The study does not change those public workflows. A complete astronomical calendar, forecasting, new phenomena and a camera sequencer remain outside this work.
