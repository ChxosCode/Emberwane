# Comets · Phase C.2.1 — Activity, photometry and coma evolution

**December 28, 2026 · Refinement complete.** Evolving remains available alongside [C.2.2](comet-dust.md) in the [historical viewer](comet-catalog.md). Coma brightness, size and structure, dust scale and ion filaments change with astronomical time across all 424 supported days. **Fixed Hybrid** retains the previous appearance. This research build leaves the main application, scenarios and production sky untouched.

## Try the comparison

Run `npm run study:comets:live` and open `http://127.0.0.1:5197/?phase=c2`. The historical observer and date controls work as in C.1. Use `?phase=c1` for Fixed Hybrid or `?phase=b` for the three original [rendering prototypes](comet-prototypes.md).

1. **Hale-Bopp.** At the opening, choose **2°** to center the coma. Open **Compare → Hold sky**, close the panel and choose **Activity**. Change dates with the graph. Compare the compact center and faint arcs in March and April with the diffuse coma in June.
2. **NEOWISE.** Select NEOWISE. Open **Compare → Hold sky** at the N4 example. Choose **Dust scale** in Activity, then compare July 7, July 18 and August 20. Switch to **Coma magnitude**. The most extensive illustrated plume and brightest head occur at different times. A sufficiently faint comet can disappear. **Sky → Locate head** marks its direction when above the skyline and inside the field.
3. **McNaught.** Choose McNaught and hold the sky at M2. Inspect **Scattering Δ** around January 14, 2007. Compare the light curve with the dust extent in late January and early February. Release the hold to return to the historical sky. Open `?phase=c2&scene=M3` for Paranal and jump to M4 to see dust remain above the horizon after the head sets.

### Comparison controls

| Control          | Effect                                                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evolving · E     | Date-dependent head, dust and plasma. One display response applies at every date.                                                                                                     |
| Fixed Hybrid · C | The H1, N4 or M2 model follows the historical position and orientation at its original source strength.                                                                               |
| Sky only · O     | The same sky without comet light. This can isolate a faint feature.                                                                                                                   |
| Split · S        | Evolving left and Fixed Hybrid right on a shared sky. Drag the divider or adjust its slider. X swaps sides.                                                                           |
| Activity · G     | Open or close the graph. The selected measurement survives closing the graph and hiding the interface.                                                                                |
| Hold appearance  | Capture the evolving appearance at the current UTC. The sky, comet direction, orientation, atmosphere and observer clock can change. The dashed graph line shows the held appearance. |
| Hold sky         | Capture the current sky UTC and lock the camera. Stars, terrain, weather time, comet position and orientation stay in place. The clock and graph move the appearance alone.           |
| Linked           | Return both samples to the current UTC. The hold label above the sky also releases the hold. Changing comet clears a hold.                                                            |

A hold creates an artificial comparison. **Compare** lists both timestamps. The graph always reads the moving cursor. **Sky** reports direction for the sky instant and the estimated evolving head for the appearance instant. A hold keeps an active historical rendering. From a single fixed or sky-only view it selects Evolving. The fixed illustration remains fixed. Camera and location changes are unavailable during Hold sky. Manual controls resume on release.

### Reading Activity

Activity opens compact for a low head or a short viewport. **Expand** restores the full graph with axis labels. **Compact** keeps a smaller, seekable plot. The graph does not resize while scrubbing. A manual choice lasts for this viewer session, including when switching comets. Neither size changes the camera, clock, hold or measurement. On a narrow view, use **Follow** before holding the sky if the head is outside the frame.

The ten measurements cover apparent coma magnitude, additional scattering, relative dust and gas activity, angular coma diameter, projected dust and plasma extent, geocentric and heliocentric distance, and phase angle. Position-related graph values describe the Earth-center trajectory. Sky readings use the selected site. Higher points on the magnitude plot are brighter. **Dust index** and **Gas index** are provisional brightness multipliers relative to each component’s own peak for that comet. **Dust scale** and **Plasma scale** are angular parameters of the illustration. Treat these as appearance targets. Reusing the indices as material production rates would risk counting the persistence of older dust twice.

Drag across the plot to seek. Focus its slider and use arrows for one day, Shift with arrows or Page Up / Down for a week, Home / End for the supported limits. **Records** shows the source, date, estimates, observers, instrument and method context and the difference between the unrounded model and report. A smaller magnitude is brighter. A single estimate is distinguished from a median. Amber text flags a single observer even when several measurements contribute. Selecting a record pauses at its representative UTC and keeps the current observer. Closing without selection restores prior playback. The diamond markers are separate checks. **Near check** means a marker is within five days of the cursor. It does not quantify uncertainty.

## Model boundaries

The [photometry guide](comet-photometry.md) documents the published VdS brightness laws, the high-phase enhancement for McNaught, sample reduction and discrepancies. The reported magnitude describes integrated coma light before local extinction. Tail signals are handled separately. A stellar limiting magnitude alone cannot determine whether any portion is visible.

The [appearance profiles](../src/astronomy/comets/activity.ts) are sparse, manually selected control values in days relative to perihelion. Shape-preserving cubic curves interpolate physical coma diameter, central concentration, two relative activity indices and two angular tail scales. The diameter is projected using the continuously evaluated Earth distance. The scale is characteristic, with no hard outer edge. Morphology outside the well-observed intervals is increasingly illustrative. Even a well-supported magnitude does not imply equally good size or structural information.

- **Hale-Bopp.** The [German Comet Section analysis](https://fg-kometen.vdsastro.de/koj_1997/c1995o1/95o1_aus.htm) informs the roughly 1.5 million km spring coma, concentrated head and different timing of plasma and dust. The modeled ion signal is strongest in March and the dust envelope continues developing into April.
- **NEOWISE.** The [VdS synthesis](https://fg-kometen.vdsastro.de/koj_2020/c2020f3/20f3eaus.htm) informs the mid-July angular size and subsequent decline in concentration and dust extent. The faint outer coma can be lost in dawn glare. The model avoids treating a daylight or twilight measurement of the inner core as the entire physical diameter. The [BAA observations](https://britastro.org/wp-content/uploads/2020/11/JBAA130-5_James_264-267.pdf) illustrate the dependence of visible detail on instrument and exposure.
- **McNaught.** The [VdS analysis](https://fg-kometen.vdsastro.de/koj_2006/c2006p1/06p1eaus.htm) and [observing reports](https://www.shopplaza.nl/astro/cometobs/06P1OBS.HTM) guide the highly concentrated January head, expanding diffuse coma and persistence of a broad fan in February. A distance traced along a curved plume differs from angular separation of its endpoints.

The [display model](../tools/visual/comets/evolution.ts) apportions flux relative to a zero-magnitude source between four normalized Gaussian profiles. Their widths change with angular diameter and concentration. The pixel footprint broadens each lobe before normalization. The [shader](../tools/visual/comets/evolution.glsl) adds uneven jets and arcs with zero angular mean on each ring. This conserves the head's input signal on the tangent plane before display compression. Pixel sampling, local sky contrast, foreground attenuation and display mapping affect the rendered image. The simulation never adds an independent bright dot as the head fades.

The pattern uses illustrative 7.5-hour and 11-hour shell cycles, and a separate outward traveling plasma pattern tied to absolute time. They illustrate variations in the inner coma and tail. They do not identify the spin period at a particular date or reconstruct the solar wind. The Evolving dust renderer rescales a deterministic Phase B hybrid map and its envelope. The two angular scales are provisional model inputs, independent of the measurable length seen by an observer. [C.2.2](comet-dust.md) adds historical grain releases, changing dust curvature, irregular striae and further plasma refinement.

## Verification

```sh
npm test -- tools/visual/comets --silent=false --reporter=verbose
npm run review:comets
```

The browser command expects the live server. It creates a new ignored evidence folder and runs the [evolution comparison](../tools/visual/comets/reviewEvolution.ts), the fixed historical cases and the original Phase B checks. Use `-- --url http://127.0.0.1:5197/ --out <new-directory>` for an alternate local server or destination.

The [activity tests](../tools/visual/comets/activity.test.ts) scan each apparition hourly, integrate the radial light profiles across different diameters and resolutions, exercise the two clocks and check dated behavior. The [visual checks](../tools/visual/comets/photometry.test.ts) compare 58 historical summaries. Their mean absolute differences were 0.19 magnitude for Hale-Bopp, 0.25 for NEOWISE and 0.58 for McNaught after [correcting the signed input and checking the decline](comet-photometry.md#mcnaught-after-maximum). Some original observations may also have contributed to the published fits. These discrepancies describe the selected samples.

The refinement pass checked the signed importer, regenerated the archived medians, and exercised the photometry and graph tests. Chromium and WebKit checks covered compact and expanded graphs, switching comets, the corrected record jump, measurement selection, keyboard stepping and the held sky at desktop and simulated touch sizes. The following broader results are from the original C.2.1 implementation.

The local Chromium run checks both split directions against full images, verifies that the held sky stays identical, exercises date changes under both holds and tests exact replay at 3,600×. WebKit covers graph controls, source records, focus and simulated touch. Firefox provides a further layout and interaction check. Physical devices, historical dust dynamics and sustained performance remain outside this review.

The local engineering check passed 2,193 tests across 321 files, including 88 comet tests, strict types, lint, formatting, license verification and the production build. All 80 production files matched M9 P5. All 40 original Phase B sky-only and A/B/C PNGs matched the local baseline byte for byte. The earlier fixed history views also matched in the compared sky region. A separate held-sky check with Scattered clouds returned identical sky images after a week jump, and a held appearance survived a change of site.

The desktop browser checks used Playwright Chromium 160, WebKit 27.2 and Firefox 162. The latter emitted a microtask scheduling warning without an observed interaction failure. The existing Vite entry chunk size warning remains. The controls were exercised at widths from 320 to 1280 CSS pixels, including 568 × 320 and 390 × 844.
