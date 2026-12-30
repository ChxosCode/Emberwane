# Existing product scope inventory

[Approved specification](product-realignment.md) · [Vision](product-vision.md) · [Roadmap](roadmap.md) · [Feature backlog](feature-backlog.md) · [Source index](scope/source-index.md)

**Scope approved · [R1–R3 complete](realignment-retrospective.md).** The baseline is the local application at `7ae7f74` on `codex/m14-comets`. The five registers map that baseline to the [approved realignment](product-realignment.md). A visitor should be able to play and understand a supported observation without learning the tools that created it.

The registers and journey gaps below describe the baseline for comparison. [R1](exploration-foundation.md) delivered Open Sky, the Essentials rail, the notification center, place search, local and UTC travel, and automatic seasonal activity. See the [current guide](guides/observation.md) for live routes. [R2](natural-observation.md) separates scientific instruments and individual authoring from ordinary discovery while retaining playback and compatibility for previous work. [R3](saved-observations.md) adds saved views and a private previous session. Its current-time start supersedes the curated default in the historical O01 row.

## Read the inventory

Each row keeps its original ID and baseline capability. The decision describes the main treatment of that group in the consumer experience. Read the last column for exceptions, dependencies and protections. Approval of a direction does not settle every control, data format or internal implementation.

| Detailed register                                          | Preserve | Simplify | Separate | Retire |   Total |
| ---------------------------------------------------------- | -------: | -------: | -------: | -----: | ------: |
| [O · Observation and discovery](scope/observation.md)      |       15 |       10 |        1 |      0 |      26 |
| [E · Sky and environment](scope/environment.md)            |       19 |       10 |        2 |      0 |      31 |
| [M · Meteor observation and science](scope/meteors.md)     |        7 |       11 |       19 |      3 |      40 |
| [S · Saved work and authored content](scope/saved-work.md) |       15 |        9 |        2 |      6 |      32 |
| [X · Shared interaction and reliability](scope/shared.md)  |       18 |        6 |        2 |      0 |      26 |
| **Capability groups**                                      |   **74** |   **46** |   **26** |  **9** | **155** |

- **Preserve** the useful outcome, even if the interface changes.
- **Simplify** the interaction while keeping the relevant behavior. For mixed rows this can include removing an editing route while keeping the ability to view its results.
- **Separate** specialist controls from ordinary observation. Preserve calculations that support the sky and retain research tools selectively.
- **Retire** the named consumer behavior in the realigned product. Protect supported playback, data and essential recovery paths during the transition.

The original assessment grouped the same 155 capabilities as 83 preserve, 43 simplify, 26 separate and three retirement questions. The table above reflects the decisions made across all five discussions. Counts describe groups, not code size, development effort or completed removals.

## Approved additions

The following decisions span or extend baseline capabilities. They introduce no extra inventory IDs. Detailed behavior is defined in the specification.

| Target outcome                                                                                   | Related baseline       | What changes                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [The present sky at a confirmed site](product-realignment.md#opening-and-movement)               | O01, E11–14, X18       | Unobstructed foreground by default. Keep Earth’s horizon and atmospheric effects, both existing landscapes and deliberately saved or guided framing.                                             |
| [Place and time navigation](product-realignment.md#place-and-time)                               | O02–08, O13–14         | Place search and curated destinations, local time with zone, precise UTC, Same moment by default or Same local time. Travel across the supported range without routinely restarting.             |
| [A naturally active sky](product-realignment.md#meteors-and-replay)                              | O04, O23, M01–08       | Resolve supported seasons from the date. Activity, Brightness, Fireball frequency and Regenerate replace technical configuration. Preserve explicit visibility and natural reset.                |
| [A short path from seeing to understanding](product-realignment.md#discovery-and-identification) | O16–26, M09–23, X05–07 | Contextual discovery, exact meteor replay, an integrated brightness curve and Current View interpretation. Preserve direct selection and reversible visits.                                      |
| [Environmental freedom](product-realignment.md#sky-and-environment)                              | E07–31                 | Both light switches stay. Retain one low cloud layer, placement and clearings. Simplify aurora parameters. Coordinate local quality settings with optional overrides when supported by evidence. |
| [Snapshot and session](product-realignment.md#saved-observations)                                | S01–13, S21–32         | Save this moment, deliberately update or make a new snapshot, preserve event-aware framing and offer a single previous personal session. Protect older records and private work.                 |
| [One recognizable interface](product-realignment.md#one-predictable-carbon-interface)            | O15–20, X01–15         | Common rail or toolbar, familiar HUD, optional auto-hide off by default, selective phone controls and accessible alternatives. Keep compatible settings even where an editor is unavailable.     |
| [Quiet application feedback](product-realignment.md#notification-center)                         | X16–23, S22, S26–27    | Session notification center with no routine floating toasts. Keep feedback by its control and urgent problems directly actionable.                                                               |

## Consumer retirements and retained outcomes

| Affected group                                                       | Leaves ordinary use                                                                                                        | Still matters                                                                                                                                                       |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [M15](scope/meteors.md#finding-the-right-meteor)                     | Prominent Seen/Missed verdict from a simulated observer                                                                    | Explain actual viewing conditions and brightness. Keep reference estimates distinct in research.                                                                    |
| [M34 and M37](scope/meteors.md#after-flight)                         | Dedicated Train and Observer Recovery editors                                                                              | Keep useful research and historical evidence. Protect affected work. Automatic trains remain a future opportunity. Graphics and session recovery continue.          |
| [S09 and S12](scope/saved-work.md#framing-and-rehearsal)             | Dedicated Opening editor and composition timeline                                                                          | Save a view, frame a brief event, preview where useful and honor existing opening rules.                                                                            |
| [S14–16 and S18](scope/saved-work.md#making-versus-playing-a-meteor) | First-meteor trial route, consumer event application and replacement, scheduling, placement and authoring-only corrections | Retain compatible event playback, timing, exclusions and lighting. The mixed S17 group also loses naming and management while keeping selection and identification. |

Two more decisions span larger groups. [O18](scope/observation.md#all-17-guided-destinations) removes the fictional demo from ordinary navigation. [M16–33](scope/meteors.md#flight-as-an-explanation) replace the Flight laboratory experience with identification and replay. These are included in their parent groups above.

## What the five visits reveal

The [roadmap’s five visits](roadmap.md#completed--exploration-foundation) are acceptance scenarios for the realignment. The [retrospective](realignment-retrospective.md#five-observing-visits) separates verified behavior from questions for observers.

| Visit                   | What works today                                                               | Decisive gap or unanswered question                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| A quiet evening at home | A real site and UTC drive the sky. A sky without luminous flights is possible. | Can someone choose a local evening without converting coordinates and time or treating an inactive shower as a mistake?                           |
| An August night         | A curated Perseid appears within seconds and can be replayed.                  | The date alone does not select the stream. The four agreed controls are a target. Today's filter, display gain and seeds have different meanings. |
| Hale-Bopp in 1997       | A temporary visit, site suggestion and explicit centering already coexist.     | Can someone predict which choice moves the observation and which action gets them back? This is a good reference for other discoveries.           |
| A favorite view         | A person can adjust clouds, frame an aurora and export the reviewed save.      | Can the sender predict the recipient's framing, exact location disclosures and the differences from private work?                                 |
| Twenty quiet minutes    | Hidden controls, full-sky replay and a keyboard or touch return already exist. | Does a person choose to stay, and can they recover what they missed? A sustained rendering measurement cannot answer either question.             |

## Dependencies that cross product boundaries

- **A quiet sky still has a generator.** [Setup](../src/observer/setupDraft.ts), [capture](../src/observer/scenarioCapture.ts) and [portable values](../src/scenarios/types.ts) require a shower, version, seed, model, profile, structure and minimum mass. Quiet and comet visits inherit that hidden choice. A new observation’s policy and an exact saved definition have different responsibilities.
- **A study can be older than its named observation.** [Open and Resume](scenario-storage.md#open-and-resume-work) can use different seeds. One owner can have a saved 316 mg meteor and a private 710 mg trial. [The recorded example](milestone-9-retrospective.md#2-two-different-edits-survived-in-the-right-places) demonstrates why any transition needs to protect both.
- **An editor has more than one entrance.** Keep the [17 baseline destinations](scope/observation.md#all-17-guided-destinations), [control aliases](../src/components/carbon/skySearch.ts), keyboard bindings, More, saved work, Help and downloadable guides in sync as routes move. A change to one toolbar leaves the other paths intact.
- **Removing a panel does not establish a speedup.** [Scientific workspaces load on demand](../src/observer/useWorkspaceModules.ts). Private capture, solver compatibility, verification and support may still carry costs. Evaluate those separately from startup and ordinary frame pacing.

## Evidence and decision boundary

The baseline comes from application routes, guides, simulation and persistence contracts, regression cases and the [M9](milestone-9-retrospective.md) and [M14](milestone-14-retrospective.md) records. The [source index](scope/source-index.md) maps all 111 Vue components under `src/components`. No new runtime, user, device or performance trial is implied.

Preserve supported playback and sharing initially. Older private checkpoints may contain divergent working skies and investigations. Their transition, the exact research tools to retain, and visual and technical choices remain open. Approval of the target experience does not authorize data deletion or application changes.
