# Comets · Phase E — Observation and discovery

Run `npm run dev` and open the address Vite prints. The ordinary astronomical sky now includes three historical comets. The observer site and UTC determine their positions. No special link, layer switch, network ephemeris request or editor is needed. The fictional meteor demo has a separate synthetic sky.

## Two ways to visit a comet

Open **Find** (shortcut **N**) and type `comets`, a common name or a designation such as `C/2020 F3`. **Sky → Stars & planets → Find comets** opens the same list. Choosing a result opens its card without moving the camera or changing the clock. An entry outside its modeled dates gives its dates instead of extrapolated coordinates.

| Object                | Supported UTC dates, inclusive | Explore example            | Example start in UTC |
| --------------------- | ------------------------------ | -------------------------- | -------------------- |
| Hale-Bopp · C/1995 O1 | 1 Jan – 30 Jun 1997            | Kelso Dunes · two tails    | 30 Mar 1997 at 03:28 |
| McNaught · C/2006 P1  | 1 Dec 2006 – 31 Mar 2007       | The Entrance · setting fan | 19 Jan 2007 at 10:20 |
| NEOWISE · C/2020 F3   | 1 Jun – 30 Sep 2020            | Duluth · twin dust bands   | 15 Jul 2020 at 03:30 |

- **Visit example** opens a temporary observation with a chosen site, time and 32° field. You can also go directly to **Explore** and select **Watch NEOWISE**, **Watch Hale-Bopp** or **Watch McNaught**. **Leave example** returns to the parked observation and its playback state. Editing the temporary sky can trigger the usual save warning.
- **Observe from here…** opens Observation settings for the current site. On an active date, expand **Details** to find it. A fresh draft takes the suggestion and checks **Center … at start**. An unfinished form keeps its entries until you choose **Use suggested time**. A new location can change the suggestion. Review the UTC and the other settings, then explicitly start or restart the observation. Cancel leaves the applied sky alone. Check the restart consequences before replacing an example or saved opening.

To pick your own time, open the observation title and enter the date and time in UTC. A matching date offers optional centering at the current zoom. Selecting it adds the comet to the preview. The head must be above the horizon to center it. Keeping a scenario opening takes precedence over centering. A change of date can also put the selected meteor shower outside its season.

The [time search](../src/observer/cometSuggestion.ts) samples the apparition and the weeks around the example. It refines promising twilight windows and ranks the estimated coma after extinction against the local sky. It excludes heads below 2°, loaded terrain obstructions and, with sunlight enabled, a Sun above −6°. It can miss short windows. There may be no favorable sampled time at a site. Clouds and aurora can still obscure the result. The example weather is illustrative.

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

Entering a supported date starts a [dust worker](../src/astronomy/comets/dustWorker.ts) on demand. A new interval can show the head while the dust pair is preparing. A failed reconstruction leaves the sky usable and offers **Retry tail**. The [cache](../src/astronomy/comets/dustCache.ts) retains at most four maps (4 MiB of returned pixels, excluding scratch and GPU copies). Leaving coverage releases the worker and textures. No observing logs or research comparison controls are needed at runtime.

A scenario's date and site suffice to reproduce the comet. Private workspace navigation can also recover a known selection ID. There are no comet parameters or dust maps in a portable file. Existing scenarios within the historical ranges can therefore show a comet when opened in this build.

Run `npm run check` and `npx playwright test e2e/comets.spec.ts` for the main checks. The [mounted build journey](../e2e-pages/comets.spec.ts) uses the local `/Emberwane/` preview after building with `VITE_BASE_PATH=/Emberwane/`. It checks the worker request, the selected object and its contrast, changing weather and the protected return. Use the [Phase D study](comet-visibility.md) for controlled comparisons. Phase F remains open for wider historical, replay and device verification.

### Local review

The local check passed 2,273 Vitest cases across 333 files. Focused Chromium journeys covered the catalog, guided and custom skies, canceled setup, returning to the prior view, tail selection after setting, a failed worker and retry, keyboard navigation and touch rotation. The mounted build loaded its worker under the application base path only after entering a historical window. The selected Hale-Bopp card survived a cloud change. Leaving that edited example prompted for unsaved changes and returned to the paused original after confirmation.

WebKit touch emulation covered tapping NEOWISE at 390 × 844, rotating the expanded card to 568 × 320 and canceling a site suggestion. The separate Phase D environment review also passed. The main entry still triggers Vite’s 500 kB warning. It includes the offline position data. The separate reconstruction worker carries the grain launch history. Physical phones, sustained timing and a full historical comparison remain unverified.
