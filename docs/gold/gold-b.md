# Gold B — User experience and discoverability

[Gold MVP release plan and progress](README.md)

**B.1 through B.5.5 complete.** Gold B stays open. The [newcomer study](#b56-newcomer-study) is deferred until five first-time participants are available.

Help a visitor witness a meteor, replay it, inspect its flight and return to a familiar sky. Start with first use and work protection. The browser review identified risks. Newcomer testing is still outstanding.

## B.1 First-time experience and meteor replay

**Complete · December 17, 2026.** The opening Geminid emits light for about 299 ms. Another event peaks just 375 ms after the featured peak and can take over **Last meteor**. Visitors can now replay or inspect the original flight even after turning away or waiting.

| Observation                | Looking direction   | Empirical peak UTC, nearest millisecond |
| -------------------------- | ------------------- | --------------------------------------- |
| Startup and Watch Geminids | Near the center     | 14 Dec 2026 · 08:01:27.462              |
| Watch Perseids             | High in the south   | 13 Aug 2026 · 08:18:22.000              |
| Moonlit Geminids           | Just below the Moon | 14 Dec 2024 · 08:06:07.991              |

The opening gives five simulated seconds of guidance, then clears the view through the flight, its 180 ms wake and a 250 ms margin. Eight seconds of actions follow. Only the ordinary opening offers a four-second camera tip to visitors who have yet to move. Dismissal lasts for that visit. The actions remain available in the shower panel.

**Watch again** restores the featured framing and plays at 1× from three seconds before onset. **Inspect** opens the selected event at its precise Empirical peak. Both use the current observation and preserve the saved experiment. **Last meteor** and **I** still select the most recent qualifying in-view event. The existing Thermal example, normal time steps, dark intervals and atmospheric calculations remain unchanged.

The Explore playback hold moved here from B.2. Opening the chooser holds the last displayed frame. Cancellation restores the prior playback state. Help stays live.

- [x] Verify the three pinned entries, independent recent-event selection, late replay, compatible settings and saved work.
- [x] Exercise the introduction, explicit dismissal, keyboard focus, compact controls and Explore cancellation on a controlled clock.
- [x] Complete verification against the development and production suites and scientific and visual references.

### B.1 verification

The [featured meteor tests](../../e2e/featured-meteor.spec.ts) cover the opening, neighboring flight, saved 316 mg experiment, compatibility, keyboard focus, touch and graphics retry. The [Explore tests](../../e2e/explore-hold.spec.ts) cover cancellation, handoffs, overlapping holds and live Help. At 568 × 320 a focused cue initially covered the Moonlit peak. The corrected cue fits between the panel handles, leaving both the Moon and the meteor selectable. A failed draw now preserves guidance until graphics recovery presents the frame.

| Check                      | December 17 result                                                                                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`            | Lint, formatting, 1,052 Vitest cases in 150 files, strict types and build passed.                                                                                                                                                                                     |
| Development browser suite  | All 275 cases in 57 files passed with three workers and zero retries, skips or flaky results. Used a dedicated IPv4 server because another Vite session owned localhost. The [suite selection check](../../tools/release/selection.ts) confirmed the complete report. |
| `npm run check:science`    | Offline Perseid artifacts, 23 Python tests, 257 focused Vitest cases, two replay references and the material study passed. The Vitest counts overlap the full suite.                                                                                                  |
| `npm run check:assets`     | Delivery, documentation, survey, panorama and shader checks passed. Exit 2 for the same 49 unresolved download references as Gold A, zero new defects.                                                                                                                |
| `npm run check:production` | All 29 browser cases passed, including the [opening and exact replay journeys](../../e2e-production/journeys.spec.ts).                                                                                                                                                |
| `npm run check:visual`     | 42 stills, 35 sky controls and the measurement CSV matched pre-Gold byte for byte. The interface was checked separately in Chromium at 1280 × 800, 320 × 568, 390 × 844, 568 × 320 and 844 × 390.                                                                     |

These are standalone checks on the B.1 working tree based on `a0e744a`. The asset and production checks agreed on all 41 built files, 8,466,756 bytes, SHA-256 `612e87f60cf59c0f52855b787f832b7a7fa7a35215ce77ffeb8948e78ddb8c34`. The [committed release procedure](verification.md) remains separate. Development ResizeObserver notifications remain with Gold C alongside physical device checks. The newcomer study remains open for B.5.

## B.2 Navigation and information architecture

**Complete · December 17, 2026.** The telescope and **M** open **Observation settings**. Use the date handle for the live **Sky map**, including **Sky conditions**, guides and display. The shower's **Activity** panel holds featured replay, discovery, local entries and all-sky reports.

### Choosing a destination

The first three actions in **Explore** are **Watch Geminids**, **Watch Perseids** and **Custom observation**. The remaining eleven choices are grouped under **Explore the sky**, **Investigate meteors** and **Compare**. A fixed heading keeps the close and leave controls available. Each experience describes what happens and whether it starts playing or paused.

An **Example** indicator marks a temporary visit, including a visit that looks identical to startup. The chooser names the original observation, time, intended playback state and saved work. Switching examples preserves the same origin. Restarting, switching and leaving have distinct discard prompts when edits would be lost. Canceling a warning inside Explore returns focus to the initiating item at the same scroll position. The observation remains held until Explore closes.

### Returning to the sky

| Action              | Destination                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Back to observation | The ordinary sky, time, view and playback saved before Flight.                                                             |
| View example sky    | The example's equivalent sky, including a prepared sky first encountered through a paused inspection. The visit continues. |
| Leave example       | The original observation or demo and its saved experiment, even after switching examples.                                  |
| Continue from here  | The inspected time, direction, landscape and conditions, paused at observation zoom with the original sky model.           |
| Back to flight      | The paused parent flight, retaining the study and using the study cursor if it falls inside the flight interval.           |

On larger displays, show both exits when there are two. With three or more choices, keep the immediate way back visible and put secondary destinations in **Other exits**. On small displays, navigation comes first in **More**. During a visit, **Leave example** leads the secondary choices. The interrupted-launch exit follows the request's original destination, including a direct return to the demo when a guided launch fails.

### Keyboard and editor continuity

Escape acts once per keypress. A field draft, native dialog, popover, hidden controls and temporary overlays take precedence over workspace navigation. Dismiss the focused or most recently used panel first. In a compact editor the first press folds it, the next closes it. Closing the editor explicitly still works in one action. Reselecting a folded tool in **Tools** reopens its section with draft, size and scroll intact. The wide toolbar remains a toggle.

**Back to view** undoes astronomical pointing. Dismissing its card leaves the camera in place. **Reset view** restores the designated framing at the current time. A custom sky uses north at 24° altitude and 72° vertical field of view, even if it opened centered on the radiant.

- [x] Check every Explore destination and the three primary choices without scrolling across the eight target viewport sizes.
- [x] Verify the folded editor, keyboard focus, nested dismissals and distinct restart, switch and leave warnings.
- [x] Complete development, production, upgrade, science, asset and visual verification.

### B.2 verification

The [Explore tests](../../e2e/explore-choices.spec.ts) cover all 14 choices, initial playback states and keyboard order. The three primary actions and the fixed heading were checked with and without an active visit at 320 × 568, 390 × 844, 568 × 320, 844 × 390, 768 × 1024, 1024 × 768, 1280 × 800 and 1920 × 1080. The [navigation journeys](../../e2e/navigation-context.spec.ts) verify canceled switches, focus, scroll, time and restore of an unrelated saved experiment. The [dismissal cases](../../e2e/dismissal.spec.ts) cover nested panels, keyboard repeats, valid and invalid drafts, scroll and editor reopening.

The first candidate exposed a test selecting the loading dialog’s temporary exit just as the dialog closed. The corrected tests wait for the active sky. A subsequent run was interrupted by system sleep. All attempts were retained. The complete [verification procedure](verification.md) passed engineering on `b68c75a1acd6ca105b23b80ad547bd273c33769b` in one awake run with no skipped or retried browser cases. Reproduce with `npm run check:release -- --ref b68c75a`.

| Check                 | Result                                                                                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Development           | Lint, formatting, strict TypeScript, build and 1,057 Vitest cases in 151 files passed.                                                                                                                                        |
| Browser journeys      | 291 development cases in 60 files, 31 production cases and five A.3 upgrade cases passed.                                                                                                                                     |
| Scientific and visual | Offline calibration, 23 Python tests, material study, assets and runtime benchmarks passed. All 42 stills, 35 sky controls and the measurement CSV matched the pre-Gold reference. Three clips passed automated verification. |
| Distribution          | All 41 files passed delivery and final integrity checks. The four downloaded guides retained exactly the 49 known broken references, zero new. The verifier returned exit 2.                                                  |

Local evidence is under `release-evidence/2026-12-17T13-37-36.972Z-release-51527bcf/`, including the production navigation captures and the 8,477,859-byte distribution with SHA-256 `f9207531b63fec63b99ceb839dbad959dbae098e03c3ed0c68b16326ea723523`. Newcomer testing and guide repair remain open for B.5. The 16 development ResizeObserver notifications, human motion review and physical-device qualification remain with Gold C.

## B.2.1 Hosted testing and licensing stabilization

**Complete · December 17, 2026.** The repository and [tester build](https://chxoscode.github.io/Emberwane/) became public after B.2. The existing deployment remains live. [Gold D](gold-d.md) owns the production host decision and remaining attribution review.

- [x] Restore root builds by default and support the explicit Pages base. Restrict distributed public files to the reviewed set.
- [x] Check every push to main. Require a manual run from main for upload and deployment of the exact [tested artifact](verification.md#github-pages-testing).
- [x] Warn testers only for reviewed guide defects and keep new defects blocking. Keep formal verification strict.
- [x] Distinguish original work from [third-party materials](../../THIRD_PARTY_NOTICES.md). Link credits from Help, verify the public notices for 28 non-development packages and three build helpers and [audit installed development packages](../../INSTALL-LICENSING.md) separately.
- [x] Verify the root candidate and prefixed build, then check GitHub validation and confirm the existing deployment and both tags remain unchanged.

### B.2.1 verification

The clean candidate `9f9af219581b1bc7fa32d6e679a3478027a1115d` passed the engineering checks in `release-evidence/2026-12-18T02-36-06.698Z-release-eba87c7a`. The formal result was exit 2 for 49 reviewed guide references and zero new ones. B.5 owns the repairs.

| Check                    | Result                                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root build               | 52 files, 8,820,090 bytes, SHA-256 `8b2b396860ea16da90572f26be7806b47664ed5ea7e72389b46bd429566aabe0`                                                                        |
| Pages build              | 52 files, 8,820,400 bytes, SHA-256 `46890304569e79c6531c19388822813dcc6657b2f0f7981ecb0b83b72d96a18b`                                                                        |
| Engineering              | 1,076 Vitest cases, 291 development, 31 production and five upgrade cases passed.                                                                                            |
| Science and presentation | 23 Python tests, the material study, shader and asset checks, all 77 reference images, measurements, three clip checks and runtime benchmarks passed.                        |
| Pages                    | Two Chromium journeys passed at `/Emberwane/`. All 62 invalid paths returned 404. When deliberately given a root build, the verifier stopped before exposing an upload path. |

The prefix run is in `release-evidence/2026-12-18T02-51-50.821Z-pages-9a051757`. Both builds have identical public files. GitHub’s Linux runner reproduced the Mac Pages digest across all 52 files. Local and Linux installs verified the same 31-package public notice. The Mac audit covered 90 installed packages and 44 absent optional development packages. Linux covered 89 and 45 respectively.

The [candidate push](https://github.com/ChxosCode/Emberwane/actions/runs/50212739608) passed validation. GitHub skipped the upload step and deploy job. The Pages deployment remained `8648969701` at `a915761` with identical hashes for all 52 hosted files. Both annotated tags retained their object IDs. The new Help links and updated notices will reach testers only with an approved manual update.

Gold C will review 15 development resize notifications and the reference machine’s cold startup measurements. Controls appeared after 292 ms locally, 2,243 ms at 10 Mbps and 2,845 ms at 4 Mbps. No resize errors appeared in the production suite. Gold D retains the [remaining attribution review](../../INSTALL-LICENSING.md#remaining-review-for-gold-d).

## B.3 Observation configuration

**Complete · December 17, 2026.** Use the telescope, **M** or **Explore → Custom observation** to edit the visible sky. The clock holds until you leave settings. Closing returns to that sky. An explicit restart creates a new observation even when the fields are unchanged.

| Action                       | Effect                                                                                                                                                                                       |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use peak date**            | Change only the UTC date in the selected year. The peak hour and the best local conditions may differ from the selected time.                                                                |
| **Use Chicago preset**       | Replace latitude, longitude, elevation and UTC start with the selected shower’s Chicago preset at 08:00 UTC in 2026. Keep the other settings.                                                |
| **Enable flights**           | Add meteor streaks to the draft, retaining any entry markers.                                                                                                                                |
| **Start observation**        | Open an astronomical observation from the direct fictional demo.                                                                                                                             |
| **Restart observation**      | Start the configured sky at the chosen UTC, preserving play or pause and zoom. Reset speed to 1×, clear prior selections and featured replay, and center an available above-horizon radiant. |
| **Start custom observation** | Begin from the settings of the [visible example](../architecture.md#8b5--choosing-a-shower), ending the visit. Identify the previous observation before replacing it.                        |

Each shower keeps its model, material, breakup and minimum mass for the current visit. Coordinates, UTC, conditions, seed and display choices are shared. Input errors block submission and retain their drafts. Enter commits a numerical field and Escape restores an outstanding field edit before dismissing the dialog. A canceled work-loss warning returns to the intact draft. A failed landscape load preserves both observations until a successful retry.

The preview distinguishes incoming activity relative to the modeled peak from observing conditions and enabled layers. It explains the primary limitation and shows additional ones. Valid inactive skies, daylight, low radiants and skies without flights remain selectable. On short screens, **Details** expands the readings while the action, UTC start, main issue and saved-work warning remain visible.

- [x] Exercise calendar, coordinate and seed corrections across disclosure changes, rotation and compact keyboard layouts.
- [x] Verify both showers, presets, unfavorable skies, overrides, entry markers and disabled flights.
- [x] Confirm restart consequences and protect active and suspended work through cancellation, failure and retry.
- [x] Verify the clean candidate and Pages build, the validation workflow and unchanged tester deployment.

### B.3 verification

Candidate `ef0d4583aa6e0fa23f7e52790a5c9b24228b20e9` passed engineering in one clean [release run](verification.md#verify-a-committed-revision). The only failed stage was guide portability. Exit 2 keeps production blocked for 49 reviewed references and zero new defects. B.5 owns those repairs.

| Check                            | Result                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering and browser coverage | 1,082 Vitest cases, 298 development journeys, 31 production journeys, five upgrade cases and three Pages journeys passed.                                            |
| Reference checks                 | 23 Python tests, the Perseid studies, asset and shader checks, all 77 reference images, the measurements, three automated clip checks and runtime benchmarks passed. |
| Root                             | 52 files, 8,832,735 bytes, SHA-256 `0028076b35aa0ee8edf7fd0821ed9a27563b688de7e3d05c079f4e3f4377ae04`                                                                |
| Pages                            | 52 files, 8,833,045 bytes, SHA-256 `9c59a8922b3564a0acff96d2f0e6651cb205f36bbf59968d7b7b53bf04894311`                                                                |

Chromium checks covered 1280 × 800, 390 × 844, 320 × 568, 844 × 390 and 568 × 320. In a short landscape view the expanded preview could hide the focused input when the keyboard appeared. Returning to a field now collapses the extra readings. With only 174 pixels available, the edited elevation and restart control remained visible even with flights off. Tests also covered the invalid observer seed across location correction, numerical Enter and Escape, simultaneous limitations, the Chicago and peak-date shortcuts and protection of two experiments during a canceled restart and a failed landscape change.

The [GitHub push check](https://github.com/ChxosCode/Emberwane/actions/runs/50218377060) matched the local Pages digest. GitHub skipped upload and deployment. The live tester deployment `8648969701` at `a915761` retained all 52 file hashes. Both annotated tags were unchanged. Local evidence is under `release-evidence/` in `2026-12-18T03-20-44.455Z-release-2d4244be`, `2026-12-18T03-20-51.317Z-pages-9831d729` and `2026-12-18T03-09-53Z-b3-site-71mefR`.

Gold C retains physical device and assistive technology checks, human motion review and 16 development resize notifications. The production suite logged no resize errors. Cold startup took 293 ms locally, 2,253 ms at 10 Mbps and 2,853 ms at 4 Mbps. Newcomer testing remains open for B.5.

## B.4 Scientific clarity

**Complete · December 17, 2026.** Keep each reading tied to the event, observer, model and instant that produced it. Preserve the scientific solvers, catalog, camera controls and deterministic replay.

| Area         | Interpretation                                                                                                                                                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity     | [Local entries and all-sky reports](../numerical-sky.md) use different regions and clocks. Expected detections sum the probabilities for one fixed field. Simulated detections use the seeded observer.                                                          |
| Flight       | [At-cursor readings](../inspection.md) can follow a component. Detection always uses the whole flight. Compact displays pair the reference field probability with the outcome, with both probabilities available in Observation.                                 |
| Models       | Distinguish the sky model, selected comparison, modified trial and last applied result. Preserve units within a comparison. Source power is the common quantity alongside illumination, surface and elemental graphs.                                            |
| Display      | Enhanced applies 40× gain. Physical values and detection remain unchanged. Display diagnostics can report clipping.                                                                                                                                              |
| After flight | [Train](../trains.md) separates relative source and received light. [Recovery](../recovery.md) separates instantaneous illuminance, accumulated exposure, target visibility and adaptation at a fixed gaze. A blocked search ends with an unknown crossing time. |

- [x] Verify the two Chicago minutes and the north/south reference field comparison with the same Perseid.
- [x] Verify distinct peak times, model metadata, changed quantities, fragmentation, unapplied edits and enhancement.
- [x] Verify compact layouts, accessible readouts, relative train channels and Recovery baselines and search outcomes.
- [x] Qualify the root candidate, Pages artifact and unchanged deployment. Preserve both tags.

### B.4 verification

Candidate `c3d001e732925c33f72d77f8217794766b09b639` passed engineering in one clean [release run](verification.md#verify-a-committed-revision). The formal result was exit 2 for 49 existing guide references and zero new defects. B.5 owns those repairs. The first attempt on `038d6e8` found a test expecting the old surface chart name. The revised assertion requires the full quantity, unit and whole-flight scope. Root and Pages file hashes matched their respective first builds.

| Check       | Result                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering | 1,093 Vitest cases across 156 files and 23 Python tests passed.                                                                                                         |
| Browsers    | 303 development, 31 production, five upgrade and three Pages journeys passed.                                                                                           |
| References  | Both shower studies, the survey, landscape and shader checks, all 77 reference images, the measurements, three automated clip checks and the runtime benchmarks passed. |
| Root        | 52 files, 8,852,172 bytes, SHA-256 `82b208f61bd0ffeab2c548c896e48914e46f2db8979393d9eace034fad220454`                                                                   |
| Pages       | 52 files, 8,852,482 bytes, SHA-256 `bb7b91998f4ace2a6528b1bf7db45b837fb561bf78e00a90e94a5347bd74bd75`                                                                   |

The opening Geminid minute retained 24 local entries, 73 candidates, 1.42 expected detections and one simulated detection. The 08:00 UTC Chicago preset retained 63 candidates, 1.28 expected and zero simulated detections. For the featured Thermal Perseid, a north-facing reference field gave 1.81% and Missed while the best-path estimate remained 100%. The guided south-facing field gave 100% and Seen. The Classical emission, received and best-contrast jumps retained 08:18:22.357, .364 and .363 UTC respectively.

Chromium checks covered compact portrait down to 320 × 568, short landscape down to 568 × 320, the 760/761 px breakpoint and desktop layouts. They verified that the camera row leaves the field result visible, specialized graphs identify their power comparison, and switching observers or rendering gain preserves the intended measurements. Recovery tests distinguished an obstructed search from a completed search with no crossing.

The [GitHub candidate run](https://github.com/ChxosCode/Emberwane/actions/runs/50228194319) reproduced the local Pages digest and skipped upload and deployment. Deployment `8648969701` at `a915761`, all 52 hosted file hashes and both annotated tags stayed unchanged. Local evidence is under `release-evidence/` in `2026-12-18T04-36-13.583Z-release-6939e793`, `2026-12-18T04-33-16.871Z-pages-a073e90c` and `2026-12-18T04-01-01Z-b4-site-MO7Slk`.

Gold C retains physical-device, assistive technology and human motion review. The development run recorded 15 resize notifications. The production suite logged none. Cold startup measured 316 ms locally, 2,251 ms at 10 Mbps and 2,855 ms at 4 Mbps on the reference Mac.

## B.5 Help, feedback and documentation

**Engineering complete · December 18, 2026.** Keep engineering verification and newcomer usability separate. Updating the public tester site requires explicit approval after review.

- [x] **B.5.1 Help in context.** Open with the current task at the top. Preserve live playback, snapshots, keyboard preferences and credits across desktop and compact screens.
- [x] **B.5.2 Protect work.** Explain the temporary restore slot before editing. Name the meteor and its entry time. Offer touch correction and a route back to retained work with the layers off.
- [x] **B.5.3 Feedback.** Separate completed searches from interrupted calculations and solver limits. Keep recovery beside the affected control. Match shortcuts to available actions and focused controls.
- [x] **B.5.4 Visitor guides.** Deliver standalone [Observation](../guides/observation.md), [Flight](../guides/flight.md), [Train](../guides/train.md) and [Recovery](../guides/recovery.md) guides with stable filenames. Offer Retry and independent access to the current site when a guide has expired.
- [x] **B.5.5 Verification.** Retire the exception for 49 known issues across 40 destinations. Require both checks to exit 0. Preserve historical evidence, both tags and the existing deployment.
- [ ] **B.5.6 Newcomer study.** Wait for all five newcomers before starting the [study protocol](newcomer-study.md). Keep individual observations private and publish only aggregate results and follow-up decisions. Each task requires four of five unaided completions. Retest significant changes.

### B.5 engineering verification

The clean candidate `970ce421760376b8c1a891ffb275fcbbb07a2818` returned **exit 0** from both `npm run check:release` and `npm run check:pages`. The first run on `f2db6da` exposed a test that could select the loading dialog’s rollback action instead of the Flight exit. The corrected test waits for the exact flight time and dismissal of the dialog. The full suite passed on the corrected revision with no retries. Both distributions matched the first attempt byte for byte.

| Check            | Result                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering      | 1,116 Vitest cases across 157 files and 23 Python tests passed.                                                                                                                 |
| Browser journeys | 310 development, 33 production, five upgrades and four Pages cases passed.                                                                                                      |
| Guides           | All four documents were independently usable. All eight browser downloads matched their respective source bytes across both mounts. The 49 former defects have been eliminated. |
| References       | 42 stills, 35 sky controls, measurements and three automated motion checks passed, along with the scientific, asset and runtime checks.                                         |
| Root             | 52 files, 8,831,899 bytes, SHA-256 `beeeae5cbe7abf89234ad5f26f5b5e4516613ccb1756aa9ca79e896bbd45a7c5`                                                                           |
| Pages            | 52 files, 8,832,219 bytes, SHA-256 `9fed9b542b711a6a46cb8694377efd2251e2a61e79250b04043e8eb1f7c3a523`                                                                           |

Tests covered Help across desktop, portrait, short landscape and narrow screens, including the fictional demo, refresh during live playback and an edited meteor with both layers off. A delayed request was canceled when the visitor left the Help section. A temporary outage, a missing guide and an HTML fallback preserved a 316 mg trial and its cursor. A new tab started a separate session. Retry retrieved the requested Flight guide.

The [GitHub candidate check](https://github.com/ChxosCode/Emberwane/actions/runs/50240985542) reproduced the Pages build and skipped upload and deployment. Both annotated tags retained their original IDs. Deployment `8648969701` at `a915761` and all 52 hosted hashes stayed unchanged. Local run evidence is under `release-evidence/` in `2026-12-18T06-15-34.893Z-release-59f0b060`, `2026-12-18T06-12-57.858Z-pages-718fb923` and `2026-12-18T05-38-47Z-b5-site-5hpKZL`.

Gold C retains physical device, assistive technology and human motion review. Development logged 16 resize notifications and the production suite logged none. Startup took 291 ms locally, 2,245 ms at 10 Mbps and 2,870 ms at 4 Mbps.

### B.5.6 Newcomer study

**Deferred · December 18, 2026.** Wait until five first-time participants are available before running any sessions. There are no results yet. Leave the tester site unchanged. [Gold C](gold-c.md) can proceed independently, and the study remains a requirement for closing Gold B.

When five newcomers are available, review the [five tasks](newcomer-study.md#five-tasks) against the current interface. Check the intended main revision and Pages digest against the verified candidate. If the build changed, verify it again. Obtain separate approval to update Pages and confirm the hosted files match before inviting participants. Use the same build, prompts and scoring rules for all five sessions.

## Completion criteria

- [ ] Visitors can identify the simulated observation and witness or replay the opening event.
- [x] All existing tools remain reachable. Automated journeys verify that exit labels and actual destinations agree across workspaces. Newcomer discoverability remains part of the study below.
- [x] Switching showers, correcting inputs and canceling preserve the intended settings and work. See the [B.3 verification](#b3-verification).
- [x] Scientific labels, limitations and feedback agree with the applied result. See the [B.4 verification](#b4-verification).
- [x] Every visitor download is usable on its own. No download requires another file or external link. See the [engineering verification](#b5-engineering-verification).
- [ ] The [newcomer study](newcomer-study.md) reaches at least four unaided completions per task. Test witnessing a meteor, replaying it, changing showers, inspecting a flight and returning to the original observation. Record where people hesitate and retest changes.

Gold A owns recovery behavior and automated guide checks. Gold B owns wording, flow and guide content. Gold C verifies touch, focus, accessibility and device layouts. Gold D confirms public delivery on the hosted candidate.
