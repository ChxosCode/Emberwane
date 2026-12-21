# 9C — Authored meteors

[Milestone tracker](milestone-9.md#9c-authored-meteors-and-experiment-application) · [Product decisions](roadmap.md#apply-to-sky) · [State inventory](scenario-state.md) · [Scenario library](scenario-storage.md)

**9C.5 complete.** [Manage and share authored meteors](#manage-and-share-in-9c5). [Observe and compare generated and authored meteors](#combined-observation-in-9c4). [Schedule, duplicate or relocate an applied meteor](#scheduling-and-placement-in-9c3). A completed Flight experiment can become part of the current observation, play alongside the generated shower and survive a browser restart. Unapplied edits stay private. See [verification](milestone-9.md#9c5-verification).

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

The initial limits are 32 events and 32 MiB of retained trajectory buffers per working sky. Both apply. These are provisional guards for interactive use. Buffers exclude object overhead, renderer resources and any simultaneously parked sky. A failed preparation never truncates the collection. Revisit the cost of overlapping systems in 9D.

[Ordinary playback](../src/observer/useObserver.ts) suppresses the original throughout the shutter history, merges active solutions with generated flights, and uses the same set for drawing, pointing and Last meteor. The [light integrator](../src/simulation/flights/exposure.ts) uses each event’s own emission source. A private preview replaces the selected authored flight once. [Optical batches](../src/renderer/flights.ts) can apply an independent head profile while keeping exposure and gain with the observer. Environmental flashes in ordinary playback remain scheduled for 9D.

## Combined observation in 9C.4

Try the opening Chicago observation. Pause, rewind ten seconds, expand **Geminids** and choose **Inspect** beside the featured meteor. In **Experiment → Physical**, enter 316 mg. **Apply to sky** as a replacement and choose **Back to observation**. The original Empirical meteor has been replaced by the applied Thermal trial. A later private edit stays out of these readings until you apply it.

| Surface                    | What qualifies                                                                                           | Which instant opens                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Local entries              | Atmospheric crossing within 150 km of the point above the site at entry altitude, including dark meteors | Entry for a marker, emission peak for a luminous Flight       |
| Brightest geometric peak   | Highest local received intensity at each flight's own emission peak, before atmospheric extinction       | Emission peak                                                 |
| All sky                    | A luminous flight with a nonzero chance somewhere on the unobstructed path                               | The tick marks peak emission. Inspect opens at best contrast. |
| Brightest received         | Strongest light reaching this site after extinction and terrain, even if detection chance is zero        | Maximum received light                                        |
| Most detectable            | Highest chance if watching the best part of a path                                                       | Best contrast                                                 |
| Find a meteor and Sighting | A simulated detection in the fixed reference field                                                       | Best contrast inside that field                               |
| Last meteor                | A qualifying event encountered by the camera                                                             | The retained witnessed instant                                |

**Reading the marks.** Squares mark authored events. Diamonds identify reference detections. A tick can carry both. The two pickers name an authored event's source shower and distinguish simultaneous entries by their stable order. Selecting an authored entry shows its applied mass and speed. Original stream quantities are labeled separately. Clicking the sky selects the nearest qualifying meteor within 20 CSS pixels. Apparent brightness and stable identity settle ties. Flight opens at the brightest qualifying sample of that meteor within the hit area. Use the picker or previous and next controls to reach coincident meteors individually.

**Reading the totals.** For this replacement, Local entries shows 23 generated and one authored crossing. All sky shows 72 generated and one authored candidate. Expand **Detection breakdown**. The remaining generated candidates contribute 0.59 expected detections and zero simulated sightings. The replacement contributes 0.98 expected detections and one simulated sighting. The combined result is 1.57 expected and one simulated. The app sums unrounded probabilities. The original unedited observation had 1.42 expected and one simulated. Removing a replacement releases its claim if the original generator still supplies it.

**Repositioning the same meteor.** Set its entry to 08:02:19.500 UTC on December 14, 2026. The configured start is 08:01:20 UTC. The crossing belongs to the first minute. The emission peak at 08:02:20.739 belongs to the next. Try 300 km north of the site. The flight drops out of Local entries but remains an all-sky candidate. Placement Preview checks both kinds of membership. Ground distance differs from the local sampling chord at entry altitude.

**What stays independent.** The simulation seed, minimum mass, sky model and population options control generated meteors. Authored meteors use their own applied trials. A changed site, horizon, atmosphere or observer can alter visibility. Camera movement and display gain leave the calculated report intact. Shower activity, flux, mean stream speed and nominal ZHR continue to describe the generated shower. A dark or hidden event remains available in **Explore → Authored meteors**. The [reference observer](sightings.md#reading-the-timeline) evaluates distinct overlapping meteors independently, even if a person might perceive a single flash.

**Playback and navigation.** Pause or use 1× or slower for authored light. An Empirical observation keeps its scheduled all-sky reports through 60×. Numerical observations retain the existing 1× report limit during playback. Choosing a search result opens the selected flight paused. An explicit visit before the configured start permits searching forward through that earlier interval. Time windows remain anchored to the configured start.

### Reporting implementation

The [local entry view](../src/observer/entries.ts) combines prepared crossings with the filtered generated arrivals and sorts by UTC then stable ID. Marker history includes the preceding 12 seconds. The numerical worker ranks only generated local entries and returns a verified winner ID and positive geometric intensity, or no winner. The [local comparison](../src/observer/flights.ts) uses each authored solution's own peak, counting the flux of surviving fragments together.

The [observation report](../src/observer/authoredReports.ts) combines the validated worker sample with prepared authored solutions. The generated sample retains its brightest below-threshold event separately when necessary. The final ranking, candidates, detection totals and neighboring searches use peak UTC and stable ID. An authored root counts once regardless of fragment count. The [report consumer](../src/observer/useSkyReport.ts) yields between assessments after about 3 ms of work. It cancels obsolete work before publication. Changing the collection, site or terrain replaces the assessment cache. Updating conditions re-evaluates the matching flights. The worker receives the generated exclusion IDs and never needs the authored trajectory buffers.

Run `npm test -- src/observer/authoredReports.test.ts src/observer/useSkyReport.test.ts src/observer/inspectionView.test.ts` and `npm run test:e2e -- e2e/authored-observation.spec.ts`. See [verification](milestone-9.md#9c4-verification).

## Manage and share in 9C.5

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

[Portable file rules](scenario-storage.md#file-contract) describe the byte limits, version checks and privacy boundary. Site substitution and preview at another location remain planned for 9H.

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

## Verification and next steps

Run `npm test -- src/scenarios/meteors src/observer/authoredMeteor.test.ts src/observer/skyIntegrity.test.ts` for the focused checks. [Identity tests](../src/scenarios/meteors/identity.test.ts) include both reference crossings and the two measured Perseid trials from [9B.6](milestone-9.md#9b6-verification). [Validation tests](../src/scenarios/meteors/validation.test.ts) cover incompatible revisions and malformed definitions. The [Flight cases](../src/observer/authoredMeteor.test.ts) exercise selection, superseded replies, physical reconstruction and spectral agreement. `npm run check:replay` requires the identity cases alongside generated replay.

Run `npm test -- src/observer/meteorSchedule.test.ts src/observer/authoredSky.test.ts src/persistence/authored.test.ts` and `npm run test:e2e -- e2e/authored.spec.ts` for working sky, restoration and failure cases. Run `npm test -- src/scenarios/authoredFile.test.ts` and `npm run test:e2e -- e2e/authored-files.spec.ts` for collection boundaries, protection and access. `npm run check:production` includes an [authored browser restart](../e2e-production/authored.spec.ts). `npm run check:transfer` verifies downloads across Chromium, WebKit and Firefox. See the [9C.1 results](milestone-9.md#9c1-verification), [9C.2 results](milestone-9.md#9c2-verification), [9C.3 results](milestone-9.md#9c3-verification), [9C.4 results](milestone-9.md#9c4-verification), [9C.5 results](milestone-9.md#9c5-verification) and [remaining work](milestone-9.md#9c-authored-meteors-and-experiment-application).
