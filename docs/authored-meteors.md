# 9C — Authored meteors

[Milestone tracker](milestone-9.md#9c-authored-meteors-and-experiment-application) · [Product decisions](roadmap.md#apply-to-sky) · [State inventory](scenario-state.md) · [Scenario library](scenario-storage.md)

**9C.3 complete.** [Schedule, duplicate or relocate an applied meteor](#scheduling-and-placement-in-9c3). A completed Flight experiment can become part of the current observation, play alongside the generated shower and survive a browser restart. Unapplied edits stay private. See [verification](milestone-9.md#9c3-verification).

## Apply to sky in 9C.2

1. Choose **Explore → Inspect a Geminid → Experiment → Physical**. On a phone open **Tools** first. Enter 316 mg for Mass, commit the field and wait for the experiment to finish. To work only on color or appearance, choose **Start Thermal trial** before opening those editors.
2. Choose **Apply to sky**. Review the whole meteor, entry UTC and peak received light. Keep **Replace original meteor** or choose **Add as a separate meteor**. Additions default to five seconds after the original entry. Ten seconds and simultaneous entry are also available. An overlapping pair can look like one bright meteor.
3. Keep the sky appearance or explicitly take the optical settings from A or B. Confirm. Flight stays paused at the same offset from entry. The working sky now includes the event. Your saved scenario still has its previous contents.
4. Choose **Watch in sky** to frame the luminous path and play at 1× from about three seconds before the light appears. The camera remains free. Back to observation retains its usual return position. The saved opening is unchanged.
5. Choose **Explore → Authored meteors** to watch or inspect a creation by entry time. A dark meteor or one hidden by the horizon remains inspectable. If flights are disabled, **Enable flights and watch** turns them on explicitly. Pause or use 1× or slower to see authored flights.
6. Save locally with **Save underlying sky** during inspection or **Save current sky**, **Save changes** or **Save a copy** in Explore. **Open** uses the named version. **Resume** can return to a different working version and a later private trial.

| Action                  | Effect                                                                                                                                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loop experiment         | Play the private trial in Flight. A selected fragment changes the diagnostic view. The entire system is applied together.                                                                                                                                                  |
| View applied version    | Check the working meteor’s measurements while keeping the private preview.                                                                                                                                                                                                 |
| Update meteor           | Replace the applied definition with the reviewed trial, keeping identity, schedule, location and replacement relationship. By default retain the existing optical override.                                                                                                |
| Reset entire experiment | Clear the private trial and studies. Return an authored meteor to its applied baseline.                                                                                                                                                                                    |
| Restore original meteor | Confirm removal of the replacement. The original appears only if the active generator and mass filter supply it.                                                                                                                                                           |
| Remove meteor           | Confirm removal of an independent addition. Generated entries stay untouched.                                                                                                                                                                                              |
| Undo meteor change      | Restore the definitions from immediately before the last application, update, placement, duplication, removal or restoration. The single undo belongs to this visit and expires on a subsequent change, observation replacement or reload. It leaves explicit saves alone. |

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

Local entries, all-sky reports and their searches currently describe the remaining generated meteors. Replaced sources are removed before ranking or summarizing. Authored events remain in their chronological list regardless of their visibility or the shower mass cut. Full timeline and statistical integration is planned for 9C.4.

## Local compatibility

| Contents                  | Scenario | Checkpoint | File exchange                     |
| ------------------------- | -------: | ---------: | --------------------------------- |
| Generated sky only        |        1 |          2 | Version 1 file envelope           |
| Sky with authored meteors |        2 |          3 | Local only through this milestone |

The IndexedDB layout remains at version 1. Legacy version 1 checkpoints retain their read-only compatibility path. The [scenario reader](../src/scenarios/validation.ts) validates the event collection and scientific dependencies at the recorded revisions. The [workspace reader](../src/persistence/workspaceReader.ts) resolves an authored reference against its own working definition, independently of the current shower seed, population filter or site. A suppressed generated reference cannot stand in for its replacement.

The list identifies authored skies as local. The encoder refuses to export a partial file. An older, explicitly saved plain sky can still be exported without later working changes. Keep the original browser profile and site data until authored file exchange is available.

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

| Input         | Rule                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source        | Original shower ID and arrival version, seed, population, entry ID and crossing UTC. [Exact lookup](../src/simulation/arrivals/index.ts) reproduces that cell without a local region query. Version 1 uses the original Earth-fixed ray. Version 2 requires a closed placement record with signed latitude and longitude. |
| Schedule      | Default to the original absolute UTC. A signed offset uses the configured scenario start. Both rules refer to atmospheric entry in whole milliseconds, as required by the [solver](../src/simulation/physics/path.ts). Opening time, private cursor, peak and flight samples keep their own precision.                    |
| Physics       | The selected material profile and a complete Thermal experiment with mass, air-relative speed, bulk density, heat of ablation, luminous efficiency and optional breakup. An efficiency of zero is valid. The public and workspace readers share [editor limits](../src/scenarios/meteors/parameters.ts).                  |
| Color         | Broadband carries no spectral recipe. Line settings carry the group ratios, line share and evolution. Material emission carries the composition fractions, release preferences, line share and evolution. Dormant recipes stay private.                                                                                   |
| Appearance    | Inherit the sky by default. Explicitly selecting look A or B copies only optics, core width, envelope and glare. The active comparison tab alone has no effect.                                                                                                                                                           |
| Compatibility | Require the installed source shower, population and Thermal support. Check the arrival generator, shower calibration, shared science, Thermal solver and material key. Check breakup, composition, emission and appearance revisions only when used. Refuse incompatible revisions without substituting a new model.      |

The source ID can reveal the original seed, time and generator cell. Any eventual export must explain that event locations may remain recoverable even after changing the observer’s site. Unapplied drafts, material comparison controls, exposure, tracking, display gain, diagnostic lighting, surfaces, probes, graph state, previous trials, Train and Recovery remain private.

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

`resolveMeteorSet` provides chronological events, lookup by authored ID, replacement lookup by generated ID and a whole-Earth entry query. Its half-open interval includes the start and excludes the end. Only generated entries receive the shower mass cut. A changed observer site can hide an event without removing it. For later integration, apply the same claims before local filtering, exposure queries and report reduction. The [sighting minute](sightings.md#reading-the-timeline) belongs to the emission peak. Never use a list filtered by entry time as a substitute for peak or exposure coverage.

## Verification and next steps

Run `npm test -- src/scenarios/meteors src/observer/authoredMeteor.test.ts src/observer/skyIntegrity.test.ts` for the focused checks. [Identity tests](../src/scenarios/meteors/identity.test.ts) include both reference crossings and the two measured Perseid trials from [9B.6](milestone-9.md#9b6-verification). [Validation tests](../src/scenarios/meteors/validation.test.ts) cover incompatible revisions and malformed definitions. The [Flight cases](../src/observer/authoredMeteor.test.ts) exercise selection, superseded replies, physical reconstruction and spectral agreement. `npm run check:replay` requires the identity cases alongside generated replay.

Run `npm test -- src/observer/meteorSchedule.test.ts src/observer/authoredSky.test.ts src/persistence/authored.test.ts` and `npm run test:e2e -- e2e/authored.spec.ts` for working sky, restoration and failure cases. A fresh production build followed by `npm run check:production` includes an [authored browser restart](../e2e-production/authored.spec.ts). See the [9C.1 results](milestone-9.md#9c1-verification), [9C.2 results](milestone-9.md#9c2-verification), [9C.3 results](milestone-9.md#9c3-verification) and [remaining work](milestone-9.md#9c-authored-meteors-and-experiment-application).
