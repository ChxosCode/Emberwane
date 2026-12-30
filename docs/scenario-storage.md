# 9B — Scenario library and persistence

[Milestone tracker](milestone-9.md#9b-scenario-library-and-persistence) · [Scenario definition](scenario-architecture.md#scenario-values-in-9a2) · [Private state inventory](scenario-state.md)

**Historical milestone.** This page describes the earlier per-observation workspaces. [R3](saved-observations.md#previous-session) keeps these records available and uses the separate `previous` key in the existing `session` store for the current personal session.

**9B complete.** [Persistence qualification](#persistence-qualification-in-9b6) covers file exchange, private studies and application upgrades. [Workflow recovery](#workflow-integration-and-recovery-in-9b5) protects local edits and lets you review one unavailable autosave. [Portable files](#portable-scenario-files-in-9b4) transfer saved skies, including [authored collections in 9C.5](authored-meteors.md#manage-and-share-in-9c5). [Resume work](#resume-work-in-9b3e) reopens a private workspace in this browser.

**Authored compatibility.** Use [`npm run check:authored`](authored-meteors.md#determinism-and-verification-in-9c6) to exercise the 9C.4 writer, a version 3 private checkpoint and the upgrade to named meteors. A saved Perseid, an updated working version and a later private trial survive independently. The [9B.4 upgrade](#persistence-qualification-in-9b6) remains part of `npm run check:persistence`.

## Weather compatibility

[Phase E.1](cloud-integration.md) uses scenario and file version 5 and checkpoint version 6 for skies with configured clouds, including parked weather. Opening older skies preserves their existing versions. Only Phase B skies support the new configuration. A local quality preference never travels in a scenario.

## Clear-sky compatibility

[Phase B](clear-sky.md#compatibility-and-recovery) introduces scenario and file version 4 with an explicit atmosphere revision. New private checkpoints for these skies use version 5. Version 4 applies with or without an aurora and authored events. Older scenarios continue to use the preceding format rules below, including when exporting a copy with an inactive aurora omitted.

To upgrade a saved sky, choose **Save a copy → Use new atmosphere**. This copies only its stored definition into a separate record. Ordinary Save a copy continues to use the working sky. The database layout and prior version readers are unchanged.

## Composing a sky in 9H

[Edit the opening and preview the shared copy](scenario-composition.md). The applied opening lives alongside the working sky. Preview, framing checks and unsent export proposals stay temporary. Every download starts with a reviewed saved revision.

## Aurora in 9G

For the original atmosphere, a configured [aurora](aurora-controls.md) uses scenario format 3 and file version 3, with or without authored meteors. Off retains the configuration and its creative anchor. An unconfigured sky still uses the original version 1 or 2. Both versions remain readable. The private checkpoint version for an aurora sky is 4. The existing database and storage ownership policy are unchanged.

The file and library review show whether the aurora is enabled. Review includes exact creative anchor coordinates even when disabled. This position can reveal an earlier site. The recipient's quality setting remains local. A private seed draft, the worker, textures, illumination grids and derived histories stay outside the file. Restoring a scenario validates the whole definition before the first staged draw. Resuming a checkpoint uses its own working sky and cursor.

## Authored events in 9C.2

[9C.3](authored-meteors.md#scheduling-and-placement-in-9c3) keeps both local envelopes. The event reader accepts the original version 1 ray and version 2 with validated fixed coordinates. A timing rule alone needs no version change. Never down-convert a relocated ray when updating a Flight trial. Choosing Original location restores the original geometry. A named event uses version 3 with or without a placement. Removing a name reuses the matching unnamed version.

When an event moves, [rebind the retained trial](../src/observer/experimentHistory.ts) to the new incident state. Shift the Flight cursor and graph range by their offsets from entry and take the new applied peak. Keep Train and Recovery offsets relative to flight end. Recalculate private results on restoration. A copy has no claim on this work. The placement editor’s temporary draft and its calculated preview expire on dismissal.

[Apply to sky](authored-meteors.md#apply-to-sky-in-9c2) changes the working observation and schedules a private checkpoint. An explicit save includes the applied definitions. The named opening remains independent. A later preview, private diagnostics and solver buffers never enter that saved definition.

[Local compatibility](authored-meteors.md#local-compatibility) adds version 2 scenarios with an authored collection and version 3 checkpoints for those working skies. Generated skies keep the established version 1 definition and version 2 checkpoint. An earlier client cannot open a newer record. The store layout stays at version 1. The library shows the number of meteors in a saved sky and in its working checkpoint when either has authored events. A difference in applied settings can also change the working sky without affecting the count.

## Saving and opening a sky

Choose **Explore → Save current sky**. The clock and any automatic turn hold at the visible frame. The name form suggests a shower or night sky and landscape. Matching names are allowed. Rows with matching names and their delete confirmations show a short local sky ID and local save time. The ID prefix grows as needed to distinguish copies saved in the same minute. Review the opening UTC. If the meteor has passed, choose **Scenario → Frame for opening · 3 s lead** before saving. The initial default is a paused opening with the current camera, field of view and speed. Explicit opening rules take precedence.

| Action         | Effect                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save changes   | Update the linked definition, keeping the original opening rule unless you applied a new one. Ordinary panning, zoom, speed and time changes leave the saved version clean. |
| Save a copy    | Use live settings with the saved opening or the current paused view. **Use new atmosphere** instead copies the last saved definition.                                       |
| Duplicate      | Make a separate copy of the stored version from its row menu. Leave the current sky and private work in place.                                                              |
| Rename         | Update the title and revision while retaining any changes to the live sky.                                                                                                  |
| Delete         | Confirm removal of the named record and its checkpoint. An active sky becomes unnamed and stays visible.                                                                    |
| Open or Reopen | Load the latest compatible saved sky at its opening. The observer commits the replacement only after a successful first draw. Reset view changes only the camera.           |

A guided example parks the original sky and its [local association](../src/observer/scenarioLinks.ts). Saving the example creates an independent record for the rest of the visit. Leaving restores the original association. Opening the saved copy later gives an ordinary observation with no visit history, featured replay prompt or onboarding. Starting a custom observation ends the visit and breaks the previous link.

In Flight, Train and Recovery, **Save underlying sky** uses the same parked observation as **Back to observation**. A first save binds the new record without activating a different sky or closing the inspector. Only an explicitly applied meteor joins ordinary playback. Return to observation to open another scenario. The fictional demo lacks an astronomical UTC and supports library management only.

### Protection and recovery

The [library controller](../src/observer/useScenarioLibrary.ts) checks committed sky and presentation values on demand. Reversing an edit clears the change indicator. Changes to working camera, playback, device quality, reduced motion or an experimental study leave the definition alone.

Before a destructive in-app switch, protect changed named skies, configured custom observations and substantive changes to ordinary unnamed skies. The current visit and its parked origin can each require a decision. **Save and continue** commits before proceeding. **Discard and continue** permits replacement without changing the saved version. **Cancel** keeps the original and its initiating surface. The observer separately checks for loss of experimental work. Showing a guide that parks the current sky is safe.

If another tab has updated the same record, save the variation separately or explicitly reload the newer record. Failure to write leaves the live sky available. Close a failed library view or retry. Only a successful transaction establishes a new association. [Automatic checkpointing](#automatic-checkpointing-in-9b3d) uses separate private records and does not update the saved opening.

## Portable scenario files in 9B.4

From a dated observation, open **Explore → My scenarios**. Return to Observation first if you are inspecting a meteor. A `.emberwane.json` file describes one sky. No account, upload service or connection to the sender’s library is involved.

**To share a sky**, save it explicitly, then choose **Share** on its Library row or **Share saved sky** in Scenario. Check the title, UTC and camera. Use **Review** beside **Exact coordinates** to check the proposed file before choosing **Download file**. Back or Cancel returns to the initiating view. The editable public title starts from the saved name. Changing it affects only the file. The browser chooses where to put the download. A download request cannot confirm that the person kept the file.

The review uses the stored definition, even when the current editor or an autosave has a different configuration. If the row changed before review, refresh the list. Once reviewed, the sky stays fixed through download even if another tab saves a new version. To include recent sky changes, cancel and use **Save changes** or **Save a copy** first.

**Anyone with the file can read its title and exact observer latitude, longitude and elevation.** Choose a public title. To share a different place, choose **Choose another location** and **Preview**. The copy keeps the exact selected site. For authored skies, expand **Review included meteors**. The public file carries names, timing rules, applied settings, source seeds and original crossing IDs. The source data reproduces the original entry location even for a relocated event. A custom placement includes exact coordinates, which may be those of a previous observer site. Changing the site alone cannot provide anonymity. Check the [retained geographic clues](scenario-composition.md#share-a-copy), including creative aurora anchors.

**To open a file**, choose **Open scenario file**, select one download, review it, then choose **Open sky**. Choosing the file alone leaves the current observation in place. On success the file replaces it as an independent observation. This ends a guided visit. Explore identifies the imported sky until it is saved or replaced. An unmodified file can be left without saving. Opening it again starts from the file’s opening, independently of local work.

- **Save a copy** creates a new local record even if the title already exists. Keep the creator’s opening or check **Use current time and view** for a new paused opening. **Reset view** returns to the opening camera without rewinding.
- Opening alone claims no checkpoint. A deliberate edit follows the normal [autosave rules](#automatic-checkpointing-in-9b3d). An occupied unnamed slot requires a decision. Save an independent copy to preserve both. A file cannot authorize editing a local record.
- A denied database connection still allows file viewing. If a save fails, keep the tab open while deciding how to retain edits. The original file stays unchanged.
- A valid sky can have daylight, a radiant below the horizon or hidden layers. The review presents viewing advice separately from compatibility. Above 1×, playback suspends numerical flights, including applied Thermal trials in an Empirical sky.

### File contract

The [file reader and writer](../src/scenarios/file.ts) use a single UTF-8 JSON object. These are the only four top-level fields.

| Field         | Meaning                                                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`        | Exactly `"emberwane-scenario"`                                                                                                                                                                  |
| `fileVersion` | Integer `1` for the original sky, `2` with authored meteors, or `3` with aurora settings and optional authored meteors. Require the corresponding scenario format.                              |
| `title`       | Reviewed single-line display title, at most 120 UTF-16 code units. The download filename uses a separate cleaned, bounded stem.                                                                 |
| `scenario`    | The entire [Scenario](../src/scenarios/types.ts) with its own `formatVersion`, sky, presentation, opening and required [scientific revisions](scenario-architecture.md#compatibility-revisions) |

The limits are 64 KiB for version 1 and 128 KiB for versions 2 and 3, including any UTF-8 BOM. Enforce the absolute cap before reading and again on the received bytes. Check the lower limit when the wrapper identifies version 1. Bound container nesting at four levels for version 1 and seven for versions 2 and 3, counting both arrays and objects. Reject malformed encoding, duplicate keys, extra fields, invalid numbers, missing resources and unsupported versions. Treat the title as text. File contents cannot select an external resource, supply executable logic or define a new model. A local database row, checkpoint or bare scenario object is not a file. Exports omit library IDs, timestamps of edits, write permissions, workspace positions, private experiments, drafts, renderer state and device preferences. The file keeps authored event IDs and the experiments applied to the saved version.

**Version 2.** A [collection](../src/scenarios/validation.ts) contains 1–32 events. Validate each event shape, original crossing and required scientific revisions, reject competing claims and duplicate identities, and order the validated collection by entry UTC and ID. Keep the original time rules. One invalid event blocks the file. The error identifies the event by position without exposing the supplied values. Opening or copying an entire scenario preserves each event ID. Duplicating a single meteor assigns a new ID.

**Version 3.** The [aurora reader](../src/simulation/aurora/config.ts) checks the model revision, numeric bounds, color choices, time anchors and placement. An included meteor collection follows the same validation as version 2.

Use `resolveScenario` for all versions. Preserve independent seeds, zero and automatic values, the original signed relative or absolute time rule, fractional milliseconds, playback intent, vertical field of view and the camera’s direction. A recipient’s display can change horizontal framing. Local motion preferences and graphics quality still apply. Compatible artwork changes are allowed. An unsupported scientific revision blocks the file without restamping it or substituting another model.

The [review](../src/observer/scenarioFileReview.ts) estimates conditions at the opening without launching a trajectory worker. Version 1 allows only installed showers, mass cuts and model combinations. After confirmation, [activation](../src/observer/scenarioActivation.ts) prepares the required horizon and landscape, reconstructs authored events sequentially with progress and cancellation, then prepares a bounded interval of numerical coverage when needed. The 32 MiB trajectory limit applies separately from file size. It never simulates the entire time from the configured start. The previous sky stays held until the new frame is verified. A canceled selection, invalid file or failed preparation cannot install a partial sky. Retry a temporary failure or select a different compatible file. Any explicit save made while protecting existing work remains a save.

## Open and Resume work

A creator saves a Geminid over the valley with an opening at 08:01:20 UTC. They continue observing until 08:06:12, leave a private checkpoint, then change the saved shower seed. The earlier meteor may no longer exist in the new shower.

- **Open** reads the latest saved sky with its original opening. Looking around or showing the sky to a friend leaves the private work alone.
- **Resume work** uses the independent working sky. [Reconstruction](#workspace-reconstruction-in-9b3c) restores the original seed, cursor, camera and playback rate. The study opens paused on its original meteor.

The storage foundation defines a checkpoint as a single replaceable working position. There is no history of saved revisions. There is a single recovery slot for an unnamed observation. Naming an observation with an explicitly owned checkpoint moves it to the new local copy in one transaction.

## Workspace contracts in 9B.3a

The repository can now round-trip all four private destinations. These are internal contracts. The app writes these records on meaningful edits. [Resume work](#resume-work-in-9b3e) uses these records.

### Return paths and private inputs

The [workspace reader](../src/persistence/workspace.ts) uses a discriminated union. Every branch carries a complete independent working scenario and the parked observation. A separate optional `previous` investigation preserves the other edited meteor available through **Restore last experiment**.

| Destination | What the record adds                                                                                                                                                                                                             |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Observation | Absolute UTC with fractional milliseconds, earliest rewind position, map camera and speed, optional celestial selection and guides, local or all-sky region, meteor references, panels and unapplied drafts.                     |
| Flight      | The [selected entry and inspector](../src/persistence/flight.ts), private landscape and conditions, cursor, camera, speed, graph selection and zoom, comparison, panels, experimental inputs, optional studies and their drafts. |
| Train       | The same Flight return point plus an enabled [train](../src/persistence/studies.ts) with deposit, wind, diffusion, chemistry, view, playback and timeline controls.                                                              |
| Recovery    | The same Flight return point plus [both observer configurations](../src/persistence/studies.ts), original defaults, previous observer inputs, selected slot, target, gaze, markers, chart, panels, camera and transport.         |

A study can use a 1° field of view and a 120× rate. Applying map limits to the study would discard valid work. Keep the observation cursor, Flight cursor and signed study offset from physical flight end separate. Reconstruction rebuilds the necessary solutions, clamps to the actual physical study interval and opens paused. Check catalog membership when the star catalog is available.

Store drafts as editor, semantic field key and raw text within the relevant observation or investigation. An invalid efficiency draft of `6` can coexist with an applied value of `0.7`. Drafts never supply simulation inputs. The [private readers](../src/persistence/workspaceReader.ts) reject unexpected properties and accessors and return detached, frozen records. Exclude workers, solutions, perception histories, rendering resources, temporary holds, dialogs and browser focus.

### Scientific compatibility

Validate the working scenario using the versioned scenario reader. For an authored ID, require the matching event, entry time, source shower and population in the working definition. Use that source to derive the material and flight dependencies. A [meteor reference](../src/persistence/workspaceReader.ts) stores shower ID and version, population, entry ID and crossing UTC. For generated references the [arrival lookup](../src/simulation/arrivals/index.ts) reconstructs one generator cell using the working seed and checks the exact crossing and mass cut. The immutable crossing and profile determine the original body. Keep the [trial baseline, requested experiment and previous successful inputs](../src/persistence/experiments.ts) distinct.

Each investigation checks its own dependencies. An Empirical observation can contain a Thermal study. Derive required model, material, breakup, composition, emission, appearance, illumination and terrain revisions from the actual configuration. Check Train and perception revisions for retained studies. Advance the private illumination revision when the flash or surface calculations change and the perception revision when observer response or target visibility changes. Do not update a stored revision merely to pass validation. An incompatible study stays protected while the compatible saved sky remains independently accessible.

### Checkpoint ownership

The library ID identifies a named sky. A separate `workspaceId` identifies a particular investigation in its named or unnamed slot. The checkpoint revision changes on every successful write. The [workspace store](../src/persistence/workspaceStore.ts) issues a frozen, in-memory session handle on acquisition, explicit resume or successful transfer. Opening a scenario or reading checkpoint metadata gives no write access. A copied object with the same fields cannot stand in for a live handle.

Hold the returned handle on the [local sky link](../src/observer/scenarioLinks.ts). A guide parks its origin's link and begins unclaimed. On a committed departure, release abandoned handles. A failed transfer leaves the old handle usable. A reconnect in the same tab can use its original handle for the same database. A browser restart requires a fresh explicit resume.

On first naming, only promote a checkpoint already owned by the current visit. Two identical default skies in separate tabs can have entirely different unfinished studies. Matching inputs, titles or timestamps confer no ownership. A visitor with new competing edits should retain them in memory until choosing a separate copy or explicitly replacing the reviewed checkpoint. See [Safe recovery](#safe-recovery).

## Live workspace capture in 9B.3b

Use `await observer.captureWorkspace()` or the same method on the mounted App. It reads an in-memory working position for one visit. **Save current sky** and **Save underlying sky** continue to call the separate synchronous [portable capture](scenario-architecture.md#observation-capture-in-9a3).

```ts
const result = await observer.captureWorkspace()
if (result.ok) {
  const { kind, observation, investigation } = result.snapshot
  // The study, its Flight return and the parked sky have independent clocks.
  const flightUtcMs = investigation?.flight.utcMs
  const recoveryOffsetMs = investigation?.recovery?.endOffsetMs
  console.log(kind, observation.utcMs, flightUtcMs, recoveryOffsetMs)
}
```

The [capture adapter](../src/observer/workspaceCapture.ts) detaches the selected inputs synchronously, before waiting for the validator. Moving the camera or receiving a worker reply during that wait cannot change which instant was captured. The [private reader](../src/persistence/workspace.ts) derives the necessary scientific revisions for fresh input, checks the full record and freezes its detached values. Stored checkpoints still need their recorded revisions. Use `validateSnapshot` when checking an existing private snapshot.

The result contains a snapshot only on success. An unsuccessful request returns a reason and a message. An elapsed-time demo, an unready renderer, an observation or landscape switch, and an inspector that has not mounted yet cannot supply a complete snapshot. Once the workspace is usable, pending or failed trial calculations can be captured. Leave any earlier checkpoint intact on failure and make a fresh request when ready.

### What capture reads

- **Observation** uses the last presented UTC or an explicit seek, the rewind boundary, the camera partway through a turn, panel and timeline choices, meteor references, celestial selection and guides. The scenario keeps the creator's opening rule. A guide contributes its own sky and excludes the original visit parked behind it.
- **Flight** keeps the sky that Back to observation would restore. The [Flight adapter](../src/observer/flightCapture.ts) reads the meteor, original baseline, requested settings, last successful inputs, viewing conditions, comparison, appearance slots, editor, graph and zoom. A separate [history record](../src/observer/experimentHistory.ts) retains the previous edited meteor. Taking a snapshot leaves the existing swap and dirty baseline intact.
- **Train and Recovery** retain the parked Flight position as well as the underlying Observation. The [study adapter](../src/observer/studyCapture.ts) reads the study's own camera, speed and offset from physical flight end. It keeps the Train wind profile and target, or both Recovery observers, defaults, target, gaze, markers and any distinct completed observer inputs for the same calculation context. A stored study can accompany a later Flight capture.

### Staged settings and draft text

[Draft readers](../src/observer/workspaceDrafts.ts) register by editor and field and retire with the component. Capture reads them on demand. It does not submit a form, focus a field, commit a number or extract the DOM. The observation and investigation have separate draft lists.

While Observation settings is open, the observation list includes the selected shower, **all** staged shower choices keyed by shower revision, the shared settings, the site and time fields, and raw seed overrides. A location field can preserve a committed string beside different draft text. For example, if latitude was staged as 43° and the user then entered −91°, both values remain available while the applied sky retains its original latitude. Closing settings discards that form's drafts.

Numeric fields supply the text exposed by the native input. Some browsers expose an incomplete number or date as an empty string. Keep that string as an unapplied draft. An invalid efficiency of `6` never becomes a trial setting. Drafts stay private and require field-specific interpretation during reconstruction.

### Current boundary

The mounted operation makes no IndexedDB request, claims no session and schedules no background write. Only the development test fixture exposes it through a browser global. A captured snapshot lives in memory. Pass the snapshot to the reconstruction operation below.

## Workspace reconstruction in 9B.3c

The mounted [application](../src/App.vue) accepts a complete private snapshot from a ready ordinary or guided observation. A caller must supply the snapshot. Reloading the app by itself still starts the usual live sky.

```ts
// Keep this value in the caller while creating the next app instance.
const capture = await firstApp.captureWorkspace()
if (capture.ok) {
  const result = await nextApp.restoreWorkspace(capture.snapshot)
  if (result.ok) console.log(result.scenario.opening)
  else console.log(result.reason, result.message)
}
```

The [test fixture](../e2e/fixtures/scenario.ts) exposes these calls to Playwright. The production app has no equivalent browser global. Neither operation takes ownership of the supplied checkpoint. The separate [automatic writer](#automatic-checkpointing-in-9b3d) can save an outgoing visit before replacement. The [Resume work interface](#resume-work-in-9b3e) adds the storage handoff.

### What comes back

| Destination | Behavior after reconstruction                                                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Observation | Start paused at the working UTC, retaining speed, rewind limit, camera, selected objects, guide overlays and timeline region. A saved example becomes a standalone sky. **Reset view** still uses the creator’s camera.                         |
| Flight      | Rebuild the identified crossing, original body, selected model and comparisons. Restore the graph window, editor, tracking, trials, composition and both appearance slots. Preserve the previous edited meteor for **Restore last experiment**. |
| Train       | Recompile the deposits and use the saved winds, settings, chart and camera. Place the cursor at its offset from the physical end of the rebuilt flight.                                                                                         |
| Recovery    | Recompute perception using the flight, conditions and terrain. Restore both observers, their defaults, selected slot, target, gaze, markers and graph. A missing required star prevents the switch.                                             |

For example, Recovery can open at +1 s and 30× while Flight retains its mass graph at 08:01:27.711 UTC and 0.05×. Both open paused. **Back to flight** carries the study UTC across if it falls inside the short Flight interval. From a later time it uses the parked Flight position. **Back to observation** restores the independent sky, including its landscape. A temporary guided visit preserves the restored workspace and its unopened drafts. A new screen size can change the layout. On a narrow screen a selected object takes precedence over a panel that would hide it.

**Last meteor** and **I** inspect the captured sighting. The optional private `navigation.sighting` pairs its fractional UTC and apparent magnitude with `recent`. The time identifies the exact sample. The magnitude lets a brighter sighting of the same meteor take over. The reader checks the crossing and the reconstructed flight interval. A previous record with a crossing alone uses that meteor’s calculated peak. With no crossing the control stays empty until the observer sees a meteor. Featured replay retains its separate target.

### Edits and failure handling

**Observation settings** stays closed. Reopening it restores both showers’ choices and field text. For example, Escape can restore a staged latitude of 43° after an invalid −91° draft without moving the observer. The [draft registry](../src/observer/workspaceDrafts.ts) keeps unopened drafts available for another capture. [Field validation](../src/observer/restoreDrafts.ts) recognizes supported editor keys explicitly. Raw text never becomes a simulation input during reconstruction.

A failed edit can be a valid part of the workspace. If a 316 mg trial succeeded and a 322 mg request failed, [Flight preparation](../src/observer/prepareFlight.ts) tries 322 mg once. A second failure keeps the requested 322 mg visible, suspends actions that need it and offers **Retry** or **Restore previous settings**. Reverting rebuilds the 316 mg trial. Thermal and Recovery can label previous readings when a matching earlier calculation can be rebuilt. A required physical result that cannot be reconstructed blocks the switch.

[Workspace preparation](../src/observer/workspaceRestore.ts) uses the checkpoint’s own seed and scientific revisions. Both investigations must validate. Only the active one needs live calculations. [Study preparation](../src/observer/studyRestore.ts) resolves targets, recomputes study data and limits the restored cursor to the actual study interval.

Ordinary activation and reconstruction share a single [request](../src/observer/useScenarioActivation.ts). The current sky stays held during preparation. A replacement that would discard work needs confirmation. The [observer](../src/observer/useObserver.ts) waits for the destination controls and a verified frame before releasing the old visit. Use `cancelActivation()` to cancel either operation.

| Failure                     | What the caller can do                                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unavailable`               | Wait for a ready astronomical observation. Finish the current inspection or pending transition first.                                                             |
| `invalid` or `incompatible` | Keep the checkpoint intact. Inspect the reason and check the saved inputs and model revisions.                                                                    |
| `canceled`                  | Continue the current visit. Late replies have no authority to switch the workspace.                                                                               |
| `failed`                    | Preserve the checkpoint. Retry after the blocked resource, worker or graphics context recovers. The caller can still open a compatible saved scenario separately. |

## Automatic checkpointing in 9B.3d

Emberwane tries to save a separate private checkpoint in IndexedDB after meaningful work. If autosaving fails, keep the tab open to protect your changes. Opening a saved scenario or reloading the app still starts an observation without restoring a private study.

### When work is saved

| Action                                                                               | Checkpoint behavior                                                                                                                                                                           |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Watch the opening, pan, change speed, visit an example or inspect a crossing         | Viewing alone leaves storage unopened. The elapsed-time demo has no eligible working sky.                                                                                                     |
| Configure a custom observation, change sky settings, edit a meteor or adjust a study | Start protecting that visit. A guided example can have its own edits. The observation parked behind it keeps its own identity.                                                                |
| Type an unfinished number or edit Observation settings                               | Preserve the draft separately from applied values. Merely opening the form does not count. Dismissing or correcting a draft can remove it from the next capture.                              |
| Edit continuously                                                                    | Wait 700 ms after the latest input. Request a snapshot within five seconds of the first edit in a burst even if input continues. Browser throttling and storage latency can delay completion. |
| Change the graph, seek, pause, leave a study or hide the page                        | Update an already active workspace. Pausing, a workspace switch and the first hide event request an immediate capture. Ordinary playback has no periodic save.                                |
| Open a named sky for viewing                                                         | Preserve its existing checkpoint. Only new work in an empty slot or an issued editing session can start automatic writes.                                                                     |

The [signals](../src/observer/checkpointSignals.ts) watch editor inputs and separate them from navigation and solver progress. The [application](../src/observer/useAutomaticCheckpoints.ts) listens for pause, workspace changes, visibility changes and page hiding. Each capture uses the existing observer method and stores its detached inputs. A transition or unavailable renderer leaves the last valid record intact.

The [scheduler](../src/observer/checkpointScheduler.ts) runs at most one writer per visit. Later requests can replace the waiting snapshot. Identical snapshots skip the write. There is no timer during idle viewing. A final page hide is a best effort. A browser that closes before the transaction completes can lose the latest changes.

### One slot per owner

The [coordinator](../src/observer/automaticCheckpoints.ts) claims an empty slot on the first eligible write. Each successful transaction supplies the handle for the next revision. Applying a draft from an unnamed visit continues its own slot, including when an example becomes a custom sky. Starting from a named sky keeps that record independent. An example cannot borrow the parked observation’s session.

A switch captures the departing work before the destination replaces its controls. The outgoing writer may finish an explicitly requested final capture. Retired timers cannot read the next visit. Deleting a linked record retires the writer and invalidates its handle. Naming waits for outstanding writes. It moves an owned unnamed checkpoint or forks an owned named checkpoint with the latest inputs. **Duplicate** still copies only the saved sky.

A conflicting tab or an occupied, damaged or incompatible slot stops automatic writes for that visit. The existing record stays intact. A separate explicit save can keep the current edits with a new record. A temporary storage or capture failure can retry on a later change without a polling loop. Explicit scenario saving and private checkpoints have separate outcomes.

The private snapshot can include the site, unfinished fields and study settings. It stays in this browser profile on this origin. The portable scenario still excludes private history. The [browser tests](../e2e/workspace-checkpoints.spec.ts) use the ordinary app and real IndexedDB. The [in-memory fixture](../e2e/fixtures/scenario.ts) turns off automatic scheduling to isolate manual capture, reconstruction and scientific replay.

## Resume work in 9B.3e

Open **Explore** to continue the most recent available work, or choose **My scenarios** to see all autosaves. An **Unnamed sky** can appear even if there are no named scenarios. The usual startup stays unchanged. A saved sky is available through **Open** even if its private work cannot be resumed.

| Action          | What happens                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open or Reopen  | Show the saved definition at its creator’s opening. Leave the associated private work available.                                                                 |
| Resume          | Open the working Observation, Flight, Train or Recovery paused, with its own camera, speed and return points. Reopen Observation settings for any staged fields. |
| Save a copy     | Save a separate sky and carry the current work into its own slot. The original remains available.                                                                |
| Discard work    | Confirm removal of the reviewed autosave only. Leave the current sky and editor intact. New edits can start autosaving again.                                    |
| Delete scenario | Remove the named definition and its reviewed autosave together.                                                                                                  |

The time beside **Autosaved** is the local time of a successful write. The opening and sky times use simulated UTC. A sky can have unsaved changes while the private work is already autosaved. A different sky configuration indicates a change to the saved definition, presentation or opening. **Save a copy** preserves both versions. Updating the named sky requires a separate confirmation and retains its saved opening.

### Safe recovery

**Current work** identifies an autosave owned by this visit. For a parked autosave behind a guide, use **Leave example**. To resume another investigation from an inspector, first return to observation. Canceling during preparation keeps the prior visit, playback state and work available.

A temporary storage failure offers **Retry autosave**. A conflict suspends automatic writes. Choose **Review work** on the sky or **Resolve conflict** in Explore to compare the two versions. The current tab can keep a separate copy, resume the previous work after protecting live edits, replace the reviewed version after confirmation, or decide later. If the saved sky was deleted elsewhere, keep the tab open and save a copy to preserve the current investigation.

**Storage scope.** Work is local to this browser profile and origin. Anyone with access to the same profile can reopen a study, including observation coordinates and drafts. Discovery omits those details from previews. A damaged or incompatible autosave stays protected until a [specific review and confirmation](#workflow-integration-and-recovery-in-9b5).

### Discovery and handoff

The [directory](../src/observer/workspaceDirectory.ts) checks for an existing database when Explore opens. Browsers without database enumeration can still use **My scenarios**. The [summary reader](../src/persistence/workspaceListing.ts) validates structure and compatibility without generating arrivals or loading inspectors. It reads the current stores on demand and keeps the saved scenario order independent of autosave activity. Only summary fields reach the list.

The [resume controller](../src/observer/resumeWorkspace.ts) reads the selected checkpoint, validates the full crossing and prepares the study. [Storage](../src/persistence/workspaceStore.ts) rechecks the owner, workspace identity, checkpoint revision and parent revision in one transaction before installation. A canceled or failed restore releases any provisional handle. Only a verified frame and editor handoff attach the issued session to the live visit. The restored definition retains its working seed and opening.

The [automatic writer](../src/observer/automaticCheckpoints.ts) drains in-flight operations and suspends competing timers before discard or replacement. A stale decision requires a fresh review. Discard retires the writer without changing the live controls. Page hiding, navigation and paused playback alone cannot recreate the discarded record.

## Workflow integration and recovery in 9B.5

When an edit is at risk, keep the current tab open. **Saved sky** describes the named definition. **Autosaved** refers to the latest committed private workspace. A pending or failed change can exist only in the current tab.

| Situation                                                         | Action                                                                                                                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A temporary write failed                                          | Use **Retry autosave**. After a successful retry, check the local autosave time.                                                                            |
| Storage is full                                                   | Free space without clearing this site’s data, then retry. Creating another copy also needs storage.                                                         |
| Another tab blocks access or the browser denies storage           | Protect work in other tabs before closing them. Choose **Retry storage** when access returns. A compatible scenario file can still open without storage.    |
| The whole library requires a newer version                        | Leave the library intact. Use a compatible application in the same browser profile and origin. No individual autosave can resolve this problem.             |
| Two visits edited the same slot                                   | Use **Review work** on the sky or **Resolve conflict** in Explore. Saving a separate copy preserves both. Replacing another version requires fresh consent. |
| Another tab deleted the saved sky                                 | Preserve edits in a new copy. A stale writer cannot recreate the deleted record.                                                                            |
| A calculation, renderer or landscape failed                       | Retry the affected operation. A failed calculation alone never authorizes discarding a checkpoint.                                                          |
| A specific autosave cannot be read or uses incompatible revisions | Choose **Review work** on its row in **My scenarios**. If no scenario was named, look for **Unnamed sky**.                                                  |

**Keep work** is the default on both review and confirmation. A compatible version may still reopen a study. The healthy saved sky can be opened, duplicated or exported independently. An export never backs up private work. When current edits are blocked by older work, **Save a copy** can preserve the current edits separately.

Choose **Discard unavailable autosave** only if you no longer need the previous private work. Review the consequences and confirm with **Discard autosave**. Escape returns to review, then to the previous surface. Removal leaves the live sky, compatible saved definition and unrelated work intact. Current edits can remain in this tab. Save a copy to protect them immediately or make a new edit to start autosaving again. Pausing, browsing, hiding the page and closing a dialog do not reclaim a deliberately cleared slot.

### Recovery safeguards

- [Discovery](../src/persistence/workspaceListing.ts) associates an unavailable checkpoint with its owner. It still avoids generating every meteor. A failed full crossing check during Resume can identify an additional bad slot. The [directory](../src/observer/workspaceDirectory.ts) rechecks that slot on later visits without making every healthy workspace pay for a full reconstruction.
- The [store](../src/persistence/workspaceStore.ts) keeps the detached record and parent private to one connection. The visible review contains a name or unnamed status, a reason, an owner and a local timestamp when available. The [comparison](../src/persistence/unavailable.ts) includes the entire stored value. Matching names, dates or revision strings alone cannot authorize deletion.
- Only an explicitly confirmed, still-unavailable autosave can be removed. Compare the current slot, contents and any parent in one transaction, including a full validation. A changed, missing or repaired record voids the decision. An interrupted attempt requires a new review. Protect misplaced records, missing or invalid parents and values that cannot be compared safely.
- The [autosave coordinator](../src/observer/automaticCheckpoints.ts) suspends and drains affected writers, including the parked observation behind a guide. Successful removal retires their old permissions. Conflicts and failed writes keep the live inputs available.
- [Navigation guards](../src/observer/useScenarioLibrary.ts) distinguish a temporary visit from replacement. Protect pending work and invalid fields. Applying a form consumes its own staged settings. A private draft needing a separate copy must commit with its sky before continuing. Failed saves and cancellation keep the original work available.

[Verification](milestone-9.md#9b5-verification) covers unavailable work after a browser restart, two-tab changes, failed writes and keyboard access. The operation never repairs a record automatically, removes a library or exports a private workspace.

## Records and ownership

[Local contracts](../src/persistence/contracts.ts) keep library metadata and private values outside the [portable scenario](../src/scenarios/types.ts). The native IndexedDB database `emberwane-library` uses three object stores with separate keys.

| Store        | Key             | Contents                                                                                          |
| ------------ | --------------- | ------------------------------------------------------------------------------------------------- |
| `scenarios`  | Random local ID | Trimmed nonempty name, ID, revision, created and modified times, complete versioned scenario      |
| `workspaces` | Owning local ID | Owner, workspace ID, checkpoint version, independent revision, modified time and working snapshot |
| `session`    | `current`       | The same checkpoint with a null owner                                                             |

A working snapshot owns a complete validated scenario and a separate observation with `utcMs`, `view` and `rate`. The parked map uses the same timing margins, camera bounds and speeds as [activation](scenario-architecture.md#scenario-activation-in-9a4). The original opening retains its own absolute or relative rule, zoom, camera, rate and autoplay. The cursor preserves fractional milliseconds and can precede the configured start. The camera and modeled observer's gaze remain independent.

A write takes a detached snapshot before the first asynchronous database read. On read and write, [`resolveScenario`](../src/scenarios/index.ts) checks the recorded scientific revisions against the installed definitions. Never re-stamp a stored sky with `createScenario`. The [portable file](#portable-scenario-files-in-9b4) wraps only the validated scenario with its public title and format identifiers. Exclude library IDs, write tokens, checkpoint contents, renderer state and derived calculations.

## Repository operations

Import [`openLibrary`](../src/persistence/index.ts) from `src/persistence`. Await it and check `result.ok`. Successful operations expose `value`. Failures expose `reason`, `message` and any scientific validation issues. Call `close()` when the owner retires the connection. Tests can supply an isolated database name or an IndexedDB factory.

| Operation                                               | Contract                                                                                                                                                                      |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list()`                                                | Return healthy summaries by descending modification time and separate problems by ID. Summaries include shower, landscape and resolved opening UTC. No private store is read. |
| `read(id)`                                              | Return the local record with its validated, frozen scenario. Opening it is a separate observer operation.                                                                     |
| `create(name, scenario)`                                | Save a new independent sky or variation without claiming an unnamed session. Use `promote` on first save only when this visit owns the unnamed checkpoint.                    |
| `update(id, revision, scenario)`                        | Save the new sky and presentation. Keep the existing opening and validate it against the new epoch. Leave the workspace untouched.                                            |
| `updateWithOpening(id, revision, scenario)`             | Save the reviewed opening and working sky together after explicit application. Recheck the expected revision.                                                                 |
| `rename(id, revision, name)`                            | Change the title and advance the saved revision. Matching names are allowed.                                                                                                  |
| `duplicate(id, revision, name)`                         | Copy the stored definition to a new ID without its workspace. `suggestCopyName` offers an unused display name.                                                                |
| `listWorkspaces()`                                      | Return summaries in descending save time, including the unnamed slot. Keep separate problem entries for unavailable work.                                                     |
| `resumeWork(summary)`                                   | Recheck the reviewed workspace and parent before issuing an editing session. Return the named record if there is one.                                                         |
| `discardWork(summary)`                                  | Remove only the reviewed private workspace after confirmation.                                                                                                                |
| `reviewUnavailable(owner)`                              | Verify the exact unavailable autosave and any parent. Return a one-use review on this connection.                                                                             |
| `discardUnavailable(review)`                            | Recheck the reviewed contents and ownership in a single write transaction. Remove only the same still-unavailable autosave.                                                   |
| `replaceWork(summary, snapshot)`                        | Replace only the reviewed work with a new workspace identity for the supplied snapshot.                                                                                       |
| `readCheckpoint(owner)`                                 | Read a validated record without taking ownership. Use the scenario ID or `null` for the unnamed slot.                                                                         |
| `acquireCheckpoint(owner, snapshot)`                    | Claim only an empty slot. An occupied slot returns a conflict.                                                                                                                |
| `resumeCheckpoint(owner, revision)`                     | Review the expected revision and obtain a local session without rewriting the checkpoint.                                                                                     |
| `writeCheckpoint(session, snapshot)`                    | Require the issued handle, correct workspace ID, revision and owner. Use the returned session for the next write.                                                             |
| `replaceCheckpoint(owner, revision, snapshot)`          | Deliberately replace the reviewed checkpoint with a new workspace identity.                                                                                                   |
| `clearCheckpoint(session)`                              | Remove exactly this checkpoint. Keep the named scenario.                                                                                                                      |
| `releaseCheckpoint(session)`                            | Invalidate local authority without deleting stored data.                                                                                                                      |
| `promote(name, scenario, session, snapshot?)`           | Move an owned unnamed checkpoint and its identity under a new named record. Clear the unnamed slot in the same transaction.                                                   |
| `copyWithWorkspace(name, scenario, session, snapshot?)` | Keep the original checkpoint intact. Continue in a new local record with a fresh workspace ID.                                                                                |
| `createWithWorkspace(name, scenario, snapshot)`         | Save caller-supplied work independently, including a detached variation after a conflict. Never claim another slot.                                                           |
| `remove(id, revision, workspaceRevision)`               | Delete both records together. Supply the reviewed checkpoint revision, or `null` if no checkpoint was present.                                                                |

A successful acquisition, resume, replacement or write returns `{ session, checkpoint }`. Promotion and the two copy operations also return the new `record`. Supplying the optional latest snapshot to a transfer validates it before writing. Otherwise the operation uses the reviewed checkpoint. Preserve the original session until the transaction succeeds.

### Concurrent edits and failure recovery

Revisions are opaque random write tokens. Timestamps are display metadata. Every update checks the expected revision within the transaction performing the write. Changing a scenario leaves the checkpoint's token intact. A late checkpoint write checks that the parent still exists. Two tabs starting from the same revision cannot both replace it.

The [database adapter](../src/persistence/database.ts) waits for transaction completion before reporting success. A successful individual request can still be rolled back. Keep external work such as asset loading and user confirmation outside database transactions. See [MDN's IndexedDB transaction guidance](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).

| Reason                                | Recovery behavior                                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `conflict`                            | Retain the caller's edits. Offer to save a copy or reload the newer record. Never retry blindly with the latest revision.                       |
| `missing`                             | Refresh the library or treat an empty checkpoint as absent. A late write must leave a deleted sky deleted.                                      |
| `unavailable`, `quota`, `interrupted` | Keep the working observation in memory. Explain the failure, allow a retry and avoid claiming success.                                          |
| `blocked`                             | Another connection is preventing an upgrade. Close older tabs and retry. A late unblocked request cannot silently perform the canceled upgrade. |
| `invalid`, `incompatible`             | Retain the original. Report record or field issues independently. An unreadable checkpoint leaves the saved sky available to open.              |

A damaged or unsupported checkpoint is protected against ordinary replacement, clearing and cascading deletion. Only the [unavailable autosave operation](#workflow-integration-and-recovery-in-9b5) can remove one after a separate review.

### Versioning and durability

Database version 1 creates the stores in the upgrade transaction. Later changes belong in the ordered upgrade path. Existing connections close on a version change. A newer database returns `incompatible` to an older client. Never delete the database as a recovery shortcut. The store layout remains at version 1 for both scenario formats. The private checkpoint advances to version 2 for ordinary skies and version 3 for [authored skies](#authored-events-in-9c2). Valid version 1 checkpoints decode as observation workspaces using the recorded position and a stable legacy identity. The returned version identifies the stored format. Reading or resuming leaves the original bytes alone. An authorized successful write upgrades just that record. Unknown versions remain protected.

IndexedDB belongs to the browser profile and origin. Paths on the same origin can share storage. A different hostname, scheme or port requires explicit transfer. Clearing site data, ending private browsing or browser eviction can remove local records. See [MDN's storage and eviction guide](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). An exported scenario can transfer the saved sky between compatible hosts. Private work requires a separate migration decision.

## Verification

Run `npm test -- src/persistence src/observer/scenarioLibrary.test.ts tools/release/storageCases.test.ts` for the contracts and evidence checks. Run `npm run check:storage` for [real IndexedDB tests](../e2e-storage/storage.spec.ts) in Chromium, Firefox and WebKit. Each case has its own disposable database on a loopback fixture. Two pages share one database for the race test. The fixture exercises real transaction aborts and blocked upgrades, and simulates denied access and exhausted quota without filling the device.

The command requires all cases in all three engines, records the input fingerprint and saves reports under `release-evidence/`. It requires no WebGL context. See [9B.1 verification](milestone-9.md#9b1-verification) for results. Closing and reopening the connection across page reloads is covered. [9B.2 verification](milestone-9.md#9b2-verification) adds a full Chromium restart and checks the library through the actual interface. [9B.3a verification](milestone-9.md#9b3a-verification) exercises all four destinations using typed fixtures, two-tab ownership, late writes and non-destructive migration. [9B.3b verification](milestone-9.md#9b3b-verification) checks the [mounted application](../e2e/workspace-capture.spec.ts) alongside controlled worker and camera cases. [9B.3c verification](milestone-9.md#9b3c-verification) reloads the app with the snapshot retained by the test harness. [9B.3d verification](milestone-9.md#9b3d-verification) checks automatic writes in the ordinary application and records idle behavior and timing. [9B.3e verification](milestone-9.md#9b3e-verification) exercises recovery, confirmed discard and competing edits. [9B.3f](milestone-9.md#9b3f-verification) checks private workspaces through full Chromium restarts. [9B.6](#persistence-qualification-in-9b6) verifies these behaviors together with portable files and upgrades.

### Verify file exchange

Run `npm run check:transfer` from the project root with the pinned Playwright engines installed. The [runner](../tools/release/transfer.ts) builds and inventories the root client. It serves those packaged files on loopback. No application fixture or internal capture hook transfers the sky.

The [journeys](../e2e-transfer/transfer.spec.ts) collect fourteen downloads before opening any of them. Chromium exports the Geminids and Perseids under Empirical, Classical and Thermal. All three engines receive each of those six files. Firefox also exports an Empirical Geminid and WebKit exports a Thermal Perseid. Both send their file to the other two engines. Each engine also produces a named Geminid replacement and relocated addition. Each also exports a version 3 pair of 1 kg meteors with an anchored aurora. Each engine reads all six authored files, including its own. Each of the 40 recipient journeys opens an empty library, compares the camera, UTC, event and scientific readings, saves a variation, then reopens the unchanged file. The [library journeys](../e2e/scenario-files.spec.ts) cover invalid files, cancellation, concurrent changes, occupied checkpoints, work protection, storage denial, openings and terrain failure.

The ignored attempt directory contains `summary.md`, `transfer.md`, `measurements.json`, the downloaded `files/` and the packaged artifact. A complete run requires every expected case without retries, matching transfer measurements and unchanged file, source and build fingerprints. See the [original 9B.4 results](milestone-9.md#9b4-verification) and [expanded 9B.6 results](milestone-9.md#9b6-verification).

### Workspace durability in 9B.3f

Run `npm run check:durability` with the locked dependencies and Playwright Chromium installed. The command builds the root client, verifies the packaged files and guides, copies the distribution into a fresh local evidence directory and serves those bytes over loopback. It needs WebGL 2. The [profile fixture](../e2e-durability/profile.ts) closes the entire browser before each relaunch. Only the disposable profile and local origin carry work across processes. Tests make edits through the app and inspect the stored rows in read-only transactions.

| Journey                                                              | Evidence                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Observation and settings](../e2e-durability/observation.spec.ts)    | The witnessed meteor and the featured peak have different identities and instants. A framed object survives a smaller viewport. Unapplied site text and both showers’ form choices survive screen layout changes and remain separate from the sky.                                                                      |
| [Flight](../e2e-durability/flight.spec.ts)                           | The saved seed and investigation seed differ. Compare scientific readings, camera, graph range, shutter and speed. Restore a second edit and swap the previous investigation across restarts. A failed new request retains Retry and the previous inputs. Losing a required result preserves the visitor’s current sky. |
| [Train and Recovery](../e2e-durability/studies.spec.ts)              | Compare light, drift, gaze, target and sensitivity. Verify a second edit, both observer slots, wind selection and independent returns through Flight to Observation.                                                                                                                                                    |
| [Concurrent edits and rollback](../e2e-durability/conflicts.spec.ts) | Two tabs resume the same revision and keep both variations through a separate copy. Aborting a real transaction after its write request succeeds preserves the prior committed trial and shows a failure.                                                                                                               |
| [Storage behavior](../e2e-durability/storage.spec.ts)                | Check idle writes with a controlled clock. Build a library of 100 independent studies through the interface, restarting at 1, 25 and 100 studies. Measure the first Explore suggestion and all enabled Resume actions in My scenarios.                                                                                  |

Each attempt has a `summary.md` under `release-evidence/`. A passing run includes `durability.md` and `measurements.json` with the viewport sequence, scientific readings, transaction timing and payload estimates. The [report checks](../tools/release/durability.ts) require every journey and the expected number of launches. `durability.json` and the browser log retain test diagnostics. Timing samples use the local machine. The payload totals count UTF-8 JSON for checkpoints alone. IndexedDB's on-disk size can differ.

**What survives.** Wait for **Autosaved** before closing. Reopen the same site in the same browser profile and choose **Resume work**. Restart verification covers committed checkpoints after a normal exit. Page hiding only requests a final capture. Shutdown during a pending write, forced termination, clearing data and browser eviction can still lose work. Compact viewports simulate layout changes. [9B.6](#persistence-qualification-in-9b6) adds cross-engine transfers and recipient restarts. Physical devices remain separate.

### Persistence qualification in 9B.6

Run `npm run check:persistence` from the project root. Use the version of Node in `.nvmrc`, npm 11, the locked dependencies and the pinned Playwright Chromium, Firefox and WebKit engines with WebGL 2. Keep commit `a170c42abff2455e5c80c184271d40e930e778ac` available in local Git history. The runner installs that checkout’s locked dependencies in a temporary directory. A cold install may need registry access. No personal browser profile or hosted site is used.

The [qualification command](../tools/release/suite.ts) builds the current client once and checks its files and guides. The [transfer matrix](#verify-file-exchange), [workspace restart suite](#workspace-durability-in-9b3f) and [additional journeys](../tools/release/persistence.ts) all use that packaged copy. The separate IndexedDB and replay fixtures retain their own development servers, source fingerprints and reports.

| Check                                                     | Evidence required                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public download                                           | The downloaded bytes match the saved definition and reviewed title. The working observer seed, invalid draft and 316 mg trial stay private. A Thermal Geminid also has a Recovery study. Check the suggested filename and browser requests. The file includes the exact saved site.                                                                                                                 |
| [Recipient restart](../e2e-persistence/recipient.spec.ts) | Each engine opens the original Perseid, changes path visibility, saves a copy and edits a 710 mg trial. After a full restart, Open restores the saved opening and Resume restores the paused experiment. Compare the scientific readings and exported variation across all three engines.                                                                                                           |
| Aurora restart                                            | Open a version 3 pair with seed 150. Save seed 311 and leave a private 710 mg southern trial. After restart check version 4, identical trial readings, two saved 1 kg events, original file and variation.                                                                                                                                                                                          |
| [Import failures](../e2e-persistence/rejection.spec.ts)   | Reject eleven malformed or incompatible inputs per engine, including a future aurora revision, a malformed anchor and duplicate event identity. Check the named sky, named study, unnamed autosave, live draft, camera and UTC before choosing a valid replacement. Chromium also checks a late read, canceled activation, failed terrain preparation, Retry and temporary viewing without storage. |
| [Application update](../e2e-persistence/upgrade.spec.ts)  | Build 9B.4 and verify its assets against that checkout. Write through its interface, close Chromium, replace the client at the same origin and check the loaded script hashes. Preserve raw records through Open and Resume. Replace a trial, restart and reopen the historical file at an empty origin.                                                                                            |
| Hosting change                                            | Serve the same client at a second port in one disposable profile. Verify the second library starts empty, transfer a saved sky explicitly, create a separate copy and return to the original work.                                                                                                                                                                                                  |

The historical app writes version 2 checkpoints. The [storage fixture](../e2e-storage/storage.spec.ts) supplies a synthetic version 1 record to check that only an authorized write advances it. The database and the historical generated-only file format remain at version 1. The replay checks compare precise numerical references separately from displayed browser readings. Pixel equality applies only to direct and rewound views within the same engine and rendering settings.

**Reading the report.** Open the attempt’s `summary.md` under `release-evidence/`. Exit 0 requires a complete pass. Exit 1 signals a failure and exit 3 signals incomplete verification or a required review. Check `persistence.md` and `journeys.json` for the new journeys, `transfer.md` and `measurements.json` for downloads, and `durability.md` and `durability-measurements.json` for the original restart suite. The summary links the storage and replay reports. The candidate and historical inventories are in `artifact/files.json` and `historical.json`. Keep failed attempts for diagnosis. A successful local verification does not authorize a release.

The tests cover committed writes after normal exits. They cannot promise survival during an interrupted write, site data clearing or browser eviction. Playwright WebKit provides engine coverage. Native Safari, physical devices and hosted migration require separate checks. Before moving to another origin, plan how users will keep access to their private work. A downloaded scenario carries only the saved sky including applied meteors, opening and reviewed title.
