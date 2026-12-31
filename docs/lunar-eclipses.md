# Lunar eclipses · Phase A

[Roadmap](roadmap.md) · [Celestial events](feature-backlog.md#celestial-events) · [Sun and Moon scale](apparent-scale.md)

**Status.** Three artistic prototypes are ready for review in a local research viewer. No treatment has been selected for production. Ordinary observations, Explore, saved files and the hosted app remain unchanged.

## Review the same Moon three ways

Run `npm run study:lunar` and open `http://127.0.0.1:5200/`. It starts paused in Chicago on March 14, 2025 at 01:58:48 CDT, the nearest whole second to calculated greatest eclipse. The opening uses Open Prairie, Enhanced scale and Atmospheric rendering.

1. Choose **Detail** or open `http://127.0.0.1:5200/?fov=2&split`. Drag the divider across the disk. The top selector chooses the left image. The treatment buttons choose the right one. Swap reverses them. All three share one observation, camera, weather field, time and environmental light.
2. Choose **Replay** to follow the complete event. The timeline shows the outer shading, umbral passage and totality as nested bands. Step to a contact with the arrows beside **Peak**, or choose any contact in **Readings**. Scrubbing pauses. Play resumes from the cursor. The 600× replay includes five minutes on each side and runs about 37 seconds for Chicago. It stops at the end. For a short totality, jump to its beginning and play at 10× or 60×.
3. Choose **Wide**, then **Without eclipse**. Look away from the Moon toward the fainter stars, horizon and grass. **Restore eclipse** brings back the shadow. This comparison removes the eclipse from the disk and the environment while preserving camera, clock, terrain, atmosphere and clouds. Pause for a fixed comparison.
4. Under **Sky**, compare Astronomical and Enhanced scale. Both use the same original lunar coordinates and agree at 10° and closer. Try clouds and Mountain Valley, then change local haze or sky brightness. These conditions affect the observer’s view independently of Earth’s shadow.
5. Open **March 3, 2026** from the eclipse menu. Use the globe to move from Chicago to Kelso Dunes, Tokyo and New York. Keep the same instant. In New York, step back from greatest eclipse to the beginning of totality. The Moon was above the level horizon earlier, but has set by maximum. Compare [NASA’s visibility account](https://science.nasa.gov/solar-system/moon/march-2026-total-lunar-eclipse-your-questions-answered/).

The event menu searches by **UTC year** from 1900 through 2100. A year result keeps the current site, even when the Moon is below the horizon. A study sky also chooses a suggested site. The globe offers precise latitude, longitude, elevation and UTC. Away from eclipses the viewer opens an ordinary six-hour comparison window, clipped at the supported date boundaries. Custom coordinates use UTC unless they match a listed destination. Site and time changes open paused. Presets describe the simulated environment, not the historical weather.

| Action                                            | Keys                      |
| ------------------------------------------------- | ------------------------- |
| Natural, Cinematic, Atmospheric                   | A, B, C                   |
| Split, switch eclipse on or off                   | W, Q                      |
| Wide, Moon (8°), Detail (2°)                      | 1, 2, 3                   |
| Enhanced scale, Follow Moon                       | E, F                      |
| Play or pause, replay, return to wide at maximum  | Space, R, 0               |
| Previous or next stage, step a second or a minute | [ and ], J/L, Shift + J/L |
| Pan, zoom                                         | Arrows, + and −           |
| Hide or restore controls, open help               | H, ?                      |

Drag to pan and release Follow. Pinch or scroll to zoom. Double-click to alternate between Detail and Wide. Tap the unobstructed sky to bring back hidden controls. Native form controls retain their own keys. The wide framing uses 72° on desktop and 94° for openings up to 840 CSS pixels wide to keep the horizon visible above compact controls. Links accept `event=YYYY-MM-DD`, `site`, `style`, `fov`, `scale=astronomical`, `split` and `left`. For example, compare Natural and Cinematic in July 2018 by opening `http://127.0.0.1:5200/?event=2018-07-27&fov=2&left=natural&style=cinematic&split`.

## Artistic questions

| Treatment       | Intended character                                                      | What could fail                                           |
| --------------- | ----------------------------------------------------------------------- | --------------------------------------------------------- |
| A · Natural     | Deep muted browns, subdued shadow, little recovered detail              | Does the Moon disappear on a dim or small screen?         |
| B · Cinematic   | Bright copper, amber edge, stronger recovery of surface texture         | Does the shadowed surface look self-luminous?             |
| C · Atmospheric | A darker interior, warm limb, subtle cooler edge and retained structure | Does the transition look too pronounced on entry or exit? |

Compare shape and timing against [NASA SVS’s March 2025 telescopic visualization](https://svs.gsfc.nasa.gov/5472/) and orientation and color differences against the [Tololo totality sequence](https://science.nasa.gov/image-article/apod-2025-march-15-tololo-totality/). The [Danjon brightness scale](https://eclipse.gsfc.nasa.gov/OH/OHres/Danjon.html) describes a large range of visible appearances. The three treatments are artistic interpretations of a common residual light estimate. They do not reproduce the actual aerosol loading, photographic exposure or perceived brightness of a particular historical eclipse. The viewer links to external references and uses Emberwane's existing lunar mosaic and sky assets.

### Nine study skies

| Greatest eclipse, UTC date | Suggested site | Purpose                                                           |
| -------------------------- | -------------- | ----------------------------------------------------------------- |
| March 14, 2025             | Chicago        | Main study, mapped Moon and high contrast with ordinary moonlight |
| March 3, 2026              | Chicago        | Dawn and changing visibility across sites                         |
| August 28, 2026            | Atacama        | Deep partial eclipse with a thin remaining sliver                 |
| March 25, 2024             | Kelso Dunes    | Penumbral shading with no umbral coverage                         |
| April 4, 2015              | Honolulu       | Grazing totality lasting under five minutes                       |
| July 27, 2018              | Johannesburg   | Deep, prolonged totality                                          |
| November 8, 2022           | Kelso Dunes    | Long passage and stellar visibility                               |
| September 7, 2025          | Tokyo          | Opposite side of Earth from Chicago, near dawn                    |
| December 31, 2028          | Tokyo          | New Year in local time                                            |

## What the model calculates

The installed Astronomy Engine finds candidates. The [study solver](../tools/visual/lunar/geometry.ts) uses Emberwane’s TT/UTC policy, the geocentric Moon, and an aberration-corrected direction away from the Sun. It minimizes transverse separation from the shadow axis and solves each contact separately. It follows [NASA’s Danjon shadow enlargement convention](https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html) with the traditional 959.63″ solar semidiameter at one astronomical unit and a 1,737.4 km lunar radius. This convention is specific to the eclipse calculation. The ordinary displayed Sun is unchanged.

The geocentric shadow is rotated into the local renderer frame. The [lunar shader](../tools/visual/lunar/shader.ts) evaluates the visible fraction of a finite solar disk across the mapped lunar sphere. Enhanced remaps its rays back to that sphere before shading. The unobscured fraction, residual color and lunar phase have different roles.

- **Geometric phase** describes the illuminated portion from Sun, Moon and observer geometry. The Moon remains near full throughout totality.
- **Umbral coverage** is the fraction of the projected lunar area inside the central shadow. Catalog magnitude measures immersion in diameters, so it cannot be read directly as area.
- **Remaining moonlight** estimates received light at the Moon relative to an uneclipsed Moon, before the observer's local extinction. Concentric rings integrate visible solar area plus a small radially varying refracted component across a uniform disk. This is an illustrative brightness model. It omits detailed refraction, global weather, solar limb darkening and lunar terrain relief.

The [study build](../tools/visual/lunar/plugin.ts) connects this factor to scattered sky light, the stellar threshold, cloud illumination, lunar glare and direct terrain lighting. Cloud transmission remains separate. It uses the renderer's existing whole-second astronomy snapshots. A close-up follows the renderer’s interpolated disk center between samples. Stage buttons jump to the first displayed second in the new phase. Contacts are global. Local horizon and terrain reports describe the center of the Moon and use the existing geometric altitude and illustrative landscape masks.

## Evidence and limits

Compared against the NASA Five Millennium Catalog of Lunar Eclipses by Fred Espenak and Jean Meeus. The reference spans [1801–1900](https://eclipse.gsfc.nasa.gov/LEcat5/LE1801-1900.html) for 1900, [1901–2000](https://eclipse.gsfc.nasa.gov/LEcat5/LE1901-2000.html) and [2001–2100](https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html). The comparison used numerical peak, type and duration records, with both peak predictions expressed on the dynamical time axis.

| Comparison                                    | Installed library alone |   Phase A |
| --------------------------------------------- | ----------------------: | --------: |
| Classifications matching NASA                 |               456 / 459 | 459 / 459 |
| Median absolute greatest-eclipse difference   |                  2.63 s |    2.63 s |
| Largest absolute greatest-eclipse difference  |                 14.30 s |   14.30 s |
| Median absolute penumbral duration difference |               0.743 min | 0.063 min |
| Median absolute umbral passage difference     |               0.704 min | 0.032 min |
| Median absolute totality duration difference  |               0.891 min | 0.043 min |
| Largest totality duration difference          |               8.120 min | 0.553 min |

The 459 events include 171 penumbral, 122 partial and 166 total eclipses. The three formerly disputed grazing cases (June 1900, March 1988 and September 2042) classify as penumbral. The April 2015 totality estimate is 4m 52s, versus 4m 43s in the catalog. The largest duration discrepancy of any kind is 1.96 minutes on the shallow July 18, 2027 penumbral event. Durations were compared only for phases present in both predictions. These figures do not establish the accuracy of every individual contact, civil-time prediction or historical color.

At Chicago maximum the illustrative residual is about 0.009% of ordinary moonlight. The viewer's modeled zenith changes from 18.10 to 21.70 mag/arcsec² and its stellar limit from 5.29 to 6.51 mag. These values use Emberwane's clear dark-sky settings. They are not a reconstruction of Chicago's actual light pollution.

### Repeating the checks

- `npm test -- tools/visual/lunar` exercises geometry, scene setup, dated visibility, shader integration and illumination.
- With the viewer running, `npm run check:lunar -- --replay --out release-evidence/lunar` visits all nine skies, records the three treatments, compares per-pixel split and full frames, and checks reference restoration, camera scale, clouds, local visibility, a custom UTC, compact controls and a complete replay. Omit `--replay` for the short pass. Both server and browser check accept `--port` after npm’s `--`.
- With local copies of the three linked NASA catalog tables, run `node tools/visual/lunar/compare.ts LE1801-1900.html LE1901-2000.html LE2001-2100.html`. The verifier also accepts a single JSON array with one row per event, ordered by TD peak, as `[peakTdMs, "N" | "P" | "T", penumbralMinutes, umbralMinutes, totalMinutes]`. Missing durations are zero. The reference tables do not ship in the viewer.

## Decision before Phase B

Review the three treatments at maximum, in a deep partial phase and in a wide landscape. Choose which brightness and edge treatment to carry forward. Production integration will need a compatibility decision for saved observations, a visibility and worker audit and performance qualification. Discovery in Explore and guided playback remain later work.
