# Gold B — User experience and discoverability

[Gold MVP release plan and progress](README.md)

**Proposed · Awaiting phase discussion.**

Help a visitor witness a meteor, replay it, inspect its flight and return to a familiar sky. Start with first use and work protection. The browser review identified risks. Newcomer testing is still outstanding.

## B.1 First-time experience

**High priority.** The opening hint encourages dragging just before the featured Geminid crosses the original view about seven seconds in. Someone following that advice could miss it.

- Open directly on the Geminids over Open Prairie. Keep controls hideable and the sky free of branding.
- Try a brief, dismissible cue identifying the simulated Chicago sky and where to look. Introduce movement and zoom afterward. Preserve immediate camera control.
- Make **Rewind 10 seconds** easy to discover after the crossing. Preserve the seeded event, natural timing and quiet intervals.

## B.2 Navigation and information architecture

**High priority for exits, medium for menu order.** Explore offers fourteen choices. On a phone, Custom observation falls below the first screen. The clock advances behind the chooser.

- Clarify the jobs of Explore, Sky Map and the shower panel. Group Watch and Inspect examples by purpose, describe the expected experience and keep technical demonstrations accessible.
- Decide whether Explore should hold playback while it covers the sky. Test cancellation from both playing and paused observations. Preserve live readings in Help.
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
