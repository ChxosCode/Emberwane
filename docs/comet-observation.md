# Comets · Phases E and E.1 — Observation and discovery

Run `npm run dev` and open the address Vite prints. The ordinary astronomical sky now includes three historical comets. The observer site and UTC determine their positions. No special link, layer switch, network ephemeris request or editor is needed. The fictional meteor demo has a separate synthetic sky.

## Two ways to visit a comet

Open **Find** (shortcut **N**) and type `comets`, a common name or a designation such as `C/2020 F3`. **Sky → View all → Stars & planets → Find comets** opens the same list. Choosing a result opens its card without moving the camera or changing the clock. An entry outside its modeled dates gives its dates instead of extrapolated coordinates.

| Object                | Supported UTC dates, inclusive | Explore example            | Example start in UTC |
| --------------------- | ------------------------------ | -------------------------- | -------------------- |
| Hale-Bopp · C/1995 O1 | 1 Jan – 30 Jun 1997            | Kelso Dunes · two tails    | 30 Mar 1997 at 03:28 |
| McNaught · C/2006 P1  | 1 Dec 2006 – 31 Mar 2007       | The Entrance · setting fan | 19 Jan 2007 at 10:20 |
| NEOWISE · C/2020 F3   | 1 Jun – 30 Sep 2020            | Duluth · twin dust bands   | 15 Jul 2020 at 03:30 |

- **Visit example** opens a temporary observation with a chosen site, time and 32° field. You can also go directly to **Explore** and select **Watch NEOWISE**, **Watch Hale-Bopp** or **Watch McNaught**. **Leave visit** returns to the parked observation and its playback state. Editing the temporary sky can trigger the usual save warning.
- **Observe from here…** opens Observation settings for the current site. On an active date, expand **Details** to find it. A fresh draft takes the suggestion and checks **Center … at start**. An unfinished form keeps its entries until you choose **Use suggested time**. A new location can change the suggestion. Review the UTC and the other settings, then explicitly start or restart the observation. Cancel leaves the applied sky alone. Check the restart consequences before replacing an example or saved opening.

To pick your own time, open the observation title and enter the date and time in UTC. A matching date offers optional centering at the current zoom. Selecting it adds the comet to the preview. The head must be above the horizon to center it. Keeping a scenario opening takes precedence over centering. A change of date can also put the selected meteor shower outside its season.

The [time search](../src/observer/cometSuggestion.ts) samples the apparition and the weeks around the example. It refines promising twilight windows and ranks the estimated coma after extinction against the local sky. It excludes heads below 2°, loaded terrain obstructions and, with sunlight enabled, a Sun above −6°. It can miss short windows. There may be no favorable sampled time at a site. Clouds and aurora can still obscure the result. The example weather is illustrative.

## Phase E.1 review

The seven changes below are part of a single local refinement. The Phase D appearance, historical tracks and portable scenario definition remain unchanged.

### Suggested windows and setup (E-R01, E-R02)

Try **Explore → Watch Hale-Bopp**. From that Kelso Dunes site, open **Find → McNaught → Observe from here…**. With the default Prairie sky, the proposal is **11 January 2007 at 01:18 UTC**. The model gives the coma a received magnitude of +0.72 and rates its contrast Prominent. One minute earlier the Sun is above the search limit. One minute later the head is below the altitude limit. The older search missed this opportunity and suggested January 5 at 14:20 UTC, with a +3.98 received magnitude and difficult contrast.

The suggestion describes a clear sky. The preview follows the actual draft time, including configured weather and aurora. Changing the site requests a new suggestion without replacing the time you entered. The comet layout groups UTC, site and centering together. Expand **Meteor shower** for the shower choices, peak date and location shortcut. The ordinary meteor setup retains its original ordering.

The search checks every day within five days of perihelion, closest approach and the guided example, plus a sample every two weeks and the final covered day. Hourly solar threshold crossings are bracketed to the minute. The search refines the six most promising dates, comparing the brightest instant with potential earlier starts. The final ranking puts the stronger modeled contrast category first. For similar conditions it favors longer windows, allowing up to 0.4 magnitude of ranking preference over 20 minutes. These weights never change the reported brightness.

**Brief window** means fewer than ten full minutes ahead under the search criteria. The duration estimate ends if any minute fails the geometric checks or the combined brightness and background score worsens by more than 0.75 magnitude. It describes the sampled opportunity, not a prediction of the minute a human observer loses sight of the comet.

### Identification and readings (E-R03, E-R04, E-R06, E-R07)

On compact screens the card considers the visible head or lead marker and [sampled tail directions](../src/observer/cometPlacement.ts). It can shorten the scrollable area below an upward plume. Opening Details leaves zoom and pointing unchanged. **Visibility** preserves the measured quantities together. **Position** and **History and model** expand independently. The historical introduction stays available without expanding either.

Direct head selection approximates the [renderer’s contrast response](../src/observer/cometTargets.ts) using the actual drawing resolution and angular footprint. For example, a click in bright twilight at Duluth on July 15, 2020 at 02:22 UTC at 32° no longer identifies an invisible head. Find and Center still work. Selection does not change the numerical assessment. Independently illuminated plasma can remain selectable and frameable when the dust is still loading or unavailable.

### Private continuity (E-R05)

Starting a centered comet observation gives an unnamed sky the comet’s name. Closing its card, turning the camera and returning from a temporary example preserve that name. Saved scenario names and example titles take precedence. Meteor status stays available under **Sky → Meteors**. Starting a new observation without choosing a comet retires the previous subject.

The requested comet, the centering choice and whether to skip a saved opening are private setup fields. A centering change alone survives a detour through Library. The committed opening subject is stored separately from the selected object in a private checkpoint. An unfinished form can retain an invalid time without applying it. Portable files still describe the sky using the existing date, site and camera.

## Identify, frame and read

Click or tap a visible head, or use **Identify center** in Sky guides. In a crowded field choose the object from the list. **Center** turns once and preserves zoom. **Return to previous view** restores the previous direction and zoom. **Current view** includes the selected comet and its readings.

A recognizable part of the tail can remain in sight after the head sets. Try latitude −24.63°, longitude −70.4°, elevation 2,635 m and **18 Jan 2007 at 00:40 UTC**. Find McNaught and choose **Frame tail**. Dismiss the card and click the exposed fan. Meteors and point targets take priority over a tail. The [tail test](../src/astronomy/comets/tail.ts) samples bright material and checks the local sky, terrain and transmission. It intentionally leaves the faint outskirts unselectable. Use the frame to find exposed material. Its bounds do not measure the tail’s extent.

**Details** separates three readings.

- **Estimated coma** is an [above-atmosphere brightness estimate](comet-photometry.md). A nearby visual report indicates support for the model around that date. The value is still an estimate.
- **Received coma** accounts for losses across the coma, which can be partly covered even when the head is hidden. Both magnitudes exclude the tails. **Head through clouds** describes one direction.
- **Coma contrast** compares the object with its surroundings. The rating cannot predict whether a particular person will see it. Twilight, terrain and the field of view can make a substantial difference.

The [observer-relative position](comet-catalog.md) and [orbital inputs](comet-orbits.md) use local data derived from JPL Horizons. The [coma](comet-activity.md), [projected dust and plasma](comet-dust.md) and [environmental response](comet-visibility.md) are modeled. Their colors and fine structure are illustrative. See the [data credits](../THIRD_PARTY_NOTICES.md#historical-comets).

## Integration and verification

The [production layer](../src/renderer/comets/index.ts) shares the Integrated shader with the research viewer. A clear sky applies it before the lunar disk. A cloudy sky applies it once in the weather composite, with a separate beam through the compact center. The observer can face away from the head while part of a tail remains in frame.

Entering a supported date starts a [dust worker](../src/astronomy/comets/dustWorker.ts) on demand. A new interval can show the head while the dust pair is preparing. A failed reconstruction leaves the sky usable and offers **Retry dust**. The [cache](../src/astronomy/comets/dustCache.ts) retains at most four maps (4 MiB of returned pixels, excluding scratch and GPU copies). Leaving coverage releases the worker and textures. No observing logs or research comparison controls are needed at runtime.

A scenario's date and site suffice to reproduce the comet. Private workspace navigation can also recover a known selection ID. There are no comet parameters or dust maps in a portable file. Existing scenarios within the historical ranges can therefore show a comet when opened in this build.

Run `npm run check` and `npx playwright test e2e/comets.spec.ts` for the main checks. The [mounted build journey](../e2e-pages/comets.spec.ts) uses the local `/Emberwane/` preview after building with `VITE_BASE_PATH=/Emberwane/`. It checks the worker request, the selected object and its contrast, changing weather and the protected return. Use the [Phase D study](comet-visibility.md) for controlled comparisons. The [Phase F report](comet-qualification.md) extends the comparison to the packaged application across two nights, restoration and performance.

### Phase E.1 verification

The project check passed 2,288 Vitest cases across 334 files, strict TypeScript, lint, formatting, license checks and the production build. The 11 [comet journeys](../e2e/comets.spec.ts) and 39 related Chromium checks covered changing observations, keyboard navigation, mobile layout, draft recovery and selection. The locally mounted build passed the historical card accessibility scan, weather interaction and return from an edited example. WebKit touch emulation covered the three portrait openings and a setup rotation into short landscape.

These checks cover specific examples. The time search samples the modeled dates, direct selection approximates displayed light and short screens can require scrolling within the card. Vite still warns about the main entry size. See the [historical checks and near-pole bearing limitation](comet-historical-comparison.md) before interpreting directions extremely close to the geographical poles.

### Original Phase E review

The local check passed 2,273 Vitest cases across 333 files. Focused Chromium journeys covered the catalog, guided and custom skies, canceled setup, returning to the prior view, tail selection after setting, a failed worker and retry, keyboard navigation and touch rotation. The mounted build loaded its worker under the application base path only after entering a historical window. The selected Hale-Bopp card survived a cloud change. Leaving that edited example prompted for unsaved changes and returned to the paused original after confirmation.

WebKit touch emulation covered tapping NEOWISE at 390 × 844, rotating the expanded card to 568 × 320 and canceling a site suggestion. The separate Phase D environment review also passed. The main entry still triggers Vite’s 500 kB warning. It includes the offline position data. The separate reconstruction worker carries the grain launch history. At the end of Phase E, physical phones, sustained timing and a full historical comparison were still unverified.
