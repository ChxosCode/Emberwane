# Gold B — User experience and discoverability

[Gold MVP release plan and progress](README.md)

**In progress · B.1 complete.** Discuss B.2 before implementation.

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

**High priority for exits, medium for menu order.** Explore offers fourteen choices. On a phone, Custom observation falls below the first screen.

- Clarify the jobs of Explore, Sky Map and the shower panel. Group Watch and Inspect examples by purpose, describe the expected experience and keep technical demonstrations accessible.
- Preserve the Explore hold and live Help readings established in B.1. Distinguish switching examples from leaving a visit when explaining discarded edits.
- Give the most common exit visual priority. Explain each destination before activation, including on touch screens. Check Escape, close and back behavior across Observation, Flight, Experiment, Train, Recovery and Help.

| Existing action    | Effect to communicate                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Return             | Restore the sky, camera, time and playback from just before inspection. During a visit this is the example sky. |
| Continue from here | Stay at the inspected instant and direction, paused at the previous zoom.                                       |
| Leave example      | Restore the original observation and saved experiment from before the visit.                                    |

## B.3 Observation configuration

**High priority.** Choosing Perseids in December correctly retains the date. The out-of-season warning appears far from the action that resolves it.

- Pair the warning with **Use peak date**. Explain that it changes only the date in the selected year, while **Chicago example** sets the site, date and time. Keep inactive dates selectable.
- Explain daylight and low-radiant conditions near the preview. Make further settings discoverable below the fold.
- Keep the [visible example as the starting point](../architecture.md#8b5--choosing-a-shower). Show restart time and consequences for saved work beside the action. Preserve drafts through correction and canceled confirmation. Canceling settings resumes the prior view.

## B.4 Scientific clarity

**High priority for ambiguous measurements.** Preserve meaning when compact readouts lose their qualifiers.

- Distinguish atmospheric entries, visible candidates, expected counts and simulated reference sightings. Explain whose gaze determines detection.
- Separate physical quantities from apparent measurements, geometric peaks from received brightness, and original flights from experimental replacements.
- Distinguish Empirical from experimental numerical models. Identify pending changes and illustrative recovery estimates. Explain that **Enhanced** boosts displayed light 40× while measurements remain unchanged.

## B.5 Help, feedback and documentation

**High priority for broken guidance and work loss.** Explain the one-experiment, in-memory restore limit before substantial editing. Review empty, loading, warning, failure and success messages. Put recovery actions near the affected controls.

Make the four downloadable guides self-contained or use stable public references. The initial review found 48 unresolved relative link occurrences. The A.5 verifier identifies 49 from A.4, covering 40 distinct destinations. See the [guide findings](verification.md#read-the-evidence) for per-file detail. Remove each dependency on a sibling document or private source file and rerun the checks. Align Help, tooltips, shortcut descriptions and the [inspection](../inspection.md), [sky](../numerical-sky.md), [Train](../trains.md) and [Recovery](../recovery.md) guides.

## Completion criteria

- [ ] Visitors can identify the simulated observation and witness or replay the opening event.
- [ ] All existing tools remain discoverable. Exit labels and actual destinations agree across workspaces.
- [ ] Switching showers, correcting inputs and canceling preserve the intended settings and work.
- [ ] Scientific labels, limitations and feedback agree with the applied result.
- [ ] Every download is usable outside the repository. All public links resolve.
- [ ] Proposed usability study with five newcomers reaches at least four unaided completions per task. Test witnessing a meteor, replaying it, changing showers, inspecting a flight and returning to the original observation. Record where people hesitate and retest changes.

Gold A owns recovery behavior and automated guide checks. Gold B owns wording, flow and guide content. Gold C verifies touch, focus, accessibility and device layouts. Gold D confirms public delivery on the hosted candidate.
