# 9A — Scenario architecture and simulation state

[Milestone 9 tracker](milestone-9.md#progress) · [Scenario decisions](roadmap.md#what-a-scenario-keeps) · [Current architecture](architecture.md#ownership)

**Discussion draft · December 19, 2026.** The M9 product goals are agreed. The design choices and implementation steps below are recommendations for 9A. No scenario API, file format or storage mechanism has been implemented.

## First proof

Pause the opening Geminids just before the featured meteor. Turn the camera away, change the zoom and capture the observation in memory. Visit the Perseids, then reopen the captured sky. The same meteor should cross behind the viewer at the same UTC. Rewind, turn and inspect it. Check the entry ID, flight and visibility against the original. Repeat in the other direction.

This exercise should work through the existing observer before adding a library, file picker, authored meteor or aurora. It should also work with no meteor layers visible.

## What belongs where

Keep a small, explicit TypeScript representation of the values needed to reconstruct the sky. A portable scenario contains the definition and its opening. Keep the personal workspace separately associated with the local copy.

| Owner                 | Proposed contents                                                                                                                                                          | Behavior                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenario definition   | Configured UTC start, observing site, landscape ID, shower and model revisions, model options, mass threshold, physical and observer seeds, conditions and reference field | Determine what exists and what the modeled observer can detect. Add authored events and aurora when their phases define them.                   |
| Scenario presentation | Intentional layer visibility, star appearance, Milky Way and planet visibility, spectral display, optics and enhancement                                                   | Recreate the chosen look. Presentation gain leaves measured light unchanged.                                                                    |
| Opening               | UTC, azimuth, altitude, vertical field of view, playback rate and autoplay                                                                                                 | First capture defaults to paused at the saved instant and view. Later saves retain a chosen opening unless the creator deliberately updates it. |
| Private workspace     | Working cursor and camera, selections, panel state, pending edits, experiment inputs, Train and Recovery settings                                                          | Resume work locally. Export excludes this entire record. 9A establishes the separation. 9B owns durable restoration.                            |
| Device and session    | Accessibility preferences, effective quality, temporary playback holds, viewport and navigation history                                                                    | Respect the recipient's capabilities and preferences. Keep these out of the scenario.                                                           |
| Runtime               | Workers, pending requests, buffers, compiled histories, textures and caches                                                                                                | Reconstruct on demand. Never serialize these resources.                                                                                         |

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

**Recommended capture policy.** Capture the active observation, including an explicitly chosen guided sky. Keep the example's return destination private. Within Flight, Train or Recovery, use the underlying observation and leave the trial, study lens and cursor in the workspace. Only **Apply to sky** in 9C promotes a trial. Keep the elapsed-time fictional demo separate from the first UTC-based scenario definition. Preserve its existing entry and return paths.

**An opening can miss its own meteor.** Above 1×, [numerical observation](numerical-sky.md) currently suspends the numerical meteor layer during playback. Record both the requested layer and the opening rate. Do not mistake temporary suspension for the creator switching flights off. For a numerical meteor showcase, recommend 1× or slower and flag faster autoplay in the 9H preview. Test that pausing restores the requested layer.

## Compatibility and reproducibility

- Version the scenario structure separately from the scientific inputs. Resolve the shower ID and arrival version through the [registry](../src/simulation/showers/index.ts), then check the calibration revision, generator compatibility and supported model. Follow the [existing version rules](showers.md#versioning-rules). Store the effective choices rather than relying on future defaults.
- Preserve independent sources of randomness. Changing the observer seed may change a detection draw. It must leave generated arrivals and physical solutions intact. A later aurora seed must be independent of both. Keep the reference field azimuth independent of the camera.
- Give an authored meteor its own event identity without changing the random inputs that determined its breakup. The current [fragmentation policy](../src/simulation/fragmentation/settings.ts) uses the entry ID for some draws. Document that dependency now. Implement replacement and duplication in 9C, including their separate validation path.
- Compare stable event identities and scheduled times exactly. Compare physical readings at the precision of their existing tests. The same vertical field of view covers different horizontal angles on different screens. Test the same direction and zoom, then check the composition separately in 9H. Keep reduced motion and landscape quality fallback local.
- Reject an unknown revision or unsupported combination before replacing the sky. Explain the mismatch. Do not silently substitute a different shower or model. A later migration can offer a separate upgraded copy.

## Opening safely

1. Validate finite values, units, bounds, revisions, available resources and model compatibility without touching live state. Reuse the domain validators. A new observation may choose a supported default. A recorded observation already made that choice.
2. Protect substantive edits before replacement. Prepare the target landscape and horizon through the [existing loader](../src/observer/useLandscape.ts). Associate the operation with the latest request so canceled or superseded loads cannot install a sky.
3. Reuse the guarded installation in [useObserver](../src/observer/useObserver.ts). Keep the current observation recoverable through preparation and first usable presentation. An invalid input, failed preparation or cancellation should leave the prior sky, camera, playback intent and work intact. Avoid running two complete renderers.
4. Release temporary holds only when the required resources and numerical coverage are ready. Preserve existing retry and return paths. Reject late replies for a replaced configuration through the [sky service](../src/observer/skyService.ts) and [response validation](../src/observer/skyValidation.ts).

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

## Proposed implementation order

| Step | Deliverable                                                                                          | Acceptance check                                                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 9A.1 | Inventory fields, owners, units and existing defaults. Choose representative reference observations. | Both showers, a sky with flights hidden, a numerical case and a modified observation have reproducible expected results before changes.                                  |
| 9A.2 | Define immutable scenario and opening values, compatibility checks and time rules.                   | Round-trip plain values in memory. Reject unsupported inputs. Verify absolute and relative scheduling against the same clock without introducing a general event engine. |
| 9A.3 | Capture a committed sky without side effects.                                                        | No camera jump, playback change, live reference alias, private experiment or temporary quality choice leaks into the capture.                                            |
| 9A.4 | Prepare and open the captured sky using existing restoration mechanisms.                             | Success restores the chosen instant and framing. Cancellation, missing terrain, superseded loads and stale worker replies preserve the correct sky and work.             |
| 9A.5 | Verify replay, isolation and integration.                                                            | Run the first proof for both showers, compare direct seeks with continuous playback, test pre-start recovery and exercise existing demo, example and study return paths. |

Keep storage, browser import, migration UI, permanent workspace recovery and sharing in 9B or later. Keep replacement rules, full event playback and auroral rendering in their respective [M9 phases](milestone-9.md#progress).

## Decisions to confirm before implementation

1. Should the first scenario format cover UTC observations only, with the fictional demo remaining an independent experience? Recommended for 9A.
2. Should a capture from inspection use the underlying observation while excluding temporary lenses, study cursors and unapplied trials? Recommended to keep experiments private.
3. Should authored layer and appearance choices travel with the sky while motion preferences and rendering quality stay local? Recommended for consistent intent across devices.
4. Should later saves preserve an explicitly chosen opening until the creator changes it? Recommended to avoid moving the audience's starting point during editing.
