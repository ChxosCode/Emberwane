# 9A — Scenario architecture and simulation state

[Milestone 9 tracker](milestone-9.md#progress) · [Scenario decisions](history/roadmap.md#what-a-scenario-keeps) · [Current architecture](architecture.md#ownership)

**9A complete · December 19, 2026.** The observer can [capture](#observation-capture-in-9a3) and [open](#scenario-activation-in-9a4) a scenario in memory. See the [state inventory](scenario-state.md) for input ownership. [Replay verification](#deterministic-replay-in-9a5) covers both showers. The [9B.1 repository](scenario-storage.md) stores these values separately from private checkpoints. [9B.3a](scenario-storage.md#workspace-contracts-in-9b3a) adds version 2 private checkpoints. [9C.2](authored-meteors.md#local-compatibility) adds version 2 skies and version 3 checkpoints for authored events. [9C.5](authored-meteors.md#manage-and-share-in-9c5) uses a version 2 file for these skies. These original generated-only definitions and files retain version 1. See [9B.3b capture](scenario-storage.md#live-workspace-capture-in-9b3b) and [9B.3c reconstruction](scenario-storage.md#workspace-reconstruction-in-9b3c) for the private workspace API. [9B.3d](scenario-storage.md#automatic-checkpointing-in-9b3d) connects that capture API to a separate automatic writer. [9B.3e](scenario-storage.md#resume-work-in-9b3e) adds the reviewed handoff and recovery interface.

**Atmosphere compatibility.** The [Phase B rules](scenario-storage.md#clear-sky-compatibility) take precedence for new skies. The observer supplies `sky.atmosphere = 2` at creation. The same field travels with every preview, capture and restored opening. Only original skies omit it. The scenario and file format is 4 with any combination of optional phenomena. Private work uses checkpoint 5.

## Scenario values in 9A.2

Use `createScenario` for new inputs. Pass an entire recorded definition to `resolveScenario` to check it against the installed resources. Removing old revisions and stamping the inputs again would defeat the compatibility check.

| [Type](../src/scenarios/types.ts) | Purpose                                                                                                                                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ScenarioValues`                  | The committed `sky`, requested `presentation` and chosen `opening`. All fields are explicit. See the [input ranges](scenario-state.md#sky-inputs) and [presentation rules](scenario-state.md#presentation-and-local-preferences). |
| `Scenario`                        | An independent, deeply frozen copy with `formatVersion` and `compatibility`. Only this part is portable.                                                                                                                          |
| `ScenarioResult`                  | Success returns the scenario and a separate `resolved` object with borrowed shower and landscape definitions and the calculated `openingUtcMs`. Failure returns issues without a partial sky.                                     |

For example, given complete inputs named `values`, choose an opening 80 seconds after the configured start and check a copy.

```ts
const created = createScenario({
  ...values,
  opening: { ...values.opening, time: { kind: 'relative', offsetMs: 80_000 } },
})
if (created.ok) {
  const replay = resolveScenario(structuredClone(created.scenario))
  if (replay.ok) console.log(replay.resolved.openingUtcMs)
  else console.warn(replay.issues)
}
```

For a new paused opening at a fixed UTC, `openingAt(utcMs, view, rate)` copies the camera and defaults the rate to 1×. Pass these inputs through the constructor for validation. Neither construction nor resolution changes the live observation, starts a worker or loads an asset.

### Validation and errors

The [reader](../src/scenarios/validation.ts) checks the original plain data before any conversion could discard a field or change an invalid number. It checks finite values and editor limits without rounding positions to displayed precision. A manual magnitude limit of zero differs from automatic `null`. Motion suggestions distinguish `null` (automatic), `false` and `true`. The recipient retains local control.

Lookup checks the selected mass cut, support across all populations and availability of population defaults. An Empirical observation can retain an inactive profile and breakup choice. Selecting Classical makes material relevant. Only Thermal uses the breakup setting.

Each issue includes a field path, a stable code and an explanation. The root path is `$`. Callers can highlight `sky.minimumMg` or `opening.time.offsetMs` without parsing prose.

| Code                               | Example                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------------- |
| `missing`, `unexpected`, `invalid` | An absent seed, a private experiment, an accessor or an out-of-range angle.            |
| `unsupported-format`               | The recorded scenario structure has an unsupported version.                            |
| `unknown-resource`                 | The requested shower or landscape is unavailable.                                      |
| `unsupported-choice`               | The shower excludes the selected mass cut or one population lacks the requested model. |
| `incompatible-revision`            | The arrival version is unavailable or a required dependency differs.                   |

### Time rules

The [time helper](../src/scenarios/time.ts) resolves a fixed `utcMs` or a signed `offsetMs` from `sky.epochUtcMs`. The configured start anchors the arrival grid and requires whole UTC milliseconds in 1900–2100. Opening and event positions preserve fractional milliseconds. Always calculate from the start, independently of previous resolutions and the private cursor.

| Rule                        | Start 08:00:00 | Start moved to 08:05:00 |
| --------------------------- | -------------- | ----------------------- |
| Fixed at 08:01:20 UTC       | 08:01:20       | 08:01:20                |
| Relative +80 s              | 08:01:20       | 08:06:20                |
| Future relative event +90 s | 08:01:30       | 08:06:30                |

An opening can cross midnight or the editor's year boundaries. At the extreme limits of the [UTC clock](../src/astronomy/time.ts), opening validation reserves one day on either side. [Ephemeris sampling](../src/astronomy/ephemeris.ts) reaches into the following day and trajectory calculations need earlier instants. The generic `resolveTime` helper checks the instant alone. It schedules no events.

## Compatibility revisions

The [compatibility checks](../src/scenarios/compatibility.ts) derive dependencies from the configuration. The application supplies the trusted catalog. A scenario cannot opt out of a required check. Maintain these revisions when the corresponding behavior changes.

| Recorded dependency                                         | When to change it                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatVersion`                                             | Version 1 carries a generated sky. Version 2 adds a nonempty collection of authored meteors. [Version 3](scenario-storage.md#aurora-in-9g) adds a configured aurora with an optional authored collection. All remain readable.                                                   |
| `sky.shower.id`, `sky.shower.version`, `calibrationVersion` | Follow the [shower rules](showers.md#versioning-rules). Check arrival identity separately from calibration. A changed calibration for the selected definition requires review even when entry IDs match.                                                                         |
| `generator`                                                 | Change the [arrival generator token](../src/simulation/arrivals/index.ts) for incompatible sampling or partitioning. It also appears in generated entry IDs.                                                                                                                     |
| `sharedScience`                                             | Increment for incompatible changes to ephemerides, transmission, detection or other shared calculations.                                                                                                                                                                         |
| `flightModel`                                               | Increment only the affected solver in `currentCatalog.flightModels` for a change confined to its implementation. A Thermal-only update can change a new comparison while a saved Empirical sky remains compatible. Temporary suspension at 60× leaves the selected model intact. |
| `material`                                                  | Numerical models use the sorted set of [effective material keys](../src/simulation/materials/index.ts), including sampler and profile versions. Empirical records `null`.                                                                                                        |
| `breakup` and `emission`                                    | Maintain the [structure revision](../src/simulation/fragmentation/settings.ts) for Thermal with active breakup and the [emission revision](../src/simulation/emission/index.ts) for Spectral. Inactive dependencies are `null`.                                                  |
| `sky.landscapeId`, `obstructionRevision`                    | Increment the [horizon revision](../src/landscapes/registry.ts) for a change in silhouette, projection or orientation. Compatible artwork may advance `appearanceRevision` alone. Quality stays local.                                                                           |

Developers maintain the scientific revisions independently of the app version and Git history. An unrecognized mismatch fails before activation. The [9A.2 tests](milestone-9.md#9a2-verification) cover changes to one dependency at a time.

## Observation capture in 9A.3

[The live observer](../src/observer/useObserver.ts) exposes one synchronous operation. Call it when a snapshot is needed. It returns an independent scenario in memory. Capture makes no storage request. A caller can pass the returned scenario to the [local repository](scenario-storage.md#repository-operations).

```ts
const first = observer.captureScenario()
if (first.ok) {
  // Later edits can update the sky while preserving the entire chosen opening.
  const later = observer.captureScenario(first.scenario.opening)
  if (later.ok) console.log(later.scenario.opening)
} else if (first.reason === 'invalid') {
  console.warn(first.issues)
} else {
  console.warn(first.message)
}
```

With no argument, the new opening uses fixed UTC, the observation camera, its vertical field of view and its playback rate. Autoplay defaults to false. The live observation keeps playing if it was playing. After activation, capture keeps the active opening by default. Pass a different opening explicitly to override it. Capture preserves the entire rule, including a relative offset, framing, rate and autoplay. It never infers a new offset from the working cursor.

### Choosing the source

| Context                                         | Captured inputs                                                                                                                                                                                                                               |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordinary observation                            | Use committed settings and the last presented instant from [ObservationTime](../src/observer/observationTime.ts). An explicit seek supplies its destination even while numerical coverage is pending. The configured epoch remains unchanged. |
| Camera turn                                     | Copy the current view at the request. A turn through 75° on its way to 120° captures 75° and continues to its destination.                                                                                                                    |
| Guided visit                                    | Use the active example, including its chosen layers. Exclude the previous observation parked before Explore.                                                                                                                                  |
| Flight, Train or Recovery                       | Use the sky that **Back to observation** would restore. Keep its parked UTC, camera, rate, landscape, conditions, paths, enhancement and layer switches. Read current shared presentation choices. Never leave the study or apply the trial.  |
| Settings draft, quality swap or fast navigation | Keep the committed values. An enabled numerical layer suspended at 60× stays enabled. The display tier and the suspension are temporary.                                                                                                      |

For example, switching to Mountain Valley during Flight and hiding planets gives two different kinds of change. If the parked sky was Open Prairie, capture records Open Prairie with planets hidden. This matches returning from Flight. A guided fireball trial remains private, even when its flash fills the inspection view.

The [capture adapter](../src/observer/scenarioCapture.ts) maps only the declared fields into `createScenario`. It checks an injected shower against the registered definition before assigning its revisions. Identical public keys alone cannot establish that two definitions match. The result includes only the portable scenario on success. There is no background copying, second store or queued retry.

### Availability

| Failure reason | When to try again                                                                                                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `not-ready`    | Wait for the first usable sky or graphics recovery.                                                                                                                                                                                       |
| `demo`         | Start a UTC observation. The fictional demo has only elapsed time.                                                                                                                                                                        |
| `transition`   | Finish, retry or cancel the observation or landscape change. This includes a deferred horizon and a guided inspector whose [module](../src/observer/useWorkspaceModules.ts) is still loading or has failed, even if the physics is ready. |
| `invalid`      | Review the returned field issues. Examples include an unregistered definition, changed calibration under a public key or invalid supplied opening.                                                                                        |

A failed request returns immediately and leaves all work in place. After recovery the caller must make a fresh request. Optional sky details, a quality-only replacement or a private calculation on an established sky do not by themselves block capture.

### Motion suggestions

[Twinkling](../src/observer/useStars.ts) and [grass movement](../src/observer/useLandscape.ts) expose intent separately from visible motion. Untouched controls produce `null`. Explicit on and off choices produce `true` and `false`. A breeze requested on Open Prairie remains a suggestion on Mountain Valley. An automatic still sky under reduced motion never becomes an explicit off choice. Device preferences remain local.

See the [capture verification](milestone-9.md#9a3-verification) and [behavioral contracts](scenario-state.md#behavioral-contracts). See [scenario activation](#scenario-activation-in-9a4) for installation and recovery.

## Scenario activation in 9A.4

Use the [observer](../src/observer/useObserver.ts) or the mounted [App component](../src/App.vue) to replace a live sky with an in-memory scenario. Capture remains synchronous. Activation returns a promise. The [9B.2 library](scenario-storage.md#saving-and-opening-a-sky) calls this operation after validating the local record and protecting unsaved changes. The mounted component API stays in memory.

```ts
const saved = observer.captureScenario()
if (saved.ok) {
  // After exploring a different sky, restore the chosen opening.
  const result = await observer.activateScenario(saved.scenario)
  if (!result.ok) {
    if (result.reason === 'invalid') console.warn(result.issues)
    else console.warn(result.message)
  }
}
```

The caller can use `cancelActivation()` during confirmation or preparation. Escape also cancels preparation. The [activation controller](../src/observer/useScenarioActivation.ts) owns one request at a time. It reports `idle`, `confirming` or `preparing`. While a request owns the switch, capture returns `transition` and a second activation returns `unavailable`.

| Result        | What the caller can expect                                                                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ok: true`    | The destination drew at the resolved opening. It replaces the current observation. The result contains the validated scenario.                                                                            |
| `unavailable` | Start from an ordinary or ready guided UTC observation. Leave Flight, Train or Recovery first. Resolve a pending switch or graphics interruption before trying again. The demo uses elapsed time.         |
| `invalid`     | The [9A.2 reader](#validation-and-errors) returns field issues. No replacement prompt or asset request has begun.                                                                                         |
| `canceled`    | The user declined replacement or the request was canceled. Keep the previous sky and work, including a guided sky’s route back.                                                                           |
| `failed`      | A required resource, calculation or presentation failed. The original observation remains the source for recovery. If the graphics context was lost, wait for the existing recovery flow before retrying. |

### What changes on success

The operation asks for confirmation only when replacement would discard substantive edits. This includes the previous experiment behind a guided visit. Confirmation permits a successful replacement. A failed attempt still leaves that work accessible.

The clock holds the last presented instant throughout preparation. A three-second wait at 60× does not consume three simulated minutes. The renderer submits the exact opening before releasing the hold. Other active holds still apply. Failure or cancellation preserves the original play intent and rate.

Success ends any guided visit. The observer drops the previous selection, recent and featured meteor, saved experiment and pending navigation. **Reset view** restores the creator’s camera without changing time or transport. The configured epoch remains the minute grid origin even if the opening precedes it. The temporary earlier rewind range expires when playback reaches the epoch.

The observer retains the creator's complete opening rule for subsequent captures, including a relative offset, speed and autoplay. Moving the camera and advancing the clock leave that rule intact. A supplied opening can explicitly replace it for a new capture. Visiting a guide temporarily parks the active scenario association. Returning restores it. Starting a custom observation clears it and preserves the usual restart behavior.

The local viewer’s explicit motion choices take precedence. Reduced motion suppresses motion suggested by a scenario. A local twinkling override still works as before, and the breeze still requires Open Prairie and no reduced motion. Recapture preserves the suggestion independently of those effective settings. An explicit local edit while exploring an active scenario updates that choice for the next capture. The original immutable value remains unchanged.

### Preparing the opening frame

[Preparation](../src/observer/scenarioActivation.ts) uses the existing sky geometry, entry query, flight sampler, optics and renderer. It prepares values separately from the live observation so cancellation needs no second renderer and no public copy of private work.

| Destination                                    | Numerical preparation                                                                    |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Empirical or flights disabled                  | No numerical worker page.                                                                |
| Classical or Thermal, paused                   | Require the opening second, even at a selected rate above 1×.                            |
| Classical or Thermal, autoplay at 1× or slower | Require the opening second before advancing.                                             |
| Classical or Thermal, autoplay above 1×        | Use existing time navigation. Preserve the requested layer for pause or slower playback. |

A [short-lived worker](../src/observer/scenarioCoverage.ts) calculates one interval without speculative lookahead. An empty validated result is ready. A missing result is pending. The [sky buffer](../src/observer/skyBuffer.ts) checks physical inputs, opening UTC and mass cut. It transfers the full page once, including meteors that start later in that second. Aborting or finishing closes the temporary worker and its timer. Late replies cannot replace the active sky.

A same-landscape activation keeps the existing resources. For a new landscape, load its mask and the locally selected panorama tier. A High allocation failure permits one Compact retry using the same mask and prepared coverage. Optional Milky Way and lunar detail retain their existing fallback behavior.

The [renderer](../src/renderer/renderer.ts) keeps the previous texture and decoded image while a provisional texture is bound. The [sky lifecycle](../src/observer/useSkyLifecycle.ts) checks the opening draw before committing the swap. A failed draw rolls the texture back and redraws the old sky or invokes graphics recovery. Only success releases the previous panorama. This temporarily increases memory during a switch. See the [9A.4 measurements and verification](milestone-9.md#9a4-verification).

### Reconstructing a private workspace

[Workspace reconstruction](scenario-storage.md#workspace-reconstruction-in-9b3c) shares the activation lock, clock hold, landscape preparation and graphics checks. A workspace can have a different camera, sky time and active study from the portable opening. The [reconstruction adapter](../src/observer/workspaceRestore.ts) prepares numerical coverage for the active cursor when needed. The original opening remains available to Reset view and later scenario captures.

The [Flight queue](../src/observer/useSolutions.ts) can run in a separate scope. Reuse a prepared result only for the matching entry, material, breakup, previous solution inputs and requested settings. The old visit keeps its library association until the new editor has mounted and the renderer accepts the frame. Cancellation or failure releases temporary resources and restores the previous session. Reconstructing a snapshot does not acquire a library session. In the ordinary app, the [writer](../src/observer/automaticCheckpoints.ts) can flush the departing visit before the activation lock is taken. The manual replay fixture isolates capture and reconstruction from storage.

### Resuming reviewed work

The [library](../src/observer/useScenarioLibrary.ts) presents summaries without claiming private work. [Resume](../src/observer/resumeWorkspace.ts) validates the selected snapshot. After the required calculations and downloads, a final read verifies the same checkpoint identity, revision and parent revision. A stale choice returns to review. The provisional handle is released on cancellation or failure.

Only a successful restoration attaches the named record and the new editing session. This keeps the working sky’s original seed and opening separate from the saved definition, including after a temporary guide. If the two differ, updating the definition needs confirmation. A separate copy can preserve both.

## Deterministic replay in 9A.5

Run the qualification from the repository root with the pinned Playwright browsers installed. It uses the existing development fixture, its own loopback Vite server and cache, and one browser worker per engine. No production route or file exchange is involved.

```sh
npm run check:replay
```

### What the command proves

| Check                                                     | Inputs and method                                                                                                                                                                                                                               | Required result                                                                                                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Scientific replay](../src/scenarios/determinism.test.ts) | Both [reference crossings](scenario-state.md#two-known-crossings) with their default mass cuts under Empirical, Classical and Thermal. Compare a direct solve with restored motion at three exact instants during brightening, peak and fading. | Match the entry, motion and visibility through steady 60 Hz sampling, irregular 8/41/17/26 ms intervals, rewind and direct seeks in reverse order after leaving the cached minute.                          |
| [Gold references](../src/observer/goldReplay.test.ts)     | Independent pinned readings, cache eviction, worker interruption and a transferred Thermal trace.                                                                                                                                               | Keep the existing scientific tolerances and predictions.                                                                                                                                                    |
| [Live observer](../src/observer/scenarioReplay.test.ts)   | Capture with a narrow camera looking away, switch showers, reopen and check the Empirical flight passed to the renderer at the same UTC. Use the actual sky projection with controlled frames and a renderer spy.                               | A single matching trajectory exists outside the field of view. Rewind, turn and recover that entry. Repeated switches also preserve earlier openings, disabled layers and isolation of a discarded trial.   |
| [Browser replay](../e2e-replay/replay.spec.ts)            | Drive the mounted application, graphics and workers. Chromium covers both showers and all three models. Firefox and WebKit each cover both Empirical guides and the Thermal Geminid.                                                            | Recover the expected entry after the second pass. Compare the direct and recovered peak readings and centered image within each engine. Compare displayed measurements for each shared case across engines. |

### Watching the missed meteor

1. Pause the guide at its configured start. Set the desired model, inspect the local entry and record the peak. Use the **100 mg** mass cut for this browser journey to isolate Last meteor from nearby faint events. Both reference entries exceed it. The science tests retain the original 0.2 mg and 0.022 mg cuts.
2. Return to the guide. Set a 20° view toward the opposite horizon and capture it. Visit the other shower, reactivate the capture and check the actual UTC, camera angles, zoom, speed and model. A recapture alone could return the creator’s opening while the live cursor was wrong.
3. Play at 1× past the crossing. Confirm **Last meteor** is unavailable. Rewind ten seconds to the configured boundary, turn toward the path and watch the same interval again. The observer test separately confirms that the first pass contained the meteor.
4. Inspect **Last meteor**. Its initial cursor depends on when a frame caught the meteor. Jump to the model’s emission peak and center the meteor. Read the full entry ID and measurements from **Current view**. The peak timestamp must agree with the [original manifest](gold/pre-gold/manifest.json) at millisecond precision.

Compare received magnitude at the same cursor, and the reference chance and seeded outcome across the whole flight. The guided Perseids field points south. The Gold reference uses a north-facing field. Their detection results can legitimately differ. The science cases compare numerical optical power within 10⁻⁷ relative tolerance and received magnitude within 10⁻⁸ absolute tolerance.

At a matched viewport, zoom, orientation and survey state, compare 160 × 160 sky crops without the interface. Require a bright meteor core at the center so matching empty images cannot pass. Across engines compare the scientific readouts. Pixel comparisons stay within each engine. The browser checks cover selected desktop Playwright configurations. Native Safari, physical phones and persistent storage have separate acceptance criteria.

### Reading the evidence

The [runner](../tools/release/replay.ts) prints an ignored `release-evidence/<attempt>/` directory. Start with `summary.md` and `replay.md`. The latter links to the recovered sky crops. `measurements.json` pairs the direct and recovered readings. `manifest.json` records the commit, working tree state, source and lockfile hashes, engine versions and stage outcomes. Each browser report retains the original attachments. Failure traces and screenshots remain in that attempt’s engine directory.

As of [9C.1](authored-meteors.md#verification-and-next-steps), exit 0 requires all 20 focused Vitest cases (the original 12 and eight authored meteor identity and replay cases), all 12 browser journeys, six cross-engine comparisons and unchanged inputs. Exit 1 signals a failure. Exit 3 means evidence is incomplete or requires review. Missing browsers, required cases or captures cannot count as success. Preserve the original attempt and investigate failures before rerunning. This qualification is independent of [packaged browser checks](gold/verification.md#cross-browser-preparation) and cannot authorize publication.

For the authored collection, run [`npm run check:authored`](authored-meteors.md#determinism-and-verification-in-9c6). Its packaged journeys compare direct and recovered frames in ordinary observation and Flight, including two independent copies, fragment selection and custom emission. The [state contract](authored-meteors.md#what-must-remain-stable) separates changes to the generated stream, fixed or relative entry time, visibility and presentation.

## What belongs where

Keep a small, explicit TypeScript representation of the values needed to reconstruct the sky. A portable scenario contains the definition and its opening. Keep the personal workspace separately associated with the local copy.

| Owner                 | Intended contents                                                                                                                                                          | Behavior                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenario definition   | Configured UTC start, observing site, landscape ID, shower and model revisions, model options, mass threshold, physical and observer seeds, conditions and reference field | Determine what exists and what the modeled observer can detect. Applied event definitions travel with the sky. Aurora settings are optional in version 3. |
| Scenario presentation | Intentional layers, star appearance, spectral display, optics, enhancement and suggested motion defaults                                                                   | Respect local accessibility and motion choices. Presentation gain leaves measured light unchanged.                                                        |
| Opening               | Fixed UTC or signed offset, azimuth, altitude, vertical field of view, playback rate and autoplay                                                                          | First capture defaults to paused at the saved instant and view. Later saves retain a chosen opening unless the creator deliberately updates it.           |
| Private workspace     | Working cursor and camera, selections, panel state, pending edits, experiment inputs, Train and Recovery settings                                                          | Resume work locally. Export excludes this entire record. 9A establishes the separation. 9B owns durable restoration.                                      |
| Device and session    | Accessibility preferences, effective quality, temporary playback holds, viewport and navigation history                                                                    | Respect the recipient's capabilities and preferences. Keep these out of the scenario.                                                                     |
| Runtime               | Workers, pending requests, buffers, compiled histories, textures and caches                                                                                                | Reconstruct on demand. Never serialize these resources.                                                                                                   |

**Why a new representation?** The [existing bookmark](../src/observer/examples.ts) carries a full shower definition, selections, recent flights and a personal experiment. It omits [star preferences](../src/observer/useStars.ts). Its [capture path](../src/observer/useObserver.ts) finishes a camera transition. A direct copy would both disclose private work and omit visible choices. Select fields explicitly, copy nested inputs by value and make capture side-effect free.

Retain the active observer as the owner of live state. Capture a value at a specific instant and translate it back into existing observer inputs on open. Avoid a second reactive store that must track every movement in both directions. Use pure TypeScript for validation, resolution and schedule calculations. Keep Vue bindings, prompts and resource preparation at the application boundary.

## Time and navigation

| Operation              | Time and framing                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| Open scenario          | Use the creator's opening. Honor autoplay only after the target sky is ready.                              |
| Resume workspace       | Restore the creator's local place, which may be in a study. Keep the shared opening intact.                |
| Restart observation    | Keep today's explicit restart behavior, including 1× playback rate and centering an above-horizon radiant. |
| Leave a guided example | Return to the parked observation, including protected edits and playback intent.                           |

Use [ObservationTime](../src/observer/observationTime.ts) and the [playback clock](../src/observer/playback.ts). Capture the last presented instant or the destination of an explicit seek awaiting coverage. Exclude wall-clock anchors, computed frame times and temporary holds. A requested seek can supply a destination without making stale results valid. Keep the configured start and minute grid unchanged.

For example, set the start to 08:00:00, an opening to 08:01:20 and a working cursor to 08:06:12. A relative event at +90 s occurs at 08:01:30 in every case. A fixed event at 08:01:30 coincides with it. Shift the start to 08:05:00 and only the relative event moves to 08:06:30. Test a separate opening at 07:59:49. Permit just the necessary earlier interval until playback reaches the configured start. Reuse the existing boundary semantics.

**Capture policy.** Capture the active observation, including an explicitly chosen guided sky. Keep the example's return destination private. Within Flight, Train or Recovery, use the underlying observation and leave the trial, study lens and cursor in the workspace. Only **Apply to sky** in 9C promotes a trial. Keep the elapsed-time fictional demo separate from the first UTC-based scenario definition. Preserve its existing entry and return paths.

**An opening can miss its own meteor.** Above 1×, [numerical observation](numerical-sky.md) currently suspends the numerical meteor layer during playback. Record both the requested layer and the opening rate. Do not mistake temporary suspension for the creator switching flights off. For a numerical meteor showcase, recommend 1× or slower. The [9H preview](scenario-composition.md) flags faster playback. Test that pausing restores the requested layer.

## Compatibility and reproducibility

- Version the scenario structure separately from the scientific inputs. Resolve the shower ID and arrival version through the [registry](../src/simulation/showers/index.ts), then check the calibration revision, generator compatibility and supported model. Follow the [existing version rules](showers.md#versioning-rules). Store the effective choices rather than relying on future defaults.
- Preserve independent sources of randomness. Changing the observer seed may change a detection draw. It must leave generated arrivals and physical solutions intact. A later aurora seed must be independent of both. Keep the reference field azimuth independent of the camera.
- [9C.1](authored-meteors.md#identity-and-replacement) separates event identity from material, structure, empirical and observer draws. The [authored resolver](../src/scenarios/meteors/index.ts) validates the original crossing against its own stream. [9C.3](authored-meteors.md#scheduling-and-placement-in-9c3) resolves entry times against the configured start and transports a relocated ray from its source to a fixed point on the entry shell. Generated-only paths retain their existing lookup checks.
- For an existing file or record, resolve the recorded dependencies. Sort validated meteors by entry UTC and stable ID at the [scenario boundary](../src/scenarios/index.ts) so array order alone cannot mark an imported sky as edited. A rename changes the public definition and reuses the solved flight. Original, relocated and named definitions can coexist.
- Compare stable event identities and scheduled times exactly. Compare physical readings at the precision of their existing tests. The same vertical field of view covers different horizontal angles on different screens. Test the same direction and zoom, then check the composition separately in the [opening preview](scenario-composition.md#choose-the-opening). Keep reduced motion and landscape quality fallback local.
- Reject an unknown revision or unsupported combination before replacing the sky. Explain the mismatch. Do not silently substitute a different shower or model. A later migration can offer a separate upgraded copy.

## Opening safely

Use the [activation operation](#scenario-activation-in-9a4) for scenario replacement. The ordinary observation settings still use the explicit restart path. Release temporary holds only after the required resources and numerical coverage are ready. The [sky service](../src/observer/skyService.ts) and [response validation](../src/observer/skyValidation.ts) continue to reject late results.

### Recompute only what changed

| Change                              | Expected consequence                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Camera or opening view              | Reproject what the viewer sees. Preserve the observer's reference field, events and scientific results.      |
| Playback cursor                     | Query the requested interval. Preserve the epoch, schedule and identities.                                   |
| Observer seed or reference field    | Update relevant sighting outcomes. Preserve physical trajectories.                                           |
| Landscape horizon                   | Refresh obstruction and reports. Preserve reusable physical results.                                         |
| Site                                | Recompute local geometry, visibility and required coverage. Preserve the world positions of authored events. |
| Shower seed or version              | Refresh the generated stream. In 9C reconcile replacements by source identity.                               |
| Later auroral light or display tint | Modeled light affects directional visibility. A tint affects presentation only. Neither rerolls a meteor.    |

Use these as behavioral tests. Existing workers may retire or rebuild their caches for a new site. Equivalent physics does not require preserving the same worker or buffer.

## Implementation order

| Step | Deliverable                                                                                                           | Acceptance check                                                                                                                                                         |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 9A.1 | [State inventory](scenario-state.md) · Complete. See [verification](milestone-9.md#9a1-verification).                 | Both showers, a sky with flights hidden, a numerical case and a modified observation have reproducible expected results before changes.                                  |
| 9A.2 | [Scenario values and compatibility](#scenario-values-in-9a2) · Complete.                                              | Round-trip plain values in memory. Reject unsupported inputs. Verify absolute and relative scheduling against the same clock without introducing a general event engine. |
| 9A.3 | [Observation capture](#observation-capture-in-9a3) · Complete.                                                        | No camera jump, playback change, live reference alias, private experiment or temporary quality choice leaks into the capture.                                            |
| 9A.4 | [Scenario activation and restoration](#scenario-activation-in-9a4) · Complete.                                        | Success restores the chosen instant and framing. Cancellation, missing terrain, superseded loads and stale worker replies preserve the correct sky and work.             |
| 9A.5 | [Deterministic replay](#deterministic-replay-in-9a5) · Complete. See [verification](milestone-9.md#9a5-verification). | Recover each crossing after turning away, compare direct seeks with continuous playback and verify earlier openings, private work and return paths.                      |

See [9B](milestone-9.md#9b-scenario-library-and-persistence) for the library, [verified workspace recovery](scenario-storage.md#workspace-durability-in-9b3f) and [portable file exchange](scenario-storage.md#portable-scenario-files-in-9b4). [Authored playback](authored-meteors.md#preparing-and-presenting-the-working-sky) resolves replacements before composing the sky. [Combined observation](authored-meteors.md#combined-observation-in-9c4) keeps applied solutions beside the observer. The worker supplies validated generated sightings and local ranking intensity. Changing a private trial leaves the reporting inputs alone. Full overlap lighting and auroral rendering remain in their respective [M9 phases](milestone-9.md#progress).

## Agreed boundaries

1. Cover UTC observations. Keep the fictional demo independent.
2. Capture the underlying observation during inspection. Keep trial inputs, study lenses and working cursors private.
3. Carry intentional layers and appearance with the sky. Preserve explicit twinkling and breeze settings as [suggested defaults](scenario-state.md#motion-intent). Respect the recipient’s local overrides, accessibility preferences and quality settings.
4. Preserve the selected opening rule until the creator changes it. Default to fixed UTC and allow an offset from the configured start. Saving private progress leaves the opening intact.
