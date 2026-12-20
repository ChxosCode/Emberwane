# 9B — Scenario library and persistence

[Milestone tracker](milestone-9.md#9b-scenario-library-and-persistence) · [Scenario definition](scenario-architecture.md#scenario-values-in-9a2) · [Private state inventory](scenario-state.md)

**9B.2 connects the library to Explore.** Emberwane still starts in the live sky. The library view and IndexedDB adapter load on demand. The user explicitly saves a scenario. Automatic workspace recovery and file exchange belong to [9B.3–9B.6](milestone-9.md#9b-scenario-library-and-persistence).

## Saving and opening a sky

Choose **Explore → Save current sky**. The clock and any automatic turn hold at the visible frame. The name form suggests a shower or night sky and landscape. Matching names are allowed. Review the opening UTC. If the meteor has passed, cancel and rewind before saving. A first save keeps the camera, field of view and speed and opens paused.

| Action         | Effect                                                                                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save changes   | Update the linked definition, keeping the original opening rule. Ordinary panning, zoom, speed and time changes leave the saved version clean.                    |
| Save a copy    | Work on a new local record using the live settings. Keep the saved opening or choose the current instant and view as a new paused opening.                        |
| Duplicate      | Make a separate copy of the stored version from its row menu. Leave the current sky and private work in place.                                                    |
| Rename         | Update the title and revision while retaining any changes to the live sky.                                                                                        |
| Delete         | Confirm removal of the named record and its checkpoint. An active sky becomes unnamed and stays visible.                                                          |
| Open or Reopen | Load the latest compatible saved sky at its opening. The observer commits the replacement only after a successful first draw. Reset view changes only the camera. |

A guided example parks the original sky and its [local association](../src/observer/scenarioLinks.ts). Saving the example creates an independent record for the rest of the visit. Leaving restores the original association. Opening the saved copy later gives an ordinary observation with no visit history, featured replay prompt or onboarding. Starting a custom observation ends the visit and breaks the previous link.

In Flight, Train and Recovery, **Save underlying sky** uses the same parked observation as **Back to observation**. A first save binds the new record without activating a different sky, closing the inspector or making a trial part of ordinary playback. Return to observation to open another scenario. The fictional demo lacks an astronomical UTC and supports library management only.

### Protection and recovery

The [library controller](../src/observer/useScenarioLibrary.ts) checks committed sky and presentation values on demand. Reversing an edit clears the change indicator. Changes to working camera, playback, device quality, reduced motion or an experimental study leave the definition alone.

Before a destructive in-app switch, protect changed named skies, configured custom observations and substantive changes to ordinary unnamed skies. The current visit and its parked origin can each require a decision. **Save and continue** commits before proceeding. **Discard and continue** permits replacement without changing the saved version. **Cancel** keeps the original and its initiating surface. The observer separately checks for loss of experimental work. Showing a guide that parks the current sky is safe.

If another tab has updated the same record, save the variation separately or explicitly reload the newer record. Failure to write leaves the live sky available. Close a failed library view or retry. Only a successful transaction establishes a new association. The app currently makes no automatic checkpoints or writes during playback.

## Open and Resume work

A creator saves a Geminid over the valley with an opening at 08:01:20 UTC. They continue observing until 08:06:12, leave a private checkpoint, then change the saved shower seed. The earlier meteor may no longer exist in the new shower.

- **Open** reads the latest saved sky with its original opening. Looking around or showing the sky to a friend leaves the private work alone.
- **Resume work** (planned for 9B.3) will read the independent working sky with the original seed, cursor, camera and playback rate. The intended return is paused. The future editor can reconstruct a study against the meteor it actually used.

The storage foundation defines a checkpoint as a single replaceable working position. There is no history of saved revisions. There is a single recovery slot for an unnamed observation. Naming that observation moves the reviewed checkpoint to the new local copy in one transaction.

## Records and ownership

[Local contracts](../src/persistence/contracts.ts) keep library metadata and private values outside the [portable scenario](../src/scenarios/types.ts). The native IndexedDB database `emberwane-library` uses three object stores with separate keys.

| Store        | Key             | Contents                                                                                     |
| ------------ | --------------- | -------------------------------------------------------------------------------------------- |
| `scenarios`  | Random local ID | Trimmed nonempty name, ID, revision, created and modified times, complete versioned scenario |
| `workspaces` | Owning local ID | Owner, checkpoint version, independent revision, modified time and working snapshot          |
| `session`    | `current`       | The same checkpoint with a null owner                                                        |

A working snapshot owns a complete validated scenario and a separate absolute `utcMs`, `view` and `rate`. A paused target must satisfy the same timing margins, camera bounds and speeds as [activation](scenario-architecture.md#scenario-activation-in-9a4). The original opening retains its own absolute or relative rule, zoom, camera, rate and autoplay. The cursor preserves fractional milliseconds and can precede the configured start. The camera and modeled observer's gaze remain independent.

A write takes a detached snapshot before the first asynchronous database read. On read and write, [`resolveScenario`](../src/scenarios/index.ts) checks the recorded scientific revisions against the installed definitions. Never re-stamp a stored sky with `createScenario`. Only the validated scenario belongs in a future portable file alongside approved file metadata. Exclude library IDs, write tokens, checkpoint contents, renderer state and derived calculations.

## Repository operations

Import [`openLibrary`](../src/persistence/index.ts) from `src/persistence`. Await it and check `result.ok`. Successful operations expose `value`. Failures expose `reason`, `message` and any scientific validation issues. Call `close()` when the owner retires the connection. Tests can supply an isolated database name or an IndexedDB factory.

| Operation                                    | Contract                                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list()`                                     | Return healthy summaries by descending modification time and separate problems by ID. Summaries include shower, landscape and resolved opening UTC. No private store is read. |
| `read(id)`                                   | Return the local record with its validated, frozen scenario. Opening it is a separate observer operation.                                                                     |
| `create(name, scenario)`                     | Save a new independent sky or variation without claiming an unnamed session. Use `promote` for a first save with an existing checkpoint.                                      |
| `update(id, revision, scenario)`             | Save the new sky and presentation. Keep the existing opening and validate it against the new epoch. Leave the workspace untouched.                                            |
| `rename(id, revision, name)`                 | Change the title and advance the saved revision. Matching names are allowed.                                                                                                  |
| `duplicate(id, revision, name)`              | Copy the stored definition to a new ID without its workspace. `suggestCopyName` offers an unused display name.                                                                |
| `readCheckpoint(owner)`                      | Read the private snapshot by ID or use `null` for the unnamed session. An empty slot returns `missing`.                                                                       |
| `writeCheckpoint(owner, revision, snapshot)` | Supply `null` as the expected revision only to insert into an empty slot. For replacement, supply the checkpoint's current revision.                                          |
| `clearCheckpoint(owner, revision)`           | Clear only the specified checkpoint.                                                                                                                                          |
| `promote(name, scenario, sessionRevision)`   | Create the named sky, move the private snapshot under its ID and clear the unnamed slot together. Read the named checkpoint for its new revision.                             |
| `remove(id, revision, workspaceRevision)`    | Delete both records together. Supply the reviewed checkpoint revision, or `null` if no checkpoint was present.                                                                |

### Concurrent edits and failure recovery

Revisions are opaque random write tokens. Timestamps are display metadata. Every update checks the expected revision within the transaction performing the write. Changing a scenario leaves the checkpoint's token intact. A late checkpoint write checks that the parent still exists. Two tabs starting from the same revision cannot both replace it.

The [database adapter](../src/persistence/database.ts) waits for transaction completion before reporting success. A successful individual request can still be rolled back. Keep external work such as asset loading and user confirmation outside database transactions. See [MDN's IndexedDB transaction guidance](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).

| Reason                                | Response for a future caller                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `conflict`                            | Retain the caller's edits. Offer to save a copy or reload the newer record. Never retry blindly with the latest revision.                       |
| `missing`                             | Refresh the library or treat an empty checkpoint as absent. A late write must leave a deleted sky deleted.                                      |
| `unavailable`, `quota`, `interrupted` | Keep the working observation in memory. Explain the failure, allow a retry and avoid claiming success.                                          |
| `blocked`                             | Another connection is preventing an upgrade. Close older tabs and retry. A late unblocked request cannot silently perform the canceled upgrade. |
| `invalid`, `incompatible`             | Retain the original. Report record or field issues independently. An unreadable checkpoint leaves the saved sky available to open.              |

A damaged or unsupported checkpoint is protected against replacement, clearing and cascading deletion. This can keep the unnamed slot occupied. The recovery design in 9B.5 must address deliberate discard without silently destroying private work.

### Versioning and durability

Database version 1 creates the stores in the upgrade transaction. Later changes belong in the ordered upgrade path. Existing connections close on a version change. A newer database returns `incompatible` to an older client. Never delete the database as a recovery shortcut. Checkpoint version 1, portable scenario format 1 and the scientific compatibility revisions evolve independently.

IndexedDB belongs to the browser profile and origin. Paths on the same origin can share storage. A different hostname, scheme or port requires explicit transfer. Clearing site data, ending private browsing or browser eviction can remove local records. See [MDN's storage and eviction guide](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria). A future exported scenario can transfer the saved sky between hosts. Private work requires a separate migration decision.

## Verification

Run `npm test -- src/persistence tools/release/storageCases.test.ts` for the contracts and evidence checks. Run `npm run check:storage` for [real IndexedDB tests](../e2e-storage/storage.spec.ts) in Chromium, Firefox and WebKit. Each case has its own disposable database on a loopback fixture. Two pages share one database for the race test. The fixture exercises real transaction aborts and blocked upgrades, and simulates denied access and exhausted quota without filling the device.

The command requires all cases in all three engines, records the input fingerprint and saves reports under `release-evidence/`. It requires no WebGL context. See [9B.1 verification](milestone-9.md#9b1-verification) for results. Closing and reopening the connection across page reloads is covered. [9B.2 verification](milestone-9.md#9b2-verification) adds a full Chromium restart and checks the library through the actual interface. Restart qualification across engines and file transfer remain in 9B.6.
