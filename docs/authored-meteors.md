# 9C — Authored meteors

[Milestone tracker](milestone-9.md#9c-authored-meteors-and-experiment-application) · [Product decisions](roadmap.md#apply-to-sky) · [State inventory](scenario-state.md) · [Scenario library](scenario-storage.md)

**9C.1 establishes an internal, in-memory contract.** A completed Flight experiment can be captured as an immutable event and reconstructed independently of the active shower. The running app still keeps trials private. Applying one to the current sky, ordinary playback and saving authored scenarios are later steps.

## Identity and replacement

Suppose a creator edits the guided Perseid that entered at 08:18:21.488 UTC. They move the replacement one minute later and make a copy. The following keys have different responsibilities.

| Event                 | Selection and branch IDs | Source crossing | Physical draw key | Observer draw key | Suppresses |
| --------------------- | ------------------------ | --------------- | ----------------- | ----------------- | ---------- |
| Generated             | G                        | G               | G                 | G                 | None       |
| Replacement           | A                        | G               | G                 | G                 | G          |
| Addition or duplicate | B                        | G               | G                 | B                 | None       |

G is the complete original entry ID. A and B are distinct IDs beginning with `authored:`. [Allocate one](../src/observer/authoredMeteor.ts) at the start of each new authoring action. Reuse it throughout review, reconstruction and subsequent edits. Allocation uses the browser random source independently of all simulation seeds. The caller supplies that ID to the pure functions. Generated IDs contain dots. Fragment branches use slashes beneath the event ID.

The original cell determines the material realization, mixed structure and empirical scatter. The [draw keys](../src/simulation/arrivals/identity.ts) are derived during resolution. They cannot be supplied as fields in a definition. Generated entries have no extra fields and use their existing seeds. The [observer draw](../src/simulation/visibility/perception.ts) remains stable for a replacement while its detection probability can change with the physics or observing conditions. Independent copies have their own draws. A new observer seed leaves the trajectories alone.

[Resolve the entire collection](../src/scenarios/meteors/index.ts) before using it. Reject duplicate event IDs or two replacements of G, regardless of their schedules. The claim applies even when A is dark, hidden or scheduled outside the requested interval. Switching streams leaves A and B intact. If G returns, show A in its place and keep B. Removing A releases its claim. Only the active generator can bring G back.

## What a definition carries

The [event type](../src/scenarios/meteors/types.ts) has its own version. Only `definition` crosses the serialization boundary. The [reader](../src/scenarios/meteors/validation.ts) requires plain, closed records and copies nested values before freezing them.

| Input         | Rule                                                                                                                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source        | Original shower ID and arrival version, seed, population, entry ID and crossing UTC. [Exact lookup](../src/simulation/arrivals/index.ts) reproduces that cell without a local region query. In this revision it supplies the original Earth-fixed entry point and direction.                                         |
| Schedule      | Default to the original absolute UTC. A signed offset uses the configured scenario start. Both rules refer to atmospheric entry in whole milliseconds, as required by the [solver](../src/simulation/physics/path.ts). Opening time, private cursor, peak and flight samples keep their own precision.               |
| Physics       | The selected material profile and a complete Thermal experiment with mass, air-relative speed, bulk density, heat of ablation, luminous efficiency and optional breakup. An efficiency of zero is valid. The public and workspace readers share [editor limits](../src/scenarios/meteors/parameters.ts).             |
| Color         | Broadband carries no spectral recipe. Line settings carry the group ratios, line share and evolution. Material emission carries the composition fractions, release preferences, line share and evolution. Dormant recipes stay private.                                                                              |
| Appearance    | Inherit the sky by default. Explicitly selecting look A or B copies only optics, core width, envelope and glare. The active comparison tab alone has no effect.                                                                                                                                                      |
| Compatibility | Require the installed source shower, population and Thermal support. Check the arrival generator, shower calibration, shared science, Thermal solver and material key. Check breakup, composition, emission and appearance revisions only when used. Refuse incompatible revisions without substituting a new model. |

The source ID can reveal the original seed, time and generator cell. Any eventual export must explain that event locations may remain recoverable even after changing the observer’s site. Unapplied drafts, material comparison controls, exposure, tracking, display gain, diagnostic lighting, surfaces, probes, graph state, previous trials, Train and Recovery remain private.

## Capture and reconstruction

The [Flight adapter](../src/observer/authoredMeteor.ts) reads the whole successful experiment even while a fragment is selected. The editor supplies its draft status. Unfinished edits, a pending or failed request, a different selected model, stale physical settings or a changed source block capture. A previous successful trial can still be useful for Revert. It cannot authorize a new event. This operation does not schedule a calculation, change playback or write to storage.

```ts
const id = newMeteorId()
const result = captureMeteor(inspection, sky, { id, hasDrafts })
if (result.ok) {
  const { definition } = result.value
  const restored = resolveMeteor(JSON.parse(JSON.stringify(definition)), sky.epochUtcMs)
  if (restored.ok) {
    const job = meteorCalculation(restored.value, serial)
    // Send this job through the Flight worker and check the reply with decodeFlight.
  }
}
```

Use `createMeteor` only for fresh inputs. `resolveMeteor` and `duplicateMeteor` validate recorded revisions. The resolver produces three entry views.

- `original` is the generated crossing at its original UTC.
- `incident` is the original particle at the scheduled time, carrying authored identity and derived draw keys. It supplies the pre-trial worker input.
- `entry` has the adjusted mass and air-relative velocity. The solver and resolver use the [same calculation](../src/simulation/solutions/experiment.ts). The other stream quantities describe the original source.

The [worker contract](../src/observer/flightCalculation.ts) checks the serial, shower, material, full entry, trial and breakup before returning the solution. Resolution verifies inputs without running the solver. A future Apply operation must also handle preparation or calculation failure before changing the sky.

`resolveMeteorSet` provides chronological events, lookup by authored ID, replacement lookup by generated ID and a whole-Earth entry query. Its half-open interval includes the start and excludes the end. Only generated entries receive the shower mass cut. A changed observer site can hide an event without removing it. For later integration, apply the same claims before local filtering, exposure queries and report reduction. The [sighting minute](sightings.md#reading-the-timeline) belongs to the emission peak. Never use a list filtered by entry time as a substitute for peak or exposure coverage.

## Verification and next steps

Run `npm test -- src/scenarios/meteors src/observer/authoredMeteor.test.ts src/observer/skyIntegrity.test.ts` for the focused checks. [Identity tests](../src/scenarios/meteors/identity.test.ts) include both reference crossings and the two measured Perseid trials from [9B.6](milestone-9.md#9b6-verification). [Validation tests](../src/scenarios/meteors/validation.test.ts) cover incompatible revisions and malformed definitions. The [Flight cases](../src/observer/authoredMeteor.test.ts) exercise selection, superseded replies, physical reconstruction and spectral agreement. `npm run check:replay` requires the identity cases alongside generated replay.

The version 1 scenario and file envelope, version 2 private checkpoint and version 1 IndexedDB layout remain unchanged. The current scenario reader rejects extra event fields. A JSON round trip of a standalone event is an internal check. Authored files, restored authored investigations and their compatibility paths require explicit integration later in 9C. See [9C.1 results](milestone-9.md#9c1-verification) and [remaining work](milestone-9.md#9c-authored-meteors-and-experiment-application).
