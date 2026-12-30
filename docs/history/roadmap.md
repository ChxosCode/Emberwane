# Emberwane product roadmap through Milestone 14

> **Historical record through Milestone 14.** Dates, priorities and proposed work below reflect the earlier direction. For current decisions see the [product vision](../product-vision.md), [roadmap](../roadmap.md) and [feature backlog](../feature-backlog.md).

**Working roadmap · December 28, 2026.** The [Gold MVP release scope](../gold/README.md#release-scope) is unchanged. [Gold D](../gold/gold-d.md) is deferred until production release preparation begins. The [Milestone 9 retrospective](../milestone-9-retrospective.md) covers Scenarios and Aurora, the subsequent Carbon redesign and atmospheric development through P5. Future milestone order remains flexible. The [Milestone 14 retrospective](../milestone-14-retrospective.md) covers historical comets through `27d42a4`.

**[Comets · M14](#14-comets) · Retrospective complete.** [Phase F](../comet-qualification.md) qualified the current scope locally with two accepted limitations. The [extreme polar site](../comet-historical-comparison.md#why-the-extreme-south-differs) missed the local direction target. That limitation is accepted and a shared-coordinate change is deferred. The [cold desktop startup miss](../comet-qualification.md#startup-finding-for-release-preparation) is deferred to Gold D. Native Safari and physical device checks remain pending. The local branch `codex/m14-comets` starts at `2e8bde8` on M9.

**Tester deployment is on hold.** The [original 9I qualification](../scenario-qualification.md#local-qualification-results) applies to `4dbc017`. The [focused P5 results](../carbon-polish.md#focused-verification--december-27-2026) apply to `702644c`. Revisit a current candidate when testing resumes. Integration into main and publication to GitHub Pages require separate approval. [Six research questions](../carbon-polish.md#remaining-evidence) remain open.

[Observation and navigation](../carbon-neutral.md) and [D2 Flight](../carbon-flight.md) established the direction.

1. **[Carbon II.C · Scientific workspaces](../carbon-studies.md) · Implemented locally.** Summary First brings configurable readings and independent editor and graph layouts to Flight, Train and Recovery.
2. **[Carbon II.D · Observation and scenario dialogs](../carbon-dialogs.md) · Implemented locally.** The shared rail and compact editors use the Linked Strip, floating by default with optional attachment. Observation, opening and meteor placement edits survive rail switches.
3. **[Carbon II.E · Shared controls and verification](../carbon-utilities.md) · Implemented locally.** An independent reading, contextual feedback and the utility shelf connect observation and scientific workspaces. Review draft protection, keyboard and touch behavior, guide recovery and the combined packaged build before publishing.

**Atmosphere and clouds.** This work brings the atmospheric part of [Living Environments](#15-living-environments) forward. [Phase A](../cloud-study.md) selected Prototype B, with volumetric low clouds and a high sheet. [Phase B](../clear-sky.md) integrates the clear sky and shared optical profile. [Phase C](../procedural-clouds.md) adds repeatable weather, cloud placement and direct transmission measurements to the dedicated viewer.

**Cloud research.** [C.5.1](../cloud-diagnostics.md) established visual references and GPU diagnostics. [C.5.2](../cloud-morphology.md) added procedural formations and deterministic evolution. [C.5.3](../cloud-lighting.md) compared lighting and foreground air. [Configuration B](../cloud-optimization.md) retains [Linear reconstruction](../cloud-reconstruction.md) and [Combined sampling](../cloud-sampling.md) capped at 64. [C.5.4.4a](../cloud-spatial.md) led to a 512 px deterministic reference with 75% blue noise and Luminous glow. [C.5.4.4b](../cloud-temporal.md) retained independent frames. C.5.4.4c temporal upscaling is deferred. [C.5.4.5](../cloud-profiles.md) compares four integrated rendering profiles in the local viewer. [C.5.5](../cloud-qualification.md) advances Balanced 448 and Linear 384. The short desktop run supports Phase D research. Full-duration qualification, a Firefox follow-up and physical phone testing remain pending.

**Atmospheric integration.** [D.1](../cloud-direct.md) evaluates direct light by source position, range and time, including the shutter, separate fragments and drifting train packets. [D.1.5](../cloud-art.md) selected Evolved at Balanced 448 with softer indirect lighting. High 640 is available for comparison. [D.2 and D.2.5](../cloud-interaction.md) integrate cloud scattering, material response, directional background, detection and Recovery in the dedicated viewer. The refined study resolves small placed clouds during flashes and checks terrain obstruction over both landscapes. [E.1](../cloud-integration.md) brings the selected model, presets and persistence to the application. [E.2](../cloud-integration.md#creative-controls) adds live weather editing, manual cloud and clearing placement, one-step undo and local quality profiles. [E.3](../cloud-integration.md#tester-readiness) clarifies readings and preset selection, protects pending autosaves during weather preparation and checks the cloud workflow under the Pages project path. Publishing requires a separate decision. Physical-device testing and sustained performance qualification remain open.

## Product vision

The following section records the earlier vision behind Scenarios and Aurora. The [current priorities](../product-vision.md#who-comes-first) supersede the equal weighting of observation, discovery and creation.

> The landscape is the stage. The sky is the sandbox.

Emberwane is a science-inspired celestial sandbox. From one place beneath the sky, you can watch a night unfold, discover what made a meteor glow and create a sky of your own.

**The night sky is your playground.** Open directly into a living sky. Today a Geminid crosses near the center of the view over Open Prairie within seconds. Someone who hides the controls and spends the evening watching should have a complete experience.

### Three ways to enjoy one sky

**Observe, Discover and Create had equal standing in the M9 brief.** The earlier approach expected each major feature to support all three in its first release. See the [current priorities](../product-vision.md#who-comes-first) for new decisions.

- **Observe.** Give the sky room. Let the viewer look in any direction and replay a moment worth seeing again.
- **Discover.** Let curiosity lead from a streak to its light curve, material or visibility. Offer a short explanation first and precise readings on request.
- **Create.** Let someone change the meteor they just saw, replay the result in the same sky and keep it if they choose. Preserve a way back to the original.

Keep these transitions seamless. The [Flight inspector](../inspection.md), [Train experiments](../trains.md) and [Recovery studies](../recovery.md) already let people investigate a selected event. With **Apply to sky**, M9 brings chosen edits back into ordinary observation.

### Two equally valid approaches

**Grounded in science, driven by curiosity, designed for fun.** Science-inspired observation and unrestricted creation can coexist in one scene. A real site and date can contain simulated meteors, an invented aurora and a carefully measured comparison. People can move between those activities without choosing a global mode.

**Follow simulated consequences by default.** A change to a physical input should affect the systems that model its consequences. For example, a brighter aurora can make a faint meteor harder to notice even though the meteor emits exactly as much light.

**Offer explicit appearance overrides.** Someone can change how the scene looks while preserving the underlying measurements. Today, Enhanced already applies a 40× display gain to meteor light. It leaves the simulated population and detection estimates unchanged.

**Explain differences where they matter.** Identify sourced data, modeled estimates, custom inputs and artistic choices beside the affected settings and readings. If an enlarged Moon covers a star only on screen, explain why the model still reports a clear view. Offer a summary of modifications on demand. Keep the sky free of persistent realism labels.

### Scope test

Does the idea make the sky more rewarding to watch, understand or change from beneath it? Favor immersion, simple first use, reversible experiments and optional depth. Keep performance, accessibility and [licensing review](../../INSTALL-LICENSING.md#attribution-evidence) part of each expansion.

Precision research, professional weather or space-weather forecasts, comprehensive orbit simulation, destructive impact modeling, landscape traversal and piloting spacecraft fall outside this direction. See [worldbuilding](#18-fictional-skies-and-worldbuilding) for how this applies on other worlds.

## At a glance

The [shared shower architecture](../showers.md) and [Perseids](../perseids/observing.md) are complete through 8B.5. The [feature backlog](feature-backlog.md) keeps the original proposal numbers for reference. The sequence below replaces the earlier phase alternatives.

| Milestone                                           | Direction                                 | What someone could do                                                                             |
| --------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [8C–8E](../milestone-8.md)                          | Additional showers · **Deferred**         | Observe the Leonids, Alpha Capricornids and Eta Aquariids. Catalog work can resume independently. |
| [9](#9-scenarios-and-aurora)                        | Scenarios and Aurora · **Implemented**    | Compose a night with an aurora and several authored meteors, then save and share it.              |
| [10](#10-natural-observation-and-persistent-trains) | Natural Observation and Persistent Trains | Revisit a missed crossing and watch its train drift as new meteors arrive.                        |
| [11](#11-meteor-shower-creator)                     | Meteor Shower Creator                     | Create or duplicate a shower and tune its radiant, activity and populations.                      |
| [12](#12-meteor-artistry-and-storms)                | Meteor Artistry and Storms                | Reuse designs, shape light curves and combine streams during an exceptional storm.                |
| [13](#13-event-discovery-and-lunar-eclipses)        | Event Discovery and Lunar Eclipses        | Find a viewing window, follow Earth’s shadow across the Moon and create a variation.              |
| [14](#14-comets)                                    | Comets · **Implemented locally**          | Choose a date and site, find a known comet and follow its appearance.                             |
| [15](#15-living-environments)                       | Living Environments                       | Watch clouds change the light reaching the observer and landscape.                                |
| [16](#16-solar-eclipses-and-transits)               | Solar Eclipses and Transits               | Experience totality or follow a small silhouette across the Sun.                                  |
| [17](#17-cinematography-and-capture)                | Cinematography and Capture                | Compose a photograph, composite or film from a saved sky.                                         |
| [18](#18-fictional-skies-and-worldbuilding)         | Fictional Skies and Worldbuilding         | Watch an invented sky from a fixed point on another world.                                        |

## 9. Scenarios and Aurora

**Implemented on the feature branch.** [Retrospective](../milestone-9-retrospective.md) · [Delivery tracker](../milestone-9.md#progress). [9I verification](../milestone-9.md#9i-verification) covers deterministic replay, file transfer, desktop performance and recovery. [Compose and share a night](../scenario-composition.md) with a chosen opening or try **Explore → Winter’s Last Light**. [9A](../scenario-architecture.md) established reproducible scenario definitions for both showers. [9B.1–9B.2](../scenario-storage.md#saving-and-opening-a-sky) added the local library. [9B.3](../milestone-9.md#9b3-personal-workspace-capture-and-restoration) is complete. [Restart verification](../milestone-9.md#9b3f-verification) covers the private working sky, edited meteors and studies. [9B.4](../scenario-storage.md#portable-scenario-files-in-9b4) lets someone share a saved sky while keeping their workspace private. [9B.5](../scenario-storage.md#workflow-integration-and-recovery-in-9b5) protects edits during replacement and lets users review an unavailable autosave before removing it. [9B.6](../milestone-9.md#9b6-verification) verified independent copies and private studies through restarts, file transfers and an application update. [9C.1](../authored-meteors.md) establishes event identity and reconstruction in memory. [9C.2](../authored-meteors.md#apply-to-sky-in-9c2) connects Flight to the working sky with local saving, replay and restoration. [9C.3](../authored-meteors.md#scheduling-and-placement-in-9c3) adds scheduling, duplication and relocation. [9C.4](../authored-meteors.md#combined-observation-in-9c4) integrates authored meteors into timelines, searches and scientific reports. [9C.5](../authored-meteors.md#manage-and-share-in-9c5) lets creators name, review and exchange saved meteors. [9C.6](../milestone-9.md#9c6-verification) verifies authored replay across three browser engines and preserves private work through an upgrade. [9D](../milestone-9.md#9d-verification) combines atmospheric and terrain lighting for overlapping authored meteors. [9E](../aurora-study.md) selected Prototype B. [9F](../aurora.md) brought deterministic, geographically placed curtains to the native sky. [9G](../aurora-controls.md) adds live controls, the local visibility model, terrain glow and portable settings. See the [9A–9I tracker](../milestone-9.md#progress) and [state inventory](../scenario-state.md).

A scenario is a complete, replayable sky. It supports one generated shower (Geminids or Perseids), one optional auroral system and up to 32 authored meteors. New skies can also include [configured weather](../cloud-integration.md#weather-and-ownership). Simultaneous independent showers, multiple auroral systems and a general shower editor fall outside M9.

### A night someone could make

Imagine a creator choosing Mountain Valley, starting an auroral preset and watching a Geminid cross a bright curtain. They inspect why the meteor is difficult to see, increase its mass until it becomes a fireball and replay it. They choose **Apply to sky**, add a second fireball and set the opening a few seconds before the pair arrive.

A friend imports the file and watches the two flashes light the valley. They rewind, turn away from the source and see the landscape respond again. Lowering auroral activity makes the meteors easier to distinguish. Their times, trajectories and emitted light remain unchanged. The friend can save a personal variation and revisit the original.

### What a scenario keeps

Save the observation and its opening together. Keep a separate personal workspace so someone can reopen a sky for a friend without losing their own place in an unfinished experiment.

| Part               | Behavior                                                                                                                                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Observation        | Preserve the configured start, observing site, landscape, conditions, shower, aurora, weather, model choices, seeds, authored events and applied overrides. Keep the camera separate from the simulated observer’s gaze.           |
| Opening            | Default to paused at the saved UTC and camera view. Allow a fixed UTC or an offset from the configured start, direction, zoom, speed and autoplay. Preserve the chosen rule across saves.                                          |
| Personal workspace | Keep unfinished experiments, selected objects, editor settings and working positions locally. Resuming work can return to a different moment from the one a viewer sees when opening the finished scenario.                        |
| Local library      | Organize, save and reopen complete skies in the browser. Individual reusable shower and meteor designs can come later.                                                                                                             |
| Portable file      | Export the finished scenario for backup or exchange without an account. Keep private working state out of the file. Open imports at the chosen view, allow immediate exploration and editing, and save changes as a separate copy. |

**Preview before sharing.** The [9H review](../scenario-composition.md#share-a-copy) shows the site, public meteor names, original crossings, relocated entries and any creative aurora anchor. Creators can change the observer and framing for the file alone. An alternate site can still leave location clues in authored events and creative aurora settings.

### Apply to sky

An experiment stays separate from ordinary playback until the creator applies it. Preserve the original event for restoration. The applied meteor keeps its own time, place, trajectory and custom properties when the surrounding shower is regenerated. If the original shower returns, show the edited meteor once in place of its source. A deliberate duplicate is a separate event.

Moving the observer changes the view of an event. A fireball over Chicago stays there when the observer moves to Iceland, even if it falls below the new horizon. Use **Explore → Authored meteors → Edit** to relocate it or **More → Duplicate** to place an independent copy.

Each authored event can use either time rule.

| Rule     | Example                              | If the creator moves the scenario start from December to August |
| -------- | ------------------------------------ | --------------------------------------------------------------- |
| Absolute | December 14 at 22:15 UTC             | The event stays in December.                                    |
| Relative | 15 minutes after the scenario starts | The event moves to 15 minutes into the August scenario.         |

Changing the opening, resuming a private edit or rewinding leaves the schedule intact.

**Ordinary playback in 9D** preserves authored trajectories, composition, appearance, fragmentation and flares. The [Environmental flashes](../authored-meteors.md#environmental-flashes-in-9d) setting combines their light across the sky and terrain even outside the camera view. The existing [Train study](../trains.md) remains available in inspection. Persistent trains during ordinary playback belong to the M10 proposal. Lighting every generated meteor remains a [separate opportunity](feature-backlog.md#315-meteor-and-fireball-illumination).

### Aurora

Open **Explore → Aurora** for [9G editing, observation and saving](../aurora-controls.md). The ordinary opening remains unchanged. The historical [9F viewer](../aurora.md) remains available for matched comparisons. The following goals span M9.

- **Observe.** Offer presets that produce an evolving display. Use the observer’s site, approximate geomagnetic conditions and adjustable activity to estimate plausible placement. Present a science-inspired scenario without claiming a live forecast.
- **Discover.** Explain why a display is visible from the site. Compare the same meteor against a faint and a bright band. Local sky brightness should affect stellar contrast and automatic meteor sighting estimates. The direct light from the meteor stays the same. Strong displays should cast a subtle ambient glow on the terrain.
- **Create.** Allow fictional placement anywhere. Expose location, coverage, altitude, brightness, colors and movement. Let creators refine curtain height, thickness, folds, rays, bands and procedural variation. Distinguish changes to simulated light from purely visual treatments.

### Architecture direction

**Design for incremental expansion.** Use the [current architecture](../architecture.md#ownership) and extend shared behavior as each new phenomenon needs it. M9 established the following boundaries.

- Let the scenario supply the clock, observer location, opening view, event schedule and versioned settings. Let each phenomenon calculate its own behavior, supply readings and expose controls. Reuse the same local library and file exchange for future skies.
- Keep animation independent of rendering frames and camera direction. Give the aurora its own seed and sample it at simulation time. Direct seeking and replay should recover the same curtain and meteor positions on compatible versions.
- Share a broad estimate of auroral brightness by direction between the sky and sighting calculations. Render fine folds and rays as visual detail and explain the approximation where it affects readings. Check this against the existing [lighting and timing limits](feature-backlog.md#shared-interactions).

**[Replay exercise](../scenario-qualification.md#interaction-and-science).** The cross-engine checks ran on one Mac. For the outstanding physical handoff, save two overlapping fireballs, one absolute and one relative. Reopen the file on a second device, rewind and seek directly to the overlap. Verify the same two events, both flashes and the same auroral pattern. Change the shower seed and restore it. Check for duplicates in both playback and reports. Finally, change only the display tint and verify that the scientific readings stay fixed.

## 10. Natural Observation and Persistent Trains

**Proposed.** Extend the time someone wants to spend in a saved sky. Watch several persistent trains drift, trace each one back to its meteor and try a different wind profile. Rewinding into a train should recover it even when the original flight has already ended.

**Already available.** Hide the interface, turn the camera, rewind, replay a featured meteor or inspect a recent crossing in view. [Explore](../../src/observer/examples.ts) supplies curated visits. [Find in sky](../sky-navigation.md) finds objects in the current sky. A longer event history and a calendar would extend different parts of this experience.

**Would someone hide the controls and watch for twenty minutes?** Make the minutes between meteors rewarding too.

- Offer a minimal viewing interface with an optional way to discover recent events, rewind to one and return to the original view.
- Explore a separately seeded background of sporadic meteors. Preserve the selected shower's event identities when the background is toggled.
- Refine the existing [stellar scintillation](../stellar-rendering.md). Explore subtle atmospheric changes and gradual visual adaptation to darkness alongside the [environment proposals](feature-backlog.md#atmosphere-and-landscape).
- Smooth transitions between dates and times. Explore how to keep brief meteors visible in a time-lapse while preserving their original timing for inspection. Start with Empirical playback because [Classical and Thermal](../numerical-sky.md) currently suspend flight rendering above 1×.

Preserve modeled rates, faint events and quiet intervals. Let creators vary frequency explicitly through [shower activity](#11-meteor-shower-creator). Distinguish rate changes from Natural and Detailed star settings and from meteor display gain.

### Proposed guided experiences

| Experience        | What to watch                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Winter Silence    | Quiet intervals between December Geminids.                                                                                                              |
| Summer Embers     | Fast Perseids against a rich summer star field.                                                                                                         |
| The Darkest Night | The structure of the Milky Way on a clear, moonless night.                                                                                              |
| Moonrise          | The changing visibility of stars and terrain as the Moon rises.                                                                                         |
| Until Dawn        | An accelerated journey through the night into morning twilight.                                                                                         |
| A Thousand Years  | Changes in the celestial sky across centuries. This would require evaluating the astronomy model beyond the [current 1900–2100 range](../astronomy.md). |

A useful first trial would extend the two existing guided showers into longer sessions. Check whether a viewer can enjoy an uninterrupted sky, recover a missed crossing and resume watching without losing their place.

## 11. Meteor Shower Creator

**Proposed.** The [definition format](../showers.md) already accepts multiple populations. Today a person can select a public shower and experiment on an individual entry. The creator proposal would let people author an entire shower and watch it across the sky. Preserve the original when someone edits a copy. [Concurrent showers and storms](feature-backlog.md#meteors-and-showers) pose separate questions about rates and overlap.

| Phase                       | Proposed scope                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 11A · Create                | Start from scratch or duplicate a preset. Name the shower, describe its parent body, choose a radiant and activity period, then save and reopen it locally.                          |
| 11B · Activity and behavior | Place the radiant directly on the celestial sphere. Edit dispersion, rates, activity curves, velocity distributions, clustering, outbursts and seed. Reserve extreme storms for M12. |
| 11C · Populations           | Blend independently configurable populations with weighted occurrences and distinct physical, chemical and visual properties.                                                        |
| 11D · Creative controls     | Make scientific constraints, physical experiments and direct visual overrides easy to distinguish.                                                                                   |
| 11E · Library and sharing   | Extend M9’s library and exchange tools to individual shower designs. Reuse a favorite shower in more than one sky.                                                                   |

For example, a fictional shower might contain 70% fine dust, 20% sodium-rich fragments, 8% dense metallic fragments, 1.8% fireballs and 0.2% exceptional multistage breakups. Those weights describe incoming particles. An observer's visible mix would also depend on brightness, viewing conditions and terrain.

| Control level | What the creator controls                                                         |
| ------------- | --------------------------------------------------------------------------------- |
| Scientific    | Use calibrated distributions and supported models within their documented ranges. |
| Custom        | Change physical inputs and let the simulation calculate the consequences.         |
| Unrestricted  | Define fictional behavior and override the visual result directly.                |

The first complete workflow would be to duplicate the Perseids, add a population, save the shower and reopen it at the same site and UTC. A shared configuration should reproduce the same crossings with the same simulation version. A shower design would carry the rules for generating meteors. A [complete scenario](#what-a-scenario-keeps) also carries the site, sky, authored events and opening.

## 12. Meteor Artistry and Storms

**Proposed.** Extend the existing [single-flight experiments](../inspection.md) into a continuously looping design preview. Hold the trajectory and seed steady while editing appearance. Save a design for reuse in a population from [Milestone 11](#11-meteor-shower-creator).

Compare an ordinary shower with an [extreme storm](feature-backlog.md#314-extreme-meteor-storms). Let someone inspect a bright outlier, change how often that population occurs and replay the result. Explore simultaneous showers with independent seeds and radiants. A second generated stream would require combined navigation, reporting and performance checks beyond M9’s individually placed events.

- Extend the [appearance](../appearance.md), [composition](../composition.md) and [fragmentation](../fragmentation.md) tools with controls for the head, elemental emission, ionization, wake, fragment separation, terminal flashes and illumination.
- Draw curves for luminosity, color, fragmentation intensity, trail opacity, train expansion and flare behavior. Show which curves override a calculated result.
- Explore Earth grazers, cascading fragmentation, wind-distorted trains, bolides, reentry-like sequences and fictional multicolored meteors.

## 13. Event Discovery and Lunar Eclipses

**Proposed.** Extend [Find in sky](../sky-navigation.md) and Explore with dated [event discovery](feature-backlog.md#319-historical-and-future-event-discovery). A guided Moon–planet approach could test local viewing windows before a full calendar. Show the effect of site, horizon and twilight when recommending a time or place.

Watch Earth’s shadow cross the [mapped lunar surface](../moon-and-atmosphere.md#lunar-surface-and-orientation). Explain penumbra, umbra and the changing light on the ground. Allow changes to timing or shadow color while preserving the [documented event](feature-backlog.md#21-lunar-eclipses). A two-site comparison should explain why a viewer might miss part of the eclipse at moonset.

## 14. Comets

**Implemented on the comets branch.** [Retrospective](../milestone-14-retrospective.md) · [Local qualification and limits](../comet-qualification.md#local-verdict) · [Observation guide](../comet-observation.md).

Choose the date, UTC and site or visit a temporary example. Find a [known comet](feature-backlog.md#23-comets) by name or designation, ask for a suggested time at your site or select a visible head or exposed tail. Details distinguish calculated positions, estimated coma brightness and illustrated structure.

The main sky uses the Integrated response from [Phase D](../comet-visibility.md) with Refined Hybrid II dust and the [reviewed brightness model](../comet-photometry.md#mcnaught-after-maximum). The three windows cover 424 UTC days across Hale-Bopp in 1997, McNaught in 2006–07 and NEOWISE in 2020. The separate research viewer retains comparison controls. The [retrospective](../milestone-14-retrospective.md#what-remains-open) records the current single-comet assumption and the limits of replay across catalog revisions. The [creative extension](feature-backlog.md#313-extreme-comet-apparitions), arbitrary placement and a comet editor remain outside this scope.

| Phase | Scope                                                                                                               | State                 |
| ----- | ------------------------------------------------------------------------------------------------------------------- | --------------------- |
| A     | [Scientific research and artistic direction](../comets.md) · 16 offline plates and ten sightlines                   | Reviewed              |
| B     | [Interactive prototypes](../comet-prototypes.md) · analytical, particles and hybrid                                 | Hybrid selected       |
| C.1   | [Historical catalog and astronomical positioning](../comet-catalog.md) · three apparitions and arbitrary sites      | Complete              |
| C.2.1 | [Activity, photometry and coma evolution](../comet-activity.md) · compact graph and corrected historical checks     | Refined               |
| C.2.2 | [Historical dust dynamics and refined Hybrid rendering](../comet-dust.md) · dust cohesion and visual character      | II adopted            |
| D     | [Environmental visibility, integration and performance](../comet-visibility.md)                                     | Integrated adopted    |
| E     | [Observation and discovery](../comet-observation.md) · main sky, identification, visits and suggested times         | Integrated locally    |
| E.1   | [Observation quality and interaction refinement](../comet-observation.md#phase-e1-review) · E-R01 through E-R07     | Integrated locally    |
| F     | [Historical comparison](../comet-historical-comparison.md) and [integrated verification](../comet-qualification.md) | Qualified with limits |

## 15. Living Environments

**Shared weather implemented on the feature branch.** [Phase E](../cloud-integration.md) brings the selected Evolved layer, creative controls, visibility and lighting into observations and saved skies. The remaining items are proposals. Refine [Open Prairie and Mountain Valley](../landscapes.md). Keep a clear, still sky available for observation and repeatable comparisons. The [environment backlog](feature-backlog.md#atmosphere-and-landscape) distinguishes extensions to existing optics and lighting from new phenomena. Ambient audio remains deferred.

- **Atmosphere.** Explore localized haze and directional light pollution with the existing weather controls. Compare how the same aurora, stars and meteor appear through gaps. Explain which changes affect direct light and which brighten the background.
- **Landscape.** Build on [prairie grass motion](../prairie-motion.md) with subtle tree movement, drifting mist, depth between mountain ridges and gradual lighting changes.
- **Optional sky phenomena.** Evaluate ice-crystal optics, airglow, noctilucent clouds and crepuscular or anticrepuscular rays individually. Consider [zodiacal light](feature-backlog.md#diffuse-light-and-high-clouds) alongside the other faint backgrounds.

## 16. Solar Eclipses and Transits

**Proposed.** Compare [total, annular and partial views](feature-backlog.md#22-solar-eclipses) from different sites. Explain the apparent sizes and overlap of the disks. Let creators change the geometry and see how sunlight, the horizon, visible stars and terrain respond. This builds on event discovery and shared environmental lighting.

Use the same geometry to explore [Mercury and Venus transits](feature-backlog.md#39-planetary-transits). Distinguish true apparent scale from illustrative magnification. A guided transit could show why a point normally hidden near the Sun needs a foreground silhouette during a crossing.

## 17. Cinematography and Capture

**Proposed.** Use deterministic replay to compose a shot, refine it and capture it again. Compare a single exposure with a stack and explain how the shutter changes the recorded trail. Let a saved scenario describe the sky independently of its camera path or shutter. A first showcase could combine an entire night of Geminids into a single image with trails radiating from Gemini.

- **Photography.** Extend [single-flight exposures](../exposure.md) to long exposures, simulated ISO and aperture, star trails, meteor composites, stacking and high-resolution stills.
- **Camera direction.** Save viewpoints, keyframe rotation and zoom, track celestial objects or meteors and compose time-lapses.
- **Export.** Render without interface elements at a chosen resolution, frame rate and orientation. Explore frame-by-frame image sequences and video export.

## 18. Fictional Skies and Worldbuilding

**Proposed.** Let creators design the world beneath a shower as well as the shower itself. Compare two rotations of the same sky and explore how a different day length changes the paths of familiar stars. This longer-term direction builds on reusable shower definitions, meteor designs and environmental controls.

- Configure multiple moons, planetary rings, nearby planets, binary stars, custom star fields, galactic backgrounds, atmospheric colors and rotation periods.
- Stage planetary debris fields, fictional alignments and ring-plane crossings. Combine the same [event definitions](feature-backlog.md#events-and-creative-controls) used for eclipses, comet fragmentation, meteor storms and other phenomena.

**Viewpoint.** The earlier proposal included high-altitude, lunar, planetary and orbital perspectives. A stationary observer on another surface fits the new vision. Set aside the orbital view of a meteor stream unless a future discussion explicitly broadens the viewpoint. Free travel remains outside scope.

## Other opportunities

The later order can change with feedback. Comets and capture can advance independently of each other and of weather. Keep the following ideas available without assigning each one a release.

| Area                | Opportunity                                                                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile observation  | Add optional gyroscopic pointing alongside existing touch controls.                                                                                                                                        |
| Observation planner | Explore a site comparison as an extension of [M13](#13-event-discovery-and-lunar-eclipses).                                                                                                                |
| Celestial events    | Keep [satellites](feature-backlog.md#28-artificial-satellites), [supernovae](feature-backlog.md#312-supernovae) and detailed [occultations](feature-backlog.md#310-celestial-occultations) in the backlog. |
| Real-time sky       | Start an observation at the current time and the observer's chosen location.                                                                                                                               |
| Observatory journal | Bookmark events and revisit the original sky and inspection settings.                                                                                                                                      |
| Performance         | Use the [WebGPU evaluation](../webgpu.md) to compare demanding scenes on consumer hardware.                                                                                                                |
| Public release      | See the [Gold MVP plan](../gold/README.md) for onboarding, compatibility and the production hosting decision.                                                                                              |
| Workspace design    | Check that keyboard, touch and nonvisual access remain usable as each new tool joins the shared sky.                                                                                                       |
