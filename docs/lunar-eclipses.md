# Lunar eclipses

[Roadmap](roadmap.md) · [Celestial events](feature-backlog.md#celestial-events) · [Sun and Moon scale](apparent-scale.md)

**Phase C.1 · Local application.** [Try Chicago over Open Prairie](guides/observation.md#observe-a-lunar-eclipse) with **Explore → Eclipses → Highlights → Copper Moon over the prairie**. Choose **Visit** for the previewed instant or **Watch eclipse** for the passage. Phase B’s natural eclipses also occur during ordinary time travel. The [Phase A research viewer](#review-the-same-moon-three-ways) retains the original artistic comparisons. Publishing the application is a separate decision.

## Discovery and guided observation

**Explore → Eclipses** opens a collection within the [Unified Guide](observing-opportunities.md). **From here** starts at the held simulation instant. It searches ahead for the next passage above the local horizon, even beyond the five-year recommendation window. A deep partial high in a dark sky can earn the recommendation ahead of a total eclipse low at dawn. **Highlights** offers Chicago in March 2025, Johannesburg in July 2018, Honolulu in April 2015, New York in March 2026 and Atacama in August 2026.

Phase C.1 distinguishes a named local phase from the global classification. **Next eclipse** can return a glimpse of penumbral shading. **Next blood moon** and **next total eclipse** require some totality still ahead and above the local horizon. For Tokyo from January 2025, the March event only offers late outer shading. September is the next chance for totality. A search by date or year still includes March. Simulated obstructions keep their warnings and a blocked view cannot earn the next-visible or recommended badge.

**By year** groups the 459 events from 1900 through 2100 by the UTC year of greatest eclipse. A [catalog entry](../src/astronomy/lunarCatalog.ts) uses that UTC date as its identity. **Find** can also match a local date, eclipse type or “blood moon”. For example, greatest eclipse on December 31, 2028 UTC falls on January 1, 2029 in Tokyo. A hidden event stays available by date. **Other locations** compares up to three alternatives from a bounded set of destinations. **Same instant** preserves UTC across a change of site. Selecting the destination itself opens its recommended time.

The [worker](../src/opportunities/lunarDiscovery.ts) enumerates astronomical contacts directly. The ordinary guide’s coarse search cadence and five-minute window threshold do not apply. The [local calculation](../src/astronomy/lunarVisibility.ts) finds the intervals during which the Moon's center is at or above the geometric horizon, including separate intervals around a low culmination. The first displayed second in each new stage defines its clock boundary. Local duration uses the overlap with those same boundaries. Terrain, haze, sky brightness and simulated clouds are separate from these geometric times. The [opening](../src/opportunities/eclipseOpening.ts) can offer a clearer instant in the same stage and retain the original. Neither the ranking nor the illustrative horizon predicts real observing conditions.

Try New York on March 3, 2026. At about 06:11 EST the Moon’s center has roughly 13 minutes above the horizon. It sets around 06:24, before greatest eclipse at 06:33:46. The event is still a total lunar eclipse. The current stage, the Moon's geometric phase and local visibility answer different questions.

### Clock Tile

The [preview](../src/observer/eclipsePreview.ts) borrows the sky while the source observation is held. Scrubbing, choosing a photograph or zooming changes the preview. Closing it releases the preview session. Local visits retain configured conditions and weather timing. An older observation can preview and visit with updated eclipse lighting without rewriting its saved opening. If Moonlight is disabled, enabling it for the visit leaves accelerated playback for an explicit **Watch** action.

The guide remembers the requested close-up through a hidden stage or change of site and restores it when the Moon returns. **Best here** uses a single shortcut when already present in the photographic strip. A location whose best instant matches the selected time has one action. **Visible totality** uses the geometric horizon, independent of atmospheric clarity. A view containing the entire stage shows its duration once.

The [eclipse clock](../src/components/eclipse/EclipseClock.vue) combines the ordinary transport with a live lunar tile. Select the tile for a tracked close-up or a return to wide framing. The camera releases on a pan. **Follow Moon** restores tracking. **Photos** offers equally accessible moments independent of their duration. Expanding the clock adds the observing night, proportional eclipse interval and **Stages**. Hatching describes the geometric horizon. The [tile](../src/components/eclipse/lunarTile.ts) illustrates the shadow at the selected time and orientation. Consult the sky for weather, local contrast and terrain.

[Guided playback](../src/observer/lunarVisit.ts) has its own start and end, separate from the recommended instant. It normally runs at 600× with up to five minutes of context on either side. When the observable part of totality would last under three seconds on screen, up to five simulated minutes slow to 60×. In Honolulu on April 4, 2015 the 4 min 52 s of totality take almost five seconds on screen. Seeking pauses. Play resumes, Replay restarts and completing the sequence returns to 1×. **Slowed for totality** distinguishes automatic pacing from a manually selected 60×. Saving during guided acceleration keeps the displayed instant at 1×. The temporary camera and replay sequence stay out of saved files. A visit retains a single return to the original sky.

Choose [Sun and Moon scale](apparent-scale.md#integration) directly in a preview, the expanded clock or Moon details. Portrait visits keep the prairie in view at up to 94°. Short previews of low openings use a tighter field, fixed while you scrub. The 3° close-up preserves true scale.

## From the study to the sky

The application uses C · Atmospheric at totality. During partiality the shaded surface stays closer to A · Natural while direct light still reaches the limb. The last sliver retains a pale edge and disappears continuously. The artistic response reveals surface detail without increasing the light the Moon casts on the scene. There is no extra display setting. The Phase A viewer below retains all three earlier interpretations for comparison.

New skies include the eclipse calculation in observation format 8 and checkpoint format 9. Older formats 1–7 keep their original moonlight on open, time travel and resave. [Duplicate with eclipse lighting](saved-observations.md#save-a-view) creates an independent observation from the last saved opening. This preserves existing private work and leaves any separate atmospheric upgrade optional.

## Review the same Moon three ways

**Phase A · Research viewer.** Run `npm run study:lunar` and open `http://127.0.0.1:5200/`. It starts paused in Chicago on March 14, 2025 at 01:58:48 CDT, the nearest whole second to calculated greatest eclipse. The opening uses Open Prairie, Enhanced scale and Atmospheric rendering. The following controls belong to the study.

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

The study uses Astronomy Engine to find candidates by year. In ordinary observation, Emberwane rules out dates far from full Moon using the existing phase angle and evaluates the shadow at the current instant near opposition. Only the Moon readings need a search for contacts. The [shared solver](../src/astronomy/lunarEclipse.ts) uses Emberwane’s TT/UTC policy, the geocentric Moon, and an aberration-corrected direction away from the Sun. It minimizes transverse separation from the shadow axis and solves each contact separately. It follows [NASA’s Danjon shadow enlargement convention](https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html) with the traditional 959.63″ solar semidiameter at one astronomical unit and a 1,737.4 km lunar radius. This convention is specific to the eclipse calculation. The ordinary displayed Sun is unchanged.

The geocentric shadow is rotated into the local renderer frame. The [lunar shader](../src/renderer/shaders/lunar.glsl) evaluates the visible fraction of a finite solar disk across the mapped lunar sphere. Enhanced remaps its rays back to that sphere before shading. The unobscured fraction, residual color and lunar phase have different roles.

- **Geometric phase** describes the illuminated portion from Sun, Moon and observer geometry. The Moon remains near full throughout totality.
- **Umbral coverage** is the fraction of the projected lunar area inside the central shadow. Catalog magnitude measures immersion in diameters, so it cannot be read directly as area.
- **Remaining moonlight** estimates received light at the Moon relative to an uneclipsed Moon, before the observer's local extinction. Concentric rings integrate visible solar area plus a small radially varying refracted component across a uniform disk. This is an illustrative brightness model. It omits detailed refraction, global weather, solar limb darkening and lunar terrain relief.

The [sky calculation](../src/simulation/visibility/environment.ts) uses the integrated light for scattered sky brightness, the stellar threshold, lunar glare, cloud illumination and terrain. The [direct beam](../src/simulation/clouds/direct.ts) weights each cloud sample by the light left in its part of the disk. A gap over the sunlit edge can matter much more than the same gap over a dark part. The weather-only reading still describes cloud transmission. The Sunlight and Moonlight switches affect environmental illumination independently. With Moonlight off the Moon is hidden. Switching it back on reveals the current stage.

Astronomy uses whole-second snapshots. A close-up follows the interpolated disk center between samples. The study’s stage buttons jump to the first displayed second in the new phase. Contacts are global. Local horizon and terrain reports describe the center of the Moon and use the existing geometric altitude and illustrative landscape masks.

## Evidence and limits

Compared against the NASA Five Millennium Catalog of Lunar Eclipses by Fred Espenak and Jean Meeus. The reference spans [1801–1900](https://eclipse.gsfc.nasa.gov/LEcat5/LE1801-1900.html) for 1900, [1901–2000](https://eclipse.gsfc.nasa.gov/LEcat5/LE1901-2000.html) and [2001–2100](https://eclipse.gsfc.nasa.gov/LEcat5/LE2001-2100.html). The comparison used numerical peak, type and duration records, with both peak predictions expressed on the dynamical time axis.

| Comparison                                    | Installed library alone | Shared model |
| --------------------------------------------- | ----------------------: | -----------: |
| Classifications matching NASA                 |               456 / 459 |    459 / 459 |
| Median absolute greatest-eclipse difference   |                  2.63 s |       2.62 s |
| Largest absolute greatest-eclipse difference  |                 14.30 s |      14.30 s |
| Median absolute penumbral duration difference |               0.743 min |    0.063 min |
| Median absolute umbral passage difference     |               0.704 min |    0.032 min |
| Median absolute totality duration difference  |               0.891 min |    0.043 min |
| Largest totality duration difference          |               8.120 min |    0.553 min |

The 459 events include 171 penumbral, 122 partial and 166 total eclipses. The three formerly disputed grazing cases (June 1900, March 1988 and September 2042) classify as penumbral. The April 2015 totality estimate is 4m 52s, versus 4m 43s in the catalog. The largest duration discrepancy of any kind is 1.96 minutes on the shallow July 18, 2027 penumbral event. Durations were compared only for phases present in both predictions. These figures do not establish the accuracy of every individual contact, civil-time prediction or historical color.

At Chicago maximum the illustrative residual is about 0.009% of ordinary moonlight. The viewer's modeled zenith changes from 18.10 to 21.70 mag/arcsec² and its stellar limit from 5.29 to 6.51 mag. These values use Emberwane's clear dark-sky settings. They are not a reconstruction of Chicago's actual light pollution.

### Application checks

The on-demand timing search reproduced the same event, peak and contacts from the first and last active millisecond for all 459 eclipses. Application captures cover the nine study skies and both sides of Chicago totality. At a 2° field, the mean disk image brightness decreased about 7% from 20 to 6 minutes before totality. The original Atmospheric treatment brightened about 13% over that interval. This comparison measures displayed pixels, independent of the environmental light model.

A short Chromium Metal check at 1280 × 800 and 600× playback sampled 96 warmed frame intervals per condition. Median intervals were about 16.7 ms with and without eclipses. This is a local responsiveness check. Sustained performance and physical phone testing remain unqualified.

### Repeating the checks

- `npm test -- src/opportunities src/components/eclipse src/observer/lunarVisit.test.ts` exercises the discovery catalog, local windows, viewing times, camera, timing and stage shortcuts.
- `npx playwright test e2e/eclipse-discovery.spec.ts e2e/eclipse-clock.spec.ts --workers=1` exercises the integrated guide, preview, playback, saved views, legacy behavior and compact clock.
- `npm test -- tools/visual/lunar src/observer/lunarEclipse.test.ts src/persistence/lunarEclipses.test.ts` exercises geometry, scene setup, dated visibility, shader integration and illumination.
- `npx playwright test e2e/lunar-*.spec.ts` covers time travel, compact readings, switching lighting, clouds, copy upgrades, map recovery and graphics interruption.
- With the viewer running, `npm run check:lunar -- --replay --out release-evidence/lunar` visits all nine skies, records the three treatments, compares per-pixel split and full frames, and checks reference restoration, camera scale, clouds, local visibility, a custom UTC, compact controls and a complete replay. Omit `--replay` for the short pass. Both server and browser check accept `--port` after npm’s `--`.
- With local copies of the three linked NASA catalog tables, run `node tools/visual/lunar/compare.ts LE1801-1900.html LE1901-2000.html LE2001-2100.html`. The verifier also accepts a single JSON array with one row per event, ordered by TD peak, as `[peakTdMs, "N" | "P" | "T", penumbralMinutes, umbralMinutes, totalMinutes]`. Missing durations are zero. The reference tables do not ship in the viewer.
