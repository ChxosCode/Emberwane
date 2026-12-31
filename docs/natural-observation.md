# R2 · Natural observation and discovery

**[R2 complete](realignment-retrospective.md).** M · Guided follows the [R1 observation shell](exploration-foundation.md). See the [visitor guide](guides/observation.md) for the controls. [R3](saved-observations.md) adds saved observations and starts at the current time. Use **Explore → Examples → Watch Geminids** to revisit the original featured crossing.

## Observe first

**Sky** opens Highlights on request. The featured event and one field note share the panel. Fold the note to shorten the panel. Identify a subject by its label or the card. **View all** links numbered markers to a short list of subjects in view and opens the subject directory. Find still searches beyond the camera. Only the visitor chooses whether to center a target.

The [field guide](../src/observer/fieldGuide.ts) uses projected catalog positions and explicitly authored notes. It offers up to four subjects at a time. The miniature finder follows recognizable groups, currently the Great Square, Summer and Winter Triangles, Big Dipper bowl, Orion’s Belt, Gemini twins and the Polaris–Yildun pair. Selection follows catalog identities. A chart needs a visible pattern with usable separation. Its connecting lines indicate the pattern, not constellation boundaries. Details adds labels when space permits. Selecting another member keeps the clock and camera independent.

[Explore → Examples](../src/exploration/visits.ts) groups eleven temporary visits under Meteors, Skies and Comets. The two former model comparisons are accessible by replaying the corresponding Watch visit with the witnessed model. The hypothetical fireball and terrain comparison remain. Winter’s Last Light and other compatible authored skies retain their replayable events. Ordinary visitors can watch, identify and replay those events. Editing an individual meteor is reserved for research.

The [O2 guide](guides/observation.md#explore-this-night) calculates additional viewing opportunities. A seasonal meteor window suggests a direction and time when the shower is active. It promises no particular crossing. For a repeatable meteor, choose one of the Watch examples. A suggestion in **Sky** opens the guide for review. In **Find**, a result beginning with **Visit** goes directly to the opening.

## Which crossing?

| Action                  | Selection and clock                                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Watch again             | Restore featured framing with a short lead-in at normal speed.                                                                                                              |
| Replay in Highlights    | Pause on the featured meteor’s strongest received light at this site when available. A fully hidden path has no received peak.                                              |
| Tap a streak or press I | Revisit the selected or last qualifying in-view event at its recorded instant.                                                                                              |
| Brightest this minute   | Compare the received peaks of events grouped by emission minute across the sky.                                                                                             |
| Find a meteor           | Pause and check the rest of this minute, then up to ten more minutes. Use the strongest qualifying contrast in the first matching minute. Cancellation retires the request. |

The [search](../src/observer/skyReport.ts) requires at least 0.5 modeled probability if watching the appropriate part of the sky. That threshold is a discovery heuristic. A search result makes no claim that a visitor saw the event. The old observer draw and the fixed field of attention do not select the result.

[Replay](../src/components/MeteorReplay.vue) presents the origin and principal measurements together. The curve uses received flux relative to the same meteor’s peak, sampled with the observation's terrain, cloud field and extinction. Magnitude is logarithmic. The brightness slider never rescales this measurement. Entry, luminous onset, end and wake are distinct. A single flight owns the playback interval even if other solutions are available. Closing the card keeps the graph and the cursor. Use the badge while the head is visible or the event button on the graph at any time.

## Controlled variation

| Control            | Interpretation                                                                                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity           | 25–400% of the in-season arrival rate, in steps of 25%. Thinning uses a stable per-entry draw. Extra streams have independent addresses.                                                                                                                  |
| Brightness         | 1×, 2×, 5×, 12× or 40× presentation gain. The calculation and environmental flashes keep physical light.                                                                                                                                                  |
| Fireball frequency | Natural retains the calibrated population. The three creative levels add large-body candidates at 0.1%, 0.5% or 2% of ordinary arrivals, starting at 10 g within the supported mass distribution. A candidate may be faint, obscured or outside the view. |
| Regenerate         | Advance the independent meteor seed. Undo restores the last pattern. Restore natural restores the original seed, 100% activity, natural brightness and the natural population.                                                                            |

[Generator streams](../src/simulation/arrivals/streams.ts) preserve natural event identities, timings and attributes. Controls do not create out-of-season meteors. Physical results of retained entries stay the same. Place, camera, lighting, weather, aurora, display switches and manually placed regions remain independent. A population change invalidates stale camera sightings and worker queries. A previous experiment that would be lost requires confirmation. Pinning a slider changes only the control surface. Selecting the secondary property in the primary selector swaps the pair.

## Compatibility and checks

Adjusted observations use portable format 7 and private checkpoint 8. An untouched observation keeps its prior format. The stored original seed makes natural restoration possible after a save, transfer or new season. Existing fixed-shower saves retain their explicit stream. Personal replay state belongs to the private workspace, not to a shared file.

Run the normal development server and open the local URL with `?research` to reach the existing Flight, Train and Recovery tools and technical examples. The query has no effect in production. In the ordinary Library, **Earlier studies** can reopen an existing private study with its original instruments. Newly captured Guided replays carry an explicit marker. Older studies missing that marker retain their original editors. The separate `?demo` demonstration remains available directly.

Run `npm test`, `npm run lint`, `npm run format:check`, `npm run build` and `npm run test:r2`. The last command exercises the R1 and R2 journeys and the packaged Guided smoke test using the existing build. Older suites targeting the previous default editor interface and full hosted qualification remain separate from this milestone. Touch emulation does not establish physical phone or native Safari coverage.
