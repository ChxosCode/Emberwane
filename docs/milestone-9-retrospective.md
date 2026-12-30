# Milestone 9 retrospective · Scenarios and Aurora

December 27, 2026 · Local M9 branch through `702644c` · [Delivery record](milestone-9.md) · [Roadmap](history/roadmap.md#9-scenarios-and-aurora)

**Milestone 9 met its core product goal. I recommend closing feature development for this cycle.** Emberwane now lets someone watch a meteor, investigate its visibility, change it and give a friend a night they can replay. The sky still opens directly into the Geminids over Open Prairie.

The biggest remaining uncertainty is whether people can make that journey unaided. The other open question is how the whole experience behaves on the devices friends will actually use. The next discussion should be about readiness for a limited tester build. This retrospective authorizes no merge, publication or production release.

## What we set out to do

The [original brief](milestone-9.md#what-success-looks-like), recorded in `d6dce8d`, asked for a replayable night with one generated shower, one optional aurora and multiple authored meteors. It also asked that a creator be able to resume unfinished work without sending it to a friend. Judge the result by that handoff.

| Part of the handoff     | What worked                                                                                                                                                                                                            | Where the evidence ends                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Observe**             | A visitor can simply watch. **Watch again** returns to the featured crossing. The simulated sky continues outside the camera, including the light from overlapping authored fireballs.                                 | We do not yet know whether a visitor who missed the prompt can find that exact event again.                                              |
| **Discover**            | Flight separates the event’s emission, received light and chance of detection. Train and Recovery explain what happens afterward. The same meteor can be easier or harder to see against different skies.              | A simulated reference observer can miss something the viewer clearly saw. Whether people understand that distinction needs observation.  |
| **Create**              | A visitor can start with an existing crossing, apply a trial, place another event, choose an opening, preview it and share a saved copy. An independent private study can survive a restart.                           | Scripted journeys demonstrate that the controls work. We have no newcomer completion rate for this sequence.                             |
| **Exchange and replay** | The [9I exercise](scenario-qualification.md#interaction-and-science) exchanged files among three browser engines, recovered a recipient’s variation and checked direct seeks, off-camera light and source replacement. | The original exercise explicitly calls for a second physical device. That step remains open. Weather added another file format after 9I. |

**My assessment is that observation is the easiest entry point and creation carries the highest learning cost.** A person can enjoy the sky without understanding the tools. Making a lasting change requires understanding which sky, version and time a command affects. That is the first thing I would investigate with testers.

## Four moments that explain the result

### 1. The same meteor changed from Missed to Seen

The [aurora comparison](aurora-study.md) earned its time. Turning toward the zenith exposed the difference between a pattern on the sky and folded curtains with depth. Prototype B made that motion convincing. The [integrated model](aurora-controls.md) also gave the display a consequence for someone watching meteors.

In the [AF11 comparison](aurora-controls.md#reproduce-the-geminid-comparison), changing only the aurora seed moved a bright fold away from a Geminid. The received peak stayed at +4.49 mag. The reference-field chance rose from 6.46% to 9.88%. With observer seed 9 the same random draw, about 7.92%, fell between those probabilities, so the outcome changed. With observer seed 1 both skies produced a miss.

Changing only tint or rendering quality preserved the result. Clouds can also attenuate the incoming light. In the [CL51 study](cloud-interaction.md#local-findings-and-limits), one observer had recovered by 20 seconds, yet the cloud bank transmitted only about 0.05% of the target star’s light.

**Keep the distinction between source, path, background, observer and presentation.** For each future effect, identify which of those can change and supply one matched example where the difference is easy to see. These examples test the model’s internal relationships. Real-world photometric accuracy remains a separate question.

### 2. Two different edits survived in the right places

The [first-meteor journey](../e2e/first-meteor.spec.ts) applied and saved a 316 mg meteor, then left a 710 mg trial unfinished. After reload, **Open** returned to the saved 316 mg event. **Resume** returned to 710 mg privately.

The [authored event definition](authored-meteors.md) also lets a replacement survive regeneration of the original shower. In 9I, moving the start two seconds earlier moved the relative addition and its opening by two seconds. The fixed replacement stayed at 08:01:26.533 UTC. Returning to the original shower restored the generated counts without doubling the replacement. This is the behavior future phenomena should inherit.

This separation justified the early investment in scenario architecture. It also created the hardest vocabulary in the product. **Apply to sky** changes the working observation. **Save** records a shareable version. **Resume** depends on a completed private checkpoint. The opening preview has its own clock. Two immediate reloads in P4 missed the latest unfinished seed edit. Waiting for the checkpoint restored it. Keep the explicit save boundary and treat any promise of instant recovery with care.

Location deserves the same precision. Changing the exported observer can leave geographic clues in a meteor’s source, placement or creative aurora anchor. A pinned cloud gap follows the local horizon. Moving the observer can therefore change the composition as well as the view. Preserve [file review](scenario-composition.md#share-a-copy) and the ability to inspect a proposed copy before download.

### 3. The best cloud decision came from looking back

Late in the research, the original prototype still had more convincing cloud undersides. Reopening the artistic decision with [Original B, Revived and Evolved](cloud-art.md) let us recover connected masses and softer shading while retaining the newer optical work. One [integration benchmark](cloud-integration.md#local-evidence) checked all 1,529 luminous flights in a simulated minute. Screening candidates reduced the CPU time from roughly 38 seconds to three and returned the same report. That is a good example of an optimization worth keeping.

The [production result](cloud-integration.md) is one low layer, bounded weather controls, deliberate placements and clearings, with Balanced 448 as the default. The earlier studies retain the high sheet and full overcast for comparison. The [temporal study](cloud-temporal.md) did not justify the extra history and motion handling. Independent frames fit seeking and instant replay well.

One compromise deserves scrutiny. [Switching clouds off](cloud-integration.md#weather-and-ownership) parks the field, including its motion. That sky also retains environmental flashes from eligible generated Thermal meteors. A sky with no cloud configuration keeps applied-only flashes. This protects older observations, but someone comparing two apparently clear skies may reasonably expect identical lighting. Ask what they expect before changing that behavior.

**Change the order of review next time.** Keep the original favorite alongside the latest candidate throughout the study. Compare the same daylight underside, twilight horizon, dark sky and meteor crossing in motion before advancing a technique. Give each experiment a user-visible question and an exit criterion. The missing art comparison cost more than a missing slider would have.

### 4. A correct screen could still fail during a transition

Carbon’s most valuable changes were the distinctions it made visible. **Watch Perseids** visits an example. **Set up Perseids here** stages a change at the current site. The Linked Strip rehearses an opening separately from observation. A temporary graph visit can return to the same correction. Pinning remains deliberate.

P4 challenged the assumption that the conversion was finished. A focused action could be completely covered. A dialog could be safe when rotated one way and overlap the cutout when the browser reported the same dimensions in a different order. A loading dialog and its underlying workspace could expose two DOM matches while only one action was available to a person.

[P5](carbon-polish.md#p5--targeted-corrective-polish) addressed the three reopened findings and the additional picker defect. At 568 × 320 with a 20 px Firefox minimum, the visible coordinate field grew from 10 of 34 px to all 34 px. The previously hidden **Restore value** action became fully visible under the same conditions. In the tightest layouts a field and its correction may take turns, and a study header can omit secondary details.

**Test transitions as soon as a complete journey works.** Include invalid input, delayed loading, a change of orientation, minimum font size, focus return and the saved result. Keep the application’s native focus and modal behavior under test. Waiting for a loaded inspector is a stronger assertion than accepting the first matching button.

## Where the milestone grew too far

The branch began at `d252506`. The first 72 commits reached the 9I candidate. Another 52 followed through P5. The latter included the Carbon redesign and a substantial part of [M15’s atmospheric work](history/roadmap.md#15-living-environments). These were worthwhile improvements, especially for keeping the sky visible while editing and for making atmospheric conditions affect actual observations. Bundling all of them into one closing review made the original finish line hard to see.

The next major feature should have **one ordinary observation, one discovery and one editable result** before deeper customization. Carry that result through save, replay and recovery early. If another system becomes worth advancing, record its own baseline and acceptance decision. Keep a favorite visual reference and an everyday user journey running alongside the technical research.

Two engineering costs deserve specific attention.

- **State ownership at navigation boundaries.** The dependency declarations and lockfile stayed unchanged. [App.vue](../src/App.vue) grew from 1,556 to 2,240 lines. More important than length, focus restoration, loading, preview and leaving a workspace cross several owners. When the next change touches one of these transitions, give its return destination and cancellation rule one owner and test the handoff. A wholesale shell rewrite has little support in the findings.
- **Research code in the shipped weather module.** The [production adapter](../src/renderer/clouds/productionLayer.ts) still supplies the same profile on both sides of a comparison interface. The [shared renderer](../src/renderer/clouds/index.ts) retains research branches. The optional P5 weather bundle still contains the [temporal shader](../src/renderer/clouds/temporal.glsl) even though the chosen path uses independent frames. Measure the cost of separating this code before changing it. Its presence alone says nothing about GPU time. Keep the matched cloud scenes as controls.

## Which evidence travels forward

| Revision                                                                       | Evidence we can use                                                                                                                                                                                     | Limit                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4dbc017` · [9I](scenario-qualification.md#local-qualification-results)        | Clean local qualification, cross-engine exchange, repeated overlap and recovery. Two 1 kg sources each peaked at 11.44 MW. Both together brightened the sampled ground and sky more than either alone.  | This predates Carbon and integrated weather. The measurements count desktop render submissions. Phone frame rate remains open.                                                                                                      |
| `216dd93` · [Carbon II.B](carbon-flight.md#verification-and-tester-deployment) | Last recorded tester deployment. The shared Flight interaction worked in Chromium and WebKit with touch emulation.                                                                                      | This is also the local main baseline. The later atmosphere and completed Carbon work are on the M9 branch. The live site was not queried for this retrospective.                                                                    |
| `85fddfa` · [Cloud E.3](cloud-integration.md#tester-readiness)                 | The production path loads weather on demand. A mounted test saves and reopens a clearing. The [weather transfer test](../e2e/cloud-storage.spec.ts) separates the saved sky and parked private weather. | The [exchange matrix](../tools/release/transfer.ts) covers older formats. A version 5 file carries weather. A version 6 checkpoint stays private. The matrix has yet to demonstrate weather-file exchange across all three engines. |
| `9185369` and `ec66667` · [P4](carbon-polish.md#verification-record)           | All 23 scripted journeys completed. The two unfiltered development runs passed 666/678 and 676/678. The second run still exposed the cutout defect and a study-loading test race.                       | The targeted test correction at `9272490` passed three concurrent repeats. Keep both full-run results visible.                                                                                                                      |
| `702644c` · [P5](carbon-polish.md#focused-verification--december-27-2026)      | Engineering passed 2,105 unit tests. All 89 focused browser cases passed, with no retries or resize-loop reports. The four layout corrections have direct evidence.                                     | No complete unfiltered run on this revision. No inference of physical-device or release qualification.                                                                                                                              |

**Performance is promising on the reference Mac, with little basis for generalizing.** The [first Carbon assessment](carbon-neutral.md#performance-and-limits) left only 123 ms in the slowest High-quality 4 Mbps startup sample. The [137-track Train case](carbon-flight.md#performance-follow-up) later slowed, with much of the difference occurring before the click reached the application. The [cloud study](cloud-qualification.md#decision-record) missed its 1× GPU target and had inconsistent Firefox results. P4’s short paired desktop runs showed similar survey readiness around 875 ms. They did not repeat those demanding workloads. Revisit them under matched conditions before attributing a slowdown or spending time optimizing it.

## What to do with this retrospective

1. **Preserve the familiar opening.** Use [Winter’s Last Light](scenario-composition.md#try-winters-last-light) as a second, editable example. In about 22 seconds, its three authored Geminids take the viewer from a 100 mg glint to a 1 kg fireball. The overlapping pair used for qualification is a separate case. A first-time visitor should remain free to just watch.
2. **Discuss tester readiness next.** Select one candidate for the current branch, identify its outstanding checks and decide which evidence is needed for a limited audience. Include a weather-enabled file exchange and the original two-fireball replay on another physical device when available. Keep that decision separate from Gold D.
3. **Let people challenge our assumptions.** After a separately approved test build, ask someone to find the meteor they just missed, make a brighter version and tell us what a friend will see. Before opening anything, ask what they expect Open and Resume to recover. Listen for wrong predictions and repeated actions. Keep individual notes private. These prompts supplement the [deferred five-person newcomer study](gold/newcomer-study.md).
4. **Leave six research decisions open.** The [polish register summary](carbon-polish.md#remaining-evidence) retains replay discovery, parallel panels, desktop More, Resume wording, hidden controls and waiting feedback. Scripted success cannot decide them. Firefox focus re-entry, pointer behavior at 200% zoom, physical devices and sustained weather performance also need their own evidence.

I would wait for real use before another general polish pass. The most interesting [M10 question](history/roadmap.md#10-natural-observation-and-persistent-trains) is whether people will stay to watch the sky between crossings. Persistent trains during ordinary observation, the shower creator and concurrent generated showers remain future work.
