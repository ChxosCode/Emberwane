# Emberwane product roadmap

**Discussion draft · December 19, 2026.** The [Gold MVP release plan](gold/README.md#release-scope) takes precedence. Complete the current feature set for the first production release and review feedback before choosing an expansion. The [meteor catalog](milestone-8.md) remains deferred after 8B.5. Milestones 9–14 and the [four suggested phases](#one-possible-expansion-sequence) are proposals without dates or commitments.

## Product vision

> The landscape is the stage. The sky is the sandbox.

We envision Emberwane as an immersive, science-inspired celestial sandbox. From one place beneath the sky, you can watch a night unfold, investigate what caught your eye and imagine how the same scene might look under different rules.

**The night sky is your playground.** An evening can be as simple as watching the stars until a meteor crosses the Milky Way. Someone curious about the streak can replay it, look at its light curve and try a different material. A creator could take that experiment further and give an invented shower its own colors and rhythm.

**Grounded in science, driven by curiosity, designed for fun.** Use real relationships to make discoveries possible. A bright Moon can hide a faint meteor. A valley can hide an entire flight. Give people a way to change one condition, see the difference and find their way back.

### Three ways to enjoy one sky

**Easy to enjoy, rewarding to explore, and deep enough to experiment with.** Watching a whole shower without opening an editor should feel complete.

- **Observe.** Give the sky room. Keep the camera free to turn, the controls easy to hide and the minutes between events worth watching.
- **Investigate.** Reveal detail on request. Trace a reading back to catalog data, an estimate, a seeded simulation or a visual choice. Preserve the observation while visiting an example.
- **Create.** Make experiments reversible. Let someone copy a preset, change a single property or invent impossible conditions. A saved sky should reopen the way its creator intended.

The [flight inspector](inspection.md), [train experiments](trains.md) and [observer recovery studies](recovery.md) already give investigation considerable depth. The proposal to emphasize observation and then creation after release remains open.

### Two equally valid approaches

**Science-inspired observation** starts with a real site, a date, supported positions and documented assumptions. A real date can contain a simulated meteor. A documented eclipse could have approximate color. Explain each claim at the point where it matters.

**Unrestricted creation** lets someone place an aurora over a chosen landscape, prolong totality or combine events that could never coincide. Keep the original available, identify what changed, and allow a return to realistic defaults. Protect stability and responsiveness even when physical limits are relaxed.

These approaches can coexist in one observation. The [three proposed creator control levels](#10-meteor-shower-creator) describe how a parameter is determined. They need no separate application modes. A custom physical trial can serve either curiosity or artistic intent.

### Scope test

Does the idea make the sky more rewarding to watch, understand or change from a stationary viewpoint? Favor a coherent, responsive scene, simple first use and optional depth. Give phenomena shared consequences where they matter. A cloud that dims the Moon should also affect the faint stars seen through it.

Keep the experience grounded in a view from beneath the sky. Precision research, professional weather or space-weather forecasts, comprehensive orbit simulation, destructive impact modeling, landscape traversal and piloting spacecraft fall outside this direction. The [earlier orbital viewpoint idea](#14-fictional-skies-and-worldbuilding) remains a question for discussion.

## At a glance

| Milestone                                   | Direction                         | What someone could do                                                              |
| ------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------- |
| [8C–8E](milestone-8.md)                     | Additional showers · **Deferred** | Observe the Leonids, Alpha Capricornids and Eta Aquariids.                         |
| [9](#9-natural-observation)                 | Natural observation               | Watch a whole evening unfold, then revisit a meteor that passed behind the camera. |
| [10](#10-meteor-shower-creator)             | Meteor shower creator             | Duplicate a shower or build one from scratch, save it and share it.                |
| [11](#11-meteor-artistry)                   | Meteor artistry                   | Shape a meteor in a looping preview and use that design in a population.           |
| [12](#12-living-environments)               | Living environments               | Watch moonlight move across a landscape as clouds pass overhead.                   |
| [13](#13-cinematography-and-capture)        | Cinematography and capture        | Turn a simulated night into a photograph, composite or film.                       |
| [14](#14-fictional-skies-and-worldbuilding) | Fictional skies and worldbuilding | Watch an invented sky or overlapping events from a fixed location.                 |

The [shared shower architecture](showers.md) and [Perseids](perseids/observing.md) are complete through 8B.5. Catalog expansion can resume independently. The Geminids over Open Prairie remain the opening experience.

The [feature backlog](feature-backlog.md) records what works today, where each idea belongs and which questions need an answer. The proposal numbers identify ideas for discussion. [Shared interactions](feature-backlog.md#shared-interactions) apply across milestones.

## 9. Natural observation

**Already available.** Hide the interface, turn the camera, rewind, replay a featured meteor or inspect a recent crossing in view. [Explore](../src/observer/examples.ts) supplies curated visits. [Find in sky](sky-navigation.md) finds objects in the current sky. A longer event history and a calendar would extend different parts of this experience.

**Would someone hide the controls and watch for twenty minutes?** Use that question to evaluate the next round of work. The existing guided examples make the first meteor easy to find. The opportunity is to make the minutes between meteors rewarding too.

- Offer a minimal viewing interface with an optional way to discover recent events, rewind to one and return to the original view.
- Explore a separately seeded background of sporadic meteors. Preserve the selected shower's event identities when the background is toggled.
- Refine the existing [stellar scintillation](stellar-rendering.md). Explore subtle atmospheric changes and gradual visual adaptation to darkness alongside the [environment proposals](feature-backlog.md#atmosphere-and-landscape).
- Smooth transitions between dates and times. Explore how to keep brief meteors visible in a time-lapse while preserving their original timing for inspection. Start with Empirical playback because [Classical and Thermal](numerical-sky.md) currently suspend flight rendering above 1×.

**Natural observation** would preserve modeled rates, faint events and quiet intervals. Let creators vary frequency explicitly through [shower activity](#10-meteor-shower-creator). Keep such edits reproducible and distinguish them from the Natural and Detailed star settings. Today's **Enhanced** control only changes display brightness by 40×. Keep that distinction visible in the controls and scientific readings.

### Proposed guided experiences

| Experience        | What to watch                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Winter Silence    | Quiet intervals between December Geminids.                                                                                                           |
| Summer Embers     | Fast Perseids against a rich summer star field.                                                                                                      |
| The Darkest Night | The structure of the Milky Way on a clear, moonless night.                                                                                           |
| Moonrise          | The changing visibility of stars and terrain as the Moon rises.                                                                                      |
| Until Dawn        | An accelerated journey through the night into morning twilight.                                                                                      |
| A Thousand Years  | Changes in the celestial sky across centuries. This would require evaluating the astronomy model beyond the [current 1900–2100 range](astronomy.md). |

A useful first trial would extend the two existing guided showers into longer sessions. Check whether a viewer can enjoy an uninterrupted sky, recover a missed crossing and resume watching without losing their place.

## 10. Meteor shower creator

The [definition format](showers.md) already accepts multiple populations. Today a person can select a public shower and experiment on an individual entry. The creator proposal would let people author an entire shower and watch it across the sky. Preserve the original when someone edits a copy. [Concurrent showers and storms](feature-backlog.md#meteors-and-showers) pose separate questions about rates and overlap.

| Phase                       | Proposed scope                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 10A · Create                | Start from scratch or duplicate a preset. Name the shower, describe its parent body, choose a radiant and activity period, then save and reopen it locally.  |
| 10B · Activity and behavior | Place the radiant directly on the celestial sphere. Edit dispersion, rates, activity curves, velocity distributions, clustering, outbursts, storms and seed. |
| 10C · Populations           | Blend independently configurable populations with weighted occurrences and distinct physical, chemical and visual properties.                                |
| 10D · Creative modes        | Make scientific constraints, physical experiments and direct visual overrides easy to distinguish.                                                           |
| 10E · Library and sharing   | Organize favorites, persist creations in the browser and exchange versioned files that preserve the configuration and seed.                                  |

For example, a fictional shower might contain 70% fine dust, 20% sodium-rich fragments, 8% dense metallic fragments, 1.8% fireballs and 0.2% exceptional multistage breakups. Those weights describe incoming particles. An observer's visible mix would also depend on brightness, viewing conditions and terrain.

| Mode         | What the creator controls                                                         |
| ------------ | --------------------------------------------------------------------------------- |
| Scientific   | Use calibrated distributions and supported models within their documented ranges. |
| Custom       | Change physical inputs and let the simulation calculate the consequences.         |
| Unrestricted | Define fictional behavior and override the visual result directly.                |

The first complete workflow would be to duplicate the Perseids, add a population, save the shower and reopen it at the same site and UTC. A shared configuration should reproduce the same crossings with the same simulation version. The [scenario proposal](feature-backlog.md#events-and-creative-controls) would reuse this exchange format when a sky contains more than one kind of event.

## 11. Meteor artistry

Extend the existing [single-flight experiments](inspection.md) into a continuously looping design preview. Hold its trajectory and seed steady while the creator edits its appearance. Save the design for use in a population from Milestone 10.

- Extend the [appearance](appearance.md), [composition](composition.md) and [fragmentation](fragmentation.md) tools with controls for the head, elemental emission, ionization, wake, fragment separation, terminal flashes and illumination.
- Draw curves for luminosity, color, fragmentation intensity, trail opacity, train expansion and flare behavior. Show which curves override a calculated result.
- Explore Earth grazers, cascading fragmentation, wind-distorted trains, bolides, reentry-like sequences and fictional multicolored meteors.

## 12. Living environments

Refine [Open Prairie and Mountain Valley](landscapes.md). Keep a clear, still sky available for observation and repeatable comparisons. The [environment backlog](feature-backlog.md#atmosphere-and-landscape) distinguishes extensions to existing optics and lighting from new phenomena. Ambient audio remains deferred.

- **Atmosphere.** Explore a shared weather layer, localized haze and directional light pollution. Compare the same sky under different cloud cover and illumination.
- **Landscape.** Build on [prairie grass motion](prairie-motion.md) with subtle tree movement, drifting mist, depth between mountain ridges and gradual lighting changes.
- **Optional sky phenomena.** Evaluate aurora, ice-crystal optics, airglow, noctilucent clouds and crepuscular or anticrepuscular rays individually. Consider [zodiacal light](feature-backlog.md#diffuse-light-and-high-clouds) alongside the other faint backgrounds.

## 13. Cinematography and capture

Use deterministic replay to compose a shot, refine it and capture it again. Let a saved scenario describe the sky independently of its camera path or shutter. A first showcase could combine an entire night of Geminids into a single image with trails radiating from Gemini.

- **Photography.** Extend [single-flight exposures](exposure.md) to long exposures, simulated ISO and aperture, star trails, meteor composites, stacking and high-resolution stills.
- **Camera direction.** Save viewpoints, keyframe rotation and zoom, track celestial objects or meteors and compose time-lapses.
- **Export.** Render without interface elements at a chosen resolution, frame rate and orientation. Explore frame-by-frame image sequences and video export.

## 14. Fictional skies and worldbuilding

Let creators design the world beneath a shower as well as the shower itself. This longer-term direction builds on reusable shower definitions, meteor designs and environmental controls.

- Configure multiple moons, planetary rings, nearby planets, binary stars, custom star fields, galactic backgrounds, atmospheric colors and rotation periods.
- Stage planetary debris fields, fictional alignments and ring-plane crossings. Combine the same [event definitions](feature-backlog.md#events-and-creative-controls) used for eclipses, comet fragmentation, meteor storms and other phenomena.

**Open scope question.** The earlier proposal included high-altitude, lunar, planetary and orbital perspectives. A stationary observer on another surface fits the new vision. Set aside the orbital view of a meteor stream unless a future discussion explicitly broadens the viewpoint. Free travel remains outside scope.

## Other opportunities

These ideas can be considered independently of milestone order.

| Area                | Opportunity                                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile observation  | Add optional gyroscopic pointing alongside existing touch controls.                                                                                                              |
| Observation planner | Use [event discovery](feature-backlog.md#319-historical-and-future-event-discovery) to compare sites, dates and local visibility windows.                                        |
| Celestial events    | Evaluate [eclipses, transits, occultations, conjunctions, comets, satellites and supernovae](feature-backlog.md#celestial-events) individually. No milestone number is assigned. |
| Real-time sky       | Start an observation at the current time and the observer's chosen location.                                                                                                     |
| Observatory journal | Bookmark events and revisit the original sky and inspection settings.                                                                                                            |
| Performance         | Use the [WebGPU evaluation](webgpu.md) to compare demanding scenes on consumer hardware.                                                                                         |
| Public release      | See the [Gold MVP plan](gold/README.md) for onboarding, compatibility and Firebase Hosting.                                                                                      |
| Workspace design    | Make it easier to move between casual viewing, scientific investigation and creation.                                                                                            |

## One possible expansion sequence

The four suggested phases group related experiments across milestones. A phase can move or shrink as we learn what people enjoy. The milestone numbers stay in place.

| Suggested phase                           | Questions and candidate work                                                                                                                           | A useful first comparison                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · Celestial and atmospheric foundations | Review shared geometry and visibility. Explore lunar eclipses, layered clouds, transparency and advanced artificial light.                             | At the same lunar event, compare a clear view, a view through cloud and a Moon below the horizon.                                          |
| 2 · Major celestial phenomena             | Explore solar eclipses, aurora and comets. Extend shared environmental illumination as each source needs it.                                           | Compare an observer in totality with one seeing a partial eclipse. Check the sky, terrain and visible stars together.                      |
| 3 · Atmospheric and astronomical detail   | Evaluate halos, sun and moon dogs, pillars, circumzenithal arcs, airglow, zodiacal light, noctilucent clouds, transits, occultations and conjunctions. | Try a Moon–planet pairing using existing positions. Explain the difference between apparent closeness, overlap and visibility from a site. |
| 4 · Expanded celestial sandbox            | Consider satellites, supernovae, extreme comets and storms, custom events and broader sandbox controls.                                                | Reopen a multi-event scenario. Change one phenomenon and check that unrelated events retain their identity.                                |

**Throughout.** Develop event presets, discovery and [shared interactions](feature-backlog.md#shared-interactions) alongside the first phenomenon that needs them. Carry meteor and landscape refinements, accessible controls and descriptions, performance measurement, and data and asset review through each proposal. Keep long exposures and animation export with Milestone 13.

## Choosing the next milestone

Three directions could reasonably come first after the hosted release. These are qualitative planning estimates.

| Direction               | Primary audience          | Visual impact | Creative freedom | Complexity    | Reuse of existing work |
| ----------------------- | ------------------------- | ------------- | ---------------- | ------------- | ---------------------- |
| A · Natural observation | Stargazers                | High          | Moderate         | Moderate      | Very high              |
| B · Shower creator      | Creators                  | High          | Very high        | High          | High                   |
| C · Astrophotography    | Photographers and artists | Very high     | High             | Moderate–high | Very high              |

**After release, consider natural observation first, then the shower creator.** Natural observation can improve both existing showers immediately. The creator would then let people watch their own showers under the same conditions. Astrophotography could move forward sooner if producing shareable images becomes the priority.

**A smaller way to explore the new direction.** For discovery, try a guided [Moon–planet approach](feature-backlog.md#311-conjunctions-and-alignments) before considering a full calendar. For shared lighting, try a [lunar eclipse](feature-backlog.md#21-lunar-eclipses) before attempting solar totality. Either could be evaluated as part of natural observation without waiting for a weather system.
