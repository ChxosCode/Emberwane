# 9C and 9D — Authored meteors

[Milestone tracker](milestone-9.md#9c-authored-meteors-and-experiment-application) · [Product decisions](roadmap.md#apply-to-sky) · [State inventory](scenario-state.md) · [Scenario library](scenario-storage.md)

**9D complete.** [Try overlapping fireballs](#environmental-flashes-in-9d). [Verify the ten reference skies](#determinism-and-verification-in-9c6). [Manage and share authored meteors](#manage-and-share-in-9c5). [Observe and compare generated and authored meteors](#combined-observation-in-9c4). [Schedule, duplicate or relocate an applied meteor](#scheduling-and-placement-in-9c3). A completed Flight experiment can become part of the current observation, play alongside the generated shower and survive a browser restart. Unapplied edits stay private. See [verification](milestone-9.md#9c6-verification).

## Apply to sky in 9C.2

1. Choose **Explore → Inspect a Geminid → Experiment → Physical**. On a phone open **Tools** first. Enter 316 mg for Mass, commit the field and wait for the experiment to finish. To work only on color or appearance, choose **Start Thermal trial** before opening those editors.
2. Choose **Apply to sky**. Review the whole meteor, entry UTC and peak received light. Keep **Replace original meteor** or choose **Add as a separate meteor**. Additions default to five seconds after the original entry. Ten seconds and simultaneous entry are also available. An overlapping pair can look like one bright meteor.
3. Keep the sky appearance or explicitly take the optical settings from A or B. Confirm. Flight stays paused at the same offset from entry. The working sky now includes the event. Your saved scenario still has its previous contents.
4. Choose **Watch in sky** to frame the luminous path and play at 1× from about three seconds before the light appears. The camera remains free. Back to observation retains its usual return position. The saved opening is unchanged.
5. Choose **Explore → Authored meteors** to watch or inspect a creation by entry time. A dark meteor or one hidden by the horizon remains inspectable. If flights are disabled, **Enable flights and watch** turns them on explicitly. Pause or use 1× or slower to see authored flights.
6. Save locally with **Save underlying sky** during inspection or **Save current sky**, **Save changes** or **Save a copy** in Explore. **Open** uses the named version. **Resume** can return to a different working version and a later private trial.

| Action                  | Effect                                                                                                                                                                                                                                                                             |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loop experiment         | Play the private trial in Flight. A selected fragment changes the diagnostic view. The entire system is applied together.                                                                                                                                                          |
| View applied version    | Check the working meteor’s measurements while keeping the private preview.                                                                                                                                                                                                         |
| Update meteor           | Replace the applied definition with the reviewed trial, keeping identity, schedule, location and replacement relationship. By default retain the existing optical override.                                                                                                        |
| Reset entire experiment | Clear the private trial and studies. Return an authored meteor to its applied baseline.                                                                                                                                                                                            |
| Restore original meteor | Confirm removal of the replacement. The original appears only if the active generator and mass filter supply it.                                                                                                                                                                   |
| Remove meteor           | Confirm removal of an independent addition. Generated entries stay untouched.                                                                                                                                                                                                      |
| Undo meteor change      | Restore the definitions from immediately before the last application, update, rename, placement, duplication, removal or restoration. The single undo belongs to this visit and expires on a subsequent change, observation replacement or reload. It leaves explicit saves alone. |

An applied edit in a temporary example is protected when leaving the example. Save a copy to keep the example independently of the parked observation. An unavailable autosave is a separate problem from a failed calculation. A storage warning after application means the sky is live in this tab. Protect the tab and retry saving.

## Scheduling and placement in 9C.3

From **Explore → Authored meteors**, choose **Edit** or **More → Duplicate**. The [editor](../src/components/MeteorPlacement.vue) holds the current observation. **Timing** and **Location** edit one private proposal. Switch between them without applying either change. **Preview** jumps to the calculated readings. **Cancel** or Escape returns to the list. Closing the list releases the hold. A successful edit keeps the observation paused at the same cursor and focuses the resulting card. Choose **Watch** to frame and play the event.

### Timing

Choose **Fixed UTC** for a particular date and time. Choose **Relative to scenario start** for a signed offset in seconds. Both refer to the atmospheric crossing in whole milliseconds. Switching between rules keeps the current crossing. Use the one- and five-second adjustments, the current observation cursor rounded to a millisecond or the configured start. New experiments remain fixed by default.

For example, the **Inspect a Geminid** observation starts at 08:01:26.000 UTC. Its meteor enters at 08:01:26.533. Convert it to relative time and the offset reads +0.533 s. A duplicate defaults to +5.533 s. Set a new start of 08:02:26.000 and the two entries become 08:02:26.533 and 08:02:31.533. A copy converted to fixed UTC beforehand would stay at 08:01:31.533. An earlier event remains accessible through Watch when visible and through Inspect in all cases.

The editor uses the observation date range of 1900–2100. Changing the saved opening, rewinding or resuming a study never redefines the start. Changing the configured start resolves the whole collection again. [Preparation](../src/observer/authoredSky.ts) reuses unchanged flights, computes changed instants sequentially and reports progress before installing the new observation. Retry uses the same settings. Cancel, a failed calculation or an interrupted request keeps the previous sky.

### Location

| Choice                      | What happens                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original location           | Recover the exact generated ray, keeping the edited time and physics. **Restore original** in More removes a replacement instead.                       |
| Place entry above observer  | Copy the site's latitude and longitude once. Peak light can occur well away from the zenith.                                                            |
| Bearing and ground distance | Measure clockwise from geographic north at the current site. The compass shortcut uses a great circle on a 6,371 km mean-radius globe, up to 20,015 km. |
| Geographic coordinates      | Enter signed latitude and longitude in degrees. North and east are positive.                                                                            |

All placements remain geographically fixed when the observer moves. The [geometry](../src/scenarios/meteors/placement.ts) intersects the geodetic upward ray with the existing WGS84 ellipsoid expanded by 120 km along each axis. It transports the original air-relative velocity in a local east, north and shell-normal frame, using the chosen meridian at a pole. Each move starts from the original crossing to avoid accumulating error. The Thermal experiment then supplies the edited mass and air-relative speed. Source shower, inertial speed and original radiant offset still describe the generated crossing. Custom timing and position can alter alignment with the shower radiant.

### Preview and copies

The [schedule reader](../src/observer/meteorSchedule.ts) rejects impossible dates, imprecise offsets and invalid active fields. Only valid proposals request a solution. The preview reports entry, first light, emission peak, brightest received time and magnitude, plus direction and altitude where available. Daylight, faint light, terrain, a hidden trajectory, zero emission or an early entry can affect viewing. A warning does not block a valid edit. The overlap warning covers simultaneous entry with an eligible source and overlapping light on a shared authored path. It does not search the whole generated population.

A new copy uses the applied recipe, placement and time rule, with a five-second delay from its parent's scheduled entry. Set the same time for intentional overlap. Once added, the copy is independent. Restoring or moving the parent leaves the copy alone. The private experiment, Train and Recovery stay with their own event. See [identity and replacement](#identity-and-replacement).

The [commit check](../src/observer/meteorActions.ts) matches the proposal against the prepared definition, observation and unchanged neighbors. Another edit or dismissing the editor cancels obsolete work. On success, the exact prepared solution becomes live. The one-step undo covers placement and duplication as well as Flight changes. Neither previewing nor applying overwrites a named save.

## Preparing and presenting the working sky

[Authoring actions](../src/observer/meteorActions.ts) hold playback through review and recheck the observation and trial after preparation. The [worker path](../src/observer/authoredSky.ts) resolves the complete collection, retains unchanged solutions, and prepares each changed event with a detached worker. Check replies before publishing them. Cancellation, superseded input and worker failure keep the previous collection. Retry uses the reviewed event ID. In-memory undo retains definitions only.

The initial limits are 32 events and 32 MiB of retained trajectory buffers per working sky. Both apply. These are provisional guards for interactive use. Buffers exclude object overhead, renderer resources and any simultaneously parked sky. A failed preparation never truncates the collection. See [9D measurements](milestone-9.md#9d-verification) for simultaneous light. A scenario within the storage limits can still run slowly.

[Ordinary playback](../src/observer/useObserver.ts) suppresses the original throughout the shutter history, merges active solutions with generated flights, and uses the same set for drawing, pointing and Last meteor. The [light integrator](../src/simulation/flights/exposure.ts) uses each event’s own emission source. A private preview replaces the selected authored flight once. [Optical batches](../src/renderer/flights.ts) can apply an independent head profile while keeping exposure and gain with the observer. [Environmental flashes](#environmental-flashes-in-9d) use the same applied solutions during ordinary playback.

## Combined observation in 9C.4

Try the opening Chicago observation. Pause, rewind ten seconds, open **Sky → Meteors → Meteor activity** and choose **Inspect** beside the featured meteor. In **Experiment → Physical**, enter 316 mg. **Apply to sky** as a replacement and choose **Back to observation**. The original Empirical meteor has been replaced by the applied Thermal trial. A later private edit stays out of these readings until you apply it.

| Surface                    | What qualifies                                                                                           | Which instant opens                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Local entries              | Atmospheric crossing within 150 km of the point above the site at entry altitude, including dark meteors | Entry for a marker, emission peak for a luminous Flight       |
| Brightest geometric peak   | Highest local received intensity at each flight's own emission peak, before atmospheric extinction       | Emission peak                                                 |
| All sky                    | A luminous flight with a nonzero chance somewhere on the unobstructed path                               | The tick marks peak emission. Inspect opens at best contrast. |
| Brightest received         | Strongest light reaching this site after extinction and terrain, even if detection chance is zero        | Maximum received light                                        |
| Most detectable            | Highest chance if watching the best part of a path                                                       | Best contrast                                                 |
| Find a meteor and Sighting | A simulated detection in the fixed reference field                                                       | Best contrast inside that field                               |
| Last meteor                | A qualifying event encountered by the camera                                                             | The retained witnessed instant                                |

**Reading the marks.** On the activity charts, squares mark authored events. Diamonds identify reference detections. A tick can carry both. The two pickers name an authored event's source shower and distinguish simultaneous entries by their stable order. Selecting an authored entry shows its applied mass and speed. Original stream quantities are labeled separately. Clicking the sky selects the nearest qualifying meteor within 20 CSS pixels. Apparent brightness and stable identity settle ties. Flight opens at the brightest qualifying sample of that meteor within the hit area. Use the picker or previous and next controls to reach coincident meteors individually.

**Reading the totals.** For this replacement, Local entries shows 23 generated and one authored crossing. All sky shows 72 generated and one authored candidate. Expand **Detection breakdown**. The remaining generated candidates contribute 0.59 expected detections and zero simulated sightings. The replacement contributes 0.98 expected detections and one simulated sighting. The combined result is 1.57 expected and one simulated. The app sums unrounded probabilities. The original unedited observation had 1.42 expected and one simulated. Removing a replacement releases its claim if the original generator still supplies it.

**Repositioning the same meteor.** Set its entry to 08:02:19.500 UTC on December 14, 2026. The configured start is 08:01:20 UTC. The crossing belongs to the first minute. The emission peak at 08:02:20.739 belongs to the next. Try 300 km north of the site. The flight drops out of Local entries but remains an all-sky candidate. Placement Preview checks both kinds of membership. Ground distance differs from the local sampling chord at entry altitude.

**What stays independent.** The simulation seed, minimum mass, sky model and population options control generated meteors. Authored meteors use their own applied trials. A changed site, horizon, atmosphere or observer can alter visibility. Camera movement and display gain leave the calculated report intact. Shower activity, flux, mean stream speed and nominal ZHR continue to describe the generated shower. A dark or hidden event remains available in **Explore → Authored meteors**. The [reference observer](sightings.md#reading-the-timeline) evaluates distinct overlapping meteors independently, even if a person might perceive a single flash.

**Playback and navigation.** Pause or use 1× or slower for authored light. An Empirical observation keeps its scheduled all-sky reports through 60×. Numerical observations retain the existing 1× report limit during playback. Choosing a search result opens the selected flight paused. An explicit visit before the configured start permits searching forward through that earlier interval. Time windows remain anchored to the configured start.

### Reporting implementation

The [local entry view](../src/observer/entries.ts) combines prepared crossings with the filtered generated arrivals and sorts by UTC then stable ID. Marker history includes the preceding 12 seconds. The numerical worker ranks only generated local entries and returns a verified winner ID and positive geometric intensity, or no winner. The [local comparison](../src/observer/flights.ts) uses each authored solution's own peak, counting the flux of surviving fragments together.

The [observation report](../src/observer/authoredReports.ts) combines the validated worker sample with prepared authored solutions. The generated sample retains its brightest below-threshold event separately when necessary. The final ranking, candidates, detection totals and neighboring searches use peak UTC and stable ID. An authored root counts once regardless of fragment count. The [report consumer](../src/observer/useSkyReport.ts) yields between assessments after about 3 ms of work. It cancels obsolete work before publication. Changing the collection, site or terrain replaces the assessment cache. Updating conditions re-evaluates the matching flights. The worker receives the generated exclusion IDs and never needs the authored trajectory buffers.

Run `npm test -- src/observer/authoredReports.test.ts src/observer/useSkyReport.test.ts src/observer/inspectionView.test.ts` and `npm run test:e2e -- e2e/authored-observation.spec.ts`. See [verification](milestone-9.md#9c4-verification).

## Manage and share in 9C.5

In **Sky → View all**, select an event by name or entry marker to see its applied details while playback continues. The filled diamond marks selection and the upright line tracks time. Times refer to entry from the opening, or from the observation start if no opening is set. The **Schedule** field identifies the rule behind that entry time. See [Browse the working composition](scenario-composition.md#browse-the-working-composition).

**Edit timing & location** opens the existing editor. Apply or cancel to return directly to the meteor. Use **More** to rename, duplicate or remove an event. Duplicating selects the new entry. Removing an addition or restoring an original returns to the collection. A private experiment changes the working sky only when explicitly applied.

Open **Explore → Authored meteors** for the complete working collection, including events outside the current minute and events hidden from the site. Cards show the source shower, replacement or addition, resolved entry UTC, scheduling rule, placement, mass and breakup. **Details** includes the original crossing, any custom coordinates, applied physical settings, spectrum type, optics and brightest received magnitude when available.

- **More → Rename** gives the meteor a public name. Enter up to 48 Unicode code points on one line. Press Enter or **Save name**. Escape returns to the unchanged card. Clear the field to restore the automatic label.
- Names may repeat. The source, entry time and order of simultaneous crossings distinguish the events. The ID determines which event you edit, even after a move or a rename.
- **More → Duplicate** creates an independent addition. A named copy gets a distinct suggested name. You can rename it afterward. Duplicating a whole saved scenario preserves each meteor's ID and observer draw.
- **Watch** frames a luminous event. A warning about faint light, daylight, timing or overlap still permits playback. If the meteor emits no light or the horizon hides it, use **Inspect** or **Edit** instead. Removing a replacement releases its source only when the current generator supplies it.
- Use **Save changes** or **Save a copy** before sharing new work. The saved sky and its private autosave can have different counts or different versions of the same meteor. A private trial can differ from both.

### Try a round trip

1. [Replace the opening Geminid](#combined-observation-in-9c4) with the intact 316 mg trial. Name it **Opening flash**.
2. Duplicate it. Choose relative time and enter **120.125** seconds from the scenario start. Use geographic coordinates **42.2° N, 88.1° W**. The second entry occurs at 08:03:20.125 UTC and leaves the first reporting minute unchanged.
3. Save the current sky. In **My scenarios → More actions → Export saved sky**, review the public title, exact site and **Review included meteors**. Both original and relocated positions can reveal an earlier location. Download the file only if you are comfortable sharing those details.
4. Use **Open scenario file** and review the opening. Choose **Open sky**. The previous observation stays held through preparation. If you cancel or any meteor fails, the previous sky remains available. Retry a temporary interruption.
5. Open the collection and find both events. **Save a copy** keeps an independent local version. Changing the copy leaves the file and the original record intact.

[Portable file rules](scenario-storage.md#file-contract) describe the byte limits, version checks and privacy boundary. [9H](scenario-composition.md#share-a-copy) previews another site without relocating any meteor.

## Local compatibility

| Contents                  | Scenario | Checkpoint | File exchange           |
| ------------------------- | -------: | ---------: | ----------------------- |
| Generated sky only        |        1 |          2 | Version 1 file envelope |
| Sky with authored meteors |        2 |          3 | Version 2 file envelope |

The IndexedDB layout remains at version 1. Legacy version 1 checkpoints retain their read-only compatibility path. The [scenario reader](../src/scenarios/validation.ts) validates the event collection and scientific dependencies at the recorded revisions. The [workspace reader](../src/persistence/workspaceReader.ts) resolves an authored reference against its own working definition, independently of the current shower seed, population filter or site. A suppressed generated reference cannot stand in for its replacement.

The encoder uses the reviewed save, including every applied meteor in that version. An earlier plain save still exports as version 1 if a meteor was only added to the working sky. Keep the original profile and site data for unfinished private work.

## Identity and replacement

Suppose a creator edits the guided Perseid that entered at 08:18:21.488 UTC. They move the replacement one minute later and make a copy. The following keys have different responsibilities.

| Event                 | Selection and branch IDs | Source crossing | Physical draw key | Observer draw key | Suppresses |
| --------------------- | ------------------------ | --------------- | ----------------- | ----------------- | ---------- |
| Generated             | G                        | G               | G                 | G                 | None       |
| Replacement           | A                        | G               | G                 | G                 | G          |
| Addition or duplicate | B                        | G               | G                 | B                 | None       |

G is the complete original entry ID. A and B are distinct IDs beginning with `authored:`. [Allocate one](../src/observer/authoredMeteor.ts) at the start of each new authoring action. Reuse it throughout review, reconstruction and subsequent edits. Allocation uses the browser random source independently of all simulation seeds. The caller supplies that ID to the pure functions. Generated IDs contain dots. Fragment branches use slashes beneath the event ID.

The original cell determines the material realization, mixed structure and empirical scatter. The [draw keys](../src/simulation/arrivals/identity.ts) are derived during resolution. They cannot be supplied as fields in a definition. Generated entries have no extra fields and use their existing seeds. The [observer draw](../src/simulation/visibility/perception.ts) remains stable for a replacement while its detection probability can change with the physics or observing conditions. Independent copies have their own draws. A new observer seed leaves the trajectories alone.

[Resolve the entire collection](../src/scenarios/meteors/index.ts) before using it. Reject duplicate event IDs or two replacements of G, regardless of their schedules. The claim applies even when A is dark, hidden or scheduled outside the requested interval. Switching streams leaves A and B intact. If G returns, show A in its place and keep B. Removing A releases its claim. Only the active generator can bring G back.

## What a definition carries

The [event type](../src/scenarios/meteors/types.ts) has its own version. Only `definition` crosses the serialization boundary. The [reader](../src/scenarios/meteors/validation.ts) requires plain, closed records and copies nested values before freezing them.

| Input         | Rule                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source        | Original shower ID and arrival version, seed, population, entry ID and crossing UTC. [Exact lookup](../src/simulation/arrivals/index.ts) reproduces that cell without a local region query. Version 1 uses the original Earth-fixed ray. Version 2 requires signed placement coordinates. Version 3 requires a public name and permits either geometry. Clearing a name restores the appropriate unnamed version. |
| Schedule      | Default to the original absolute UTC. A signed offset uses the configured scenario start. Both rules refer to atmospheric entry in whole milliseconds, as required by the [solver](../src/simulation/physics/path.ts). Opening time, private cursor, peak and flight samples keep their own precision.                                                                                                            |
| Physics       | The selected material profile and a complete Thermal experiment with mass, air-relative speed, bulk density, heat of ablation, luminous efficiency and optional breakup. An efficiency of zero is valid. The public and workspace readers share [editor limits](../src/scenarios/meteors/parameters.ts).                                                                                                          |
| Color         | Broadband carries no spectral recipe. Line settings carry the group ratios, line share and evolution. Material emission carries the composition fractions, release preferences, line share and evolution. Dormant recipes stay private.                                                                                                                                                                           |
| Appearance    | Inherit the sky by default. Explicitly selecting look A or B copies only optics, core width, envelope and glare. The active comparison tab alone has no effect.                                                                                                                                                                                                                                                   |
| Compatibility | Require the installed source shower, population and Thermal support. Check the arrival generator, shower calibration, shared science, Thermal solver and material key. Check breakup, composition, emission and appearance revisions only when used. Refuse incompatible revisions without substituting a new model.                                                                                              |

The source ID can reveal the original seed, time and generator cell. The export review warns that event locations may remain recoverable even after changing the observer’s site. Unapplied drafts, material comparison controls, exposure, tracking, display gain, diagnostic lighting, surfaces, probes, graph state, previous trials, Train and Recovery remain private.

## Capture and reconstruction

The [Flight adapter](../src/observer/authoredMeteor.ts) reads the whole successful experiment even while a fragment is selected. The editor supplies its draft status. Unfinished edits, a pending or failed request, a different selected model, stale physical settings or a changed source block capture. A previous successful trial can still be useful for Revert. It cannot authorize a new event. This operation leaves the calculation queue, playback and storage unchanged.

```ts
const id = newMeteorId()
const result = captureMeteor(inspection, sky, { id, hasDrafts })
if (result.ok) {
  const { definition } = result.value
  const restored = resolveMeteor(JSON.parse(JSON.stringify(definition)), sky.epochUtcMs)
  if (restored.ok) {
    const job = meteorCalculation(restored.value, serial)
    // Send this job through the Flight worker and check the reply with decodeFlight.
  }
}
```

Use `createMeteor` only for fresh inputs. `resolveMeteor` and `duplicateMeteor` validate recorded revisions. The resolver produces three entry views.

- `original` is the generated crossing at its original UTC.
- `incident` is the particle on the chosen entry ray at the scheduled time, carrying authored identity and derived draw keys. It supplies the pre-trial worker input.
- `entry` has the adjusted mass and air-relative velocity. The solver and resolver use the [same calculation](../src/simulation/solutions/experiment.ts). The other stream quantities describe the original source.

The [worker contract](../src/observer/flightCalculation.ts) checks the serial, shower, material, full entry, trial and breakup before returning the solution. Resolution verifies inputs without running the solver. Application prepares the reviewed solution before changing the sky.

`resolveMeteorSet` provides chronological events, lookup by authored ID, replacement lookup by generated ID and a whole-Earth entry query. Its half-open interval includes the start and excludes the end. Only generated entries receive the shower mass cut. A changed observer site can hide an event without removing it. The same claims apply to local entries, exposures and reports. The [sighting minute](sightings.md#reading-the-timeline) belongs to the emission peak. Never use a list filtered by entry time as a substitute for peak or exposure coverage.

## Environmental flashes in 9D

Use **Sky → Meteors → Environmental flashes** with flights enabled. This switch starts on and lasts until reload. Turn it off before opening a file if you prefer to watch the meteors without brightening the whole scene. The switch affects ordinary observation in this tab, including opened files and resumed work. Saving a sky or checkpoint leaves the preference with the viewer.

1. Choose **Explore → My scenarios → Open scenario file** and open D02 from the [verification set](#determinism-and-verification-in-9c6). It opens paused over Open Prairie. Play at 1×. The fireballs reach peak emission about 4.26 seconds after playback begins.
2. Reopen the same file, face east and watch the grass and sky. The northern and southern fireballs can both lie outside your field of view. Both still illuminate the scene. Pause near the peak and switch Environmental flashes off and on.
3. Inspect either meteor. **Illumination** isolates that whole event, including any fragments. Physical uses natural gain. Inspect and the A/B lenses stay private. **Back to observation** restores both contributions. Switching Enhanced changes the meteor image and leaves environmental lighting at natural gain.

### Eight lighting scenarios

Run `npm run check:authored` to generate the D files alongside the ten A files under the attempt’s `references/` directory. Each D file is an ordinary version 2 scenario. The [fixtures](../e2e/fixtures/lighting.ts) deliberately exaggerate a Geminid experiment to 1 kg. They demonstrate model behavior and give no estimate of real fireball frequency. D08 can produce a very bright scene.

| File | Look for                                                                             |
| ---- | ------------------------------------------------------------------------------------ |
| D01  | A single fireball on the original Chicago trajectory over the prairie.               |
| D02  | A fixed and a relative entry, 105 km north and south, with simultaneous peaks.       |
| D03  | An eastern flash followed 300 ms later by a western one over Mountain Valley.        |
| D04  | Magnesium and sodium line colors in the same sky.                                    |
| D05  | Two large fragmentation systems, each with 75 tracks, at quarter speed.              |
| D06  | A hidden head behind a ridge. Exaggerated emission still lights air above the ridge. |
| D07  | Four cardinal directions lighting different faces of the valley.                     |
| D08  | A stress case with 32 simultaneous fireballs around the prairie observer.            |

### What emits light

Only applied whole events illuminate the ordinary sky. A replacement suppresses the original and a deliberate copy contributes separately. The [observation sampler](../src/observer/landscape.ts) uses each event’s own spectrum, position and branch intensities at fractional UTC. Breakup flares follow the solved light curve. The 50 ms tapered shutter ends at most 50 ms after the last emission. The longer immediate wake, glare and train supply no extra energy. A dark event adds nothing. Horizon and terrain obstruction affect direct illumination differently from [scattered light](illumination-physics.md).

The same calculation runs on the [staged opening](../src/observer/scenarioActivation.ts) and [live frames](../src/observer/useObserver.ts). Seeking to a time rebuilds the exposure directly. Turning the camera or changing zoom while paused reuses the physical sample. The regular sky ignores inactive events and suspends authored images and lighting together above 1×. Pausing at any speed restores both. Flight, Train and Recovery keep their existing single-event controls. **Last meteor** still requires a qualifying in-view event. The detection model evaluates each source independently against the ordinary background and omits temporary glare from other meteors.

[Scientific checks](../src/observer/authoredLighting.test.ts) compare the combined field with isolated exposures, including dense, obstructed and spectrally distinct sources. The error denominator is the sum of absolute channel contributions to account for signed colors. [Browser checks](../e2e-authored/lighting.spec.ts) compare D02 from a controlled southwest view on both landscapes. With the heads outside the camera, the combined sky and terrain patches must brighten more than either source alone. The display compresses highlights, so the physical sum is tested before display processing. See [9D verification](milestone-9.md#9d-verification) for the measured limits.

## Determinism and verification in 9C.6

Run `npm run check:authored` at the project root with the locked packages and Playwright Chromium, Firefox and WebKit installed. The command builds the local source, checks its distribution and guides, exercises the physical and observer contracts, and builds the pinned 9C.4 revision from local Git history in a temporary checkout. The checkout uses `npm ci` and needs the locked packages available. The test servers listen on loopback. No account or deployment is involved.

The [runner](../tools/release/authored.ts) keeps a new attempt in the ignored `release-evidence/` directory. Start with `summary.md`. A passing run includes `authored.md`, which links to measurements, portable skies and the paired images. The individual browser logs, JSON reports, original test attachments, source fingerprints and copies of both clients stay in the same attempt. Preserve failures when rerunning. A zero exit establishes a complete local pass. A failure exits 1. Missing prerequisites or incomplete coverage can return 3. A pass cannot publish an application.

### Reference skies

In a compatible M9 build, choose **Explore → My scenarios → Open scenario file** and select one of the ten A files under `references/`. Use **Explore → Authored meteors** to find individual events. **Watch** frames a luminous flight. **Inspect** remains available for hidden and dark events. Opening replaces the current observation after approval. Save a personal copy to keep a variation.

| File                    | What to check                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01 · Opening flash     | The 316 mg replacement suppresses exactly one generated Chicago Geminid. Check the [combined minute](#combined-observation-in-9c4).                          |
| A02 · Summer lights     | A 316 mg Perseid peaks at 08:18:22.244 UTC. The upgrade journey separately creates a saved version, an updated working sky and a private trial.              |
| A03 · Identical twins   | Two 316 mg Geminids with different identities enter together. Change only the observer seed from 7 to 1 and compare the simulated detections.                |
| A04 · Fragment cascade  | A breakup and five erosion releases produce 15 tracks. Ten are active at the emission peak. The combined flight contributes one candidate.                   |
| A05 · Sodium trail      | The enriched composition, material emission and applied optics change the recorded color. The mass history and optical power still match A01.                |
| A06 · Distant crossing  | The 300 km placement enters at +59.500 s and peaks in the following minute. The 670 km example tests a low path. Both lie outside the local sampling region. |
| A07 · Silent sky        | Compare zero emission, an entry hidden by Mountain Valley and one below the geographic horizon. All three remain inspectable.                                |
| A08 · Seasonal crossing | A winter Geminid shares the sky with a Perseid scheduled relative to the start. Their source showers remain independent of the generated stream.             |
| A09 · Moving schedule   | One early event, a fixed replacement and a delayed copy exercise pre-start access, partial overlap and entry-time changes.                                   |
| A10 · Full collection   | 32 individually identified crossings spaced five seconds apart exercise repeated preparation and resource recovery.                                          |

The separate `budget.emberwane.json` intentionally exceeds the trajectory budget. It should be refused during preparation. The ten normal examples are generated by the [test builders](../e2e/fixtures/authored.ts). Each file carries its applied inputs and opening. The accompanying measurement JSON is a test report and cannot be opened as a sky.

### What must remain stable

| Change                                               | Expected effect                                                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pan, zoom or change display gain                     | The physical solution, report and reference detections stay the same. The camera determines which event the visitor witnesses.                                  |
| Advance, skip, rewind or seek                        | At matched UTC instants, recover the same event identities, branches, physical samples and immediate light history. Existing playback speed limits still apply. |
| Change the generated seed, mass cut, model or shower | Recalculate the surrounding population. Keep applied events and suppress only the exact original of each replacement when it returns.                           |
| Change the observer seed                             | Keep physical samples and probabilities. Re-evaluate the seeded outcomes.                                                                                       |
| Change site, terrain or conditions                   | Keep the applied definition. Recalculate local membership, obstruction and visibility at the site.                                                              |
| Shift the configured start                           | Preserve absolute crossings. Recompute offsets from the new start. Moving the opening or working cursor alone leaves both schedules intact.                     |
| Relocate or change applied physics                   | Prepare the changed solution and recompute its appearances in reports. Keep its identity, source and replacement claim.                                         |
| Rename, duplicate or transfer                        | A rename keeps the solution. A meteor duplicate has a new ID. A scenario copy or file transfer keeps the event IDs.                                             |

**The close call.** For A03, both reference-field probabilities are 0.9761010661919585. At observer seed 7 the replacement draws 0.9761291994946077, just above the threshold. It misses while the companion is seen. At seed 1 both are seen. Use the unrounded comparisons. The expected count for the pair stays at about 1.9522. The statistical observer evaluates both roots independently even when the picture looks like a single flash.

**The time boundary.** The [scientific suite](../src/observer/authoredDeterminism.test.ts) compares 30, 60 and 120 Hz sampling with irregular wall times including a 430 ms gap. Each schedule visits the same full-precision instants, including breakup boundaries. Direct seeks leave the current minute before returning in reverse order. The suite also checks entry and peak ownership in adjacent minutes, the 12 s marker boundary and expiration of the 180 ms immediate light history. The [live observer test](../src/observer/authoredSky.test.ts) checks the flights sent to the renderer while looking away and recovers both source directions after rewinding.

**Scientific references.** The [recorded expectations](../tools/release/authoredCases.ts) come from the 9C.5 implementation. They detect changes to the model and are separate from observational calibration. Compare exact entry identities and emission times. Allow 10⁻⁷ relative error in optical power and 10⁻⁸ absolute error in the maximum received magnitude. Flight's cursor magnitude at emission peak may differ from the brightest received light. Review changes to the model and its compatibility revisions before changing any expectation. There is no automatic reference update.

### Interpreting visual and recovery evidence

[Visual replay](../e2e-authored/visual.spec.ts) loads the packaged application through the normal file picker. It sets a controlled opening at the chosen peak, 8° field of view, enhanced display and still surroundings. The A cases disable Environmental flashes to isolate direct heads and wakes. A flights-off image provides a background control. A visible case must add light near the center. The hidden terrain control must match its background. The camera turns away, skips forward, rewinds and resets to the opening. Compare the direct and recovered observation crops, then the centered Flight crops where visible. The observation timer shows whole seconds. The inspector supplies the millisecond reading.

Chromium covers eight views. Firefox and WebKit each repeat the opening flash, twins, breakup and material spectrum. Compare exact crops only within the same engine and settings. Across engines compare matching source files, openings, event IDs and measured readouts. A04 also compares one fragment's peak with the whole flight and retains the whole-event detection chance. A03 doubles the integrated direct light before display processing. Image brightness need not double. [9D](#environmental-flashes-in-9d) separately exercises atmospheric and terrain illumination.

[Collection recovery](../e2e-authored/lifecycle.spec.ts) checks the full list after a WebGL interruption and after refusing an over-budget replacement. The test observes worker starts and termination. Retained sizes count trajectory buffers in one prepared collection. They exclude object overhead, graphics resources, a parked observation and any separate candidate during preparation. Browser opening times include the UI handoff. They are local measurements without a performance threshold.

[The upgrade test](../e2e-authored/upgrade.spec.ts) writes through 9C.4 at a disposable origin, closes Chromium and serves the candidate at the same origin. It checks the actual loaded scripts, both old event shapes and the original stored rows before editing. A rename and separate copy produce a new file for a fresh recipient. Keep the [9B.4 reader and broader persistence checks](scenario-storage.md#persistence-qualification-in-9b6) as a separate command.

## Verification and next steps

Run `npm test -- src/scenarios/meteors src/observer/authoredMeteor.test.ts src/observer/skyIntegrity.test.ts` for the focused checks. [Identity tests](../src/scenarios/meteors/identity.test.ts) include both reference crossings and the two measured Perseid trials from [9B.6](milestone-9.md#9b6-verification). [Validation tests](../src/scenarios/meteors/validation.test.ts) cover incompatible revisions and malformed definitions. The [Flight cases](../src/observer/authoredMeteor.test.ts) exercise selection, superseded replies, physical reconstruction and spectral agreement. `npm run check:replay` requires the identity cases alongside generated replay.

Run `npm test -- src/observer/meteorSchedule.test.ts src/observer/authoredSky.test.ts src/persistence/authored.test.ts` and `npm run test:e2e -- e2e/authored.spec.ts` for working sky, restoration and failure cases. Run `npm test -- src/scenarios/authoredFile.test.ts` and `npm run test:e2e -- e2e/authored-files.spec.ts` for collection boundaries, protection and access. `npm run check:production` includes an [authored browser restart](../e2e-production/authored.spec.ts). `npm run check:transfer` verifies downloads across Chromium, WebKit and Firefox. See the [9C.1 results](milestone-9.md#9c1-verification), [9C.2 results](milestone-9.md#9c2-verification), [9C.3 results](milestone-9.md#9c3-verification), [9C.4 results](milestone-9.md#9c4-verification), [9C.5 results](milestone-9.md#9c5-verification) and [9C.6 qualification](milestone-9.md#9c6-verification). [9D verification](milestone-9.md#9d-verification) covers the new lighting. [9E](milestone-9.md#9e-aurora-visual-research-and-artistic-direction) is next.
