# Emberwane feature backlog through Milestone 14

> **Historical record through Milestone 14.** Dates, priorities and proposed work below reflect the earlier direction. For current decisions see the [product vision](../product-vision.md), [roadmap](../roadmap.md) and [feature backlog](../feature-backlog.md).

[Product vision and scope](../product-vision.md) · [Recorded milestone sequence](roadmap.md#at-a-glance) · [Gold release tracker](../gold/README.md)

**Feature scope · December 19, 2026.** The question for each idea is what someone beneath the sky could see, discover or change. The numbers preserve the original suggestions for discussion. **2.x** identifies the nine suggested major features and **3.x** the 21 suggested minor features or extensions. Neither label estimates effort or assigns priority. A small silhouette crossing the Sun, for instance, could require more precise geometry than a large auroral display.

[Shared interactions](#shared-interactions) · [Events and controls](#events-and-creative-controls) · [Meteors](#meteors-and-showers) · [Celestial events](#celestial-events) · [Atmosphere and landscape](#atmosphere-and-landscape)

## How to read this backlog

| Status      | Meaning here                                                                            |
| ----------- | --------------------------------------------------------------------------------------- |
| Implemented | Available today. Internal capabilities and public controls are identified separately.   |
| Partial     | Part of the idea works. Each entry identifies the status of its extensions.             |
| Proposed    | An option to discuss. It may be revised, combined with another idea or dropped.         |
| Planned     | Agreed scope awaiting work. A milestone number alone does not give an idea this status. |
| In progress | Work has started and there is an active record in the project tracker.                  |
| Deferred    | Work was explicitly set aside. Resume from its existing record.                         |

[M9 · Scenarios and Aurora](../milestone-9.md#progress) reached [local qualification at 9I](../milestone-9.md#9i-verification). The [retrospective](../milestone-9-retrospective.md) distinguishes those results from the subsequent weather and Carbon work on the feature branch. [9A.5](../milestone-9.md#9a5-verification) verified in-memory capture and replay. [9B](../milestone-9.md#9b-scenario-library-and-persistence) is complete. The [local library](../scenario-storage.md#saving-and-opening-a-sky) supports private autosaves and portable skies. [9C](../milestone-9.md#9c-authored-meteors-and-experiment-application) is complete. [9D](../milestone-9.md#9d-verification) adds multi-event illumination. [9E](../aurora-study.md) selected folded curtains. [9F](../aurora.md) established the simulation. [9G](../aurora-controls.md) added editing, light interaction and persistence. [9H](../scenario-composition.md) adds opening composition and shared-copy previews. [Gold D](../gold/gold-d.md) is deferred until production release preparation begins. M10–18 identify flexible proposals. Unassigned ideas remain available for discussion. A milestone applies only to the portion described, even when a backlog item spans several releases.

Evaluate ideas against the [current product principles](../product-vision.md#how-to-decide-what-belongs). The [earlier three-part test](roadmap.md#three-ways-to-enjoy-one-sky) explains past decisions. Each phenomenon can contribute in its own way. Keep established behavior in the technical guides and future extensions here.

## Shared interactions

### 2.9 Unified atmospheric and celestial interactions

**Partial today.** The [architecture](../architecture.md#ownership) already separates simulation, observation and rendering. M9 combines auroral light and authored meteor flashes in the same sky. Further interactions can grow with each phenomenon.

**Proposed architecture.** Build on the existing clock, site and coordinates. Let each phenomenon sample its own state and contribute to shared visibility, lighting and readings. Aurora motion has its own seed. The [M9 replay check](../scenario-qualification.md#interaction-and-science) exercises an evolving region and overlapping events.

| Question                    | Existing basis                                                                                                                                                                                             | Proposed extension and a check                                                                                                                                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When and where?             | [UTC, site and coordinates](../astronomy.md), [observation time](../../src/observer/observationTime.ts) and full-sky queries. The demo uses elapsed time.                                                  | Sample persistent objects at the requested instant and short events across an interval. The same seek from either direction should recover the same cloud pattern, pass or flash, even behind the viewer.                                                                                       |
| What is in front?           | [Object status](../../src/observer/celestialTargets.ts), [terrain blockage](../terrain-visibility.md), altitude-dependent [transmission](../optics.md) and separate [sighting estimates](../sightings.md). | Share apparent directions, distances, disk sizes and transmission along the sightline. A cloud may dim a source. A ridge can hide it. Neither should delete the source or resample a meteor. Distinguish hidden, too faint, out of frame and disabled.                                          |
| What illuminates the scene? | [Directional background](../optics.md#directional-background), [sky rendering](../sky-rendering.md) and [surface response](../landscape-rendering.md).                                                     | Expose source light, light reaching the observer and light reaching a surface separately. A solar eclipse can dim the ground and reveal stars. An offscreen fireball can still light terrain. Later, clouds could scatter its light. Apply exposure and artistic gain after physical estimates. |
| Which changes propagate?    | [Versioned showers](../showers.md#versioning-rules), [worker and cache ownership](../architecture.md#8a--generalized-meteor-showers) and [experiment settings](../../src/observer/experimentHistory.ts).   | Keep independent random streams for weather and each population. Changing the aurora may invalidate visibility results while preserving arrival identities. A display-only edit should leave reported brightness and detection unchanged.                                                       |

**Timing matters.** The [visibility report](../sightings.md#numerical-method-and-limits) holds Sun and Moon positions at the UTC second of each flight’s intrinsic peak. The [90 × 31 sky brightness grid](../sky-rendering.md#from-observing-conditions-to-the-gpu) is coarser than a stellar point or lunar limb. For an auroral band, a fast cloud edge or an eclipse contact, compare a paused frame, normal playback, a long shutter and a direct seek. Decide where finer samples are necessary and label any remaining disagreement.

## Events and creative controls

A preset gives someone a starting point. A scenario preserves a complete sky. Discovery helps people find a place and time to observe an event. These responsibilities enter the roadmap at different stages.

### 2.7 Celestial events and presets

**Partial.** [Explore](../../src/observer/examples.ts) already combines a site, UTC, camera, landscape, shower, model and seed. A featured meteor resolves to a specific generated crossing. Leaving a visit can restore the parked sky. Even a sky-only example currently carries a shower definition.

**Implemented in 9H and verified in 9I.** [Saved scenarios and chosen openings](../scenario-composition.md) are available from Explore. Keep the configured start, the viewer’s opening and the creator’s working position distinct. Use scenario time to determine which events overlap a viewing window. The existing [sky scheduler](../../src/observer/skyScheduler.ts) prioritizes worker jobs. Their completion order should never affect event timing.

**Later proposals.** Other event families could add participants, recommended sites and times, source and uncertainty. Reuse Explore's visit and return behavior and [Sky Map's staged preview](../architecture.md#8b5--choosing-a-shower). An orbital calculation needs a time and data version. A random seed alone cannot reproduce it.

### 3.19 Historical and future event discovery

**Partial.** [Find in sky](../sky-navigation.md) answers “Where is it now?” The shower picker can jump to an annual [peak date](../showers.md#test-arrivals-before-registration). The proposed [M13 planner](roadmap.md#13-event-discovery-and-lunar-eclipses) would answer “When and where could I see it?”

Start with curated past and upcoming events, type filters and a jump to the viewing window. Show local circumstances, twilight, terrain and estimated visibility before replacing the current view. A calendar might later search for events by site and compare alternative locations. Keep a found event distinct from a saved scenario or a journal bookmark. The [current UTC editor](../astronomy.md#time-and-earth-rotation) accepts 1900–2100. Earlier history and dates outside supported datasets need separate review.

### 3.18 Custom celestial events

**Partial today.** One generated shower and multiple [authored meteors](../authored-meteors.md#scheduling-and-placement-in-9c3) can share a sky. One [auroral system](../aurora-controls.md) can join them. Choose a fixed UTC date and time or an offset from the scenario start for each authored event. Rewinding, changing the opening view or resuming private work preserves that schedule. Moving the observer leaves applied meteors fixed in place. Relocation and duplication are explicit creative actions.

**Proposed beyond M9.** Extend scheduling to fictional eclipses, stellar explosions, unlikely alignments and storms as those systems become available. [Fictional comets](#313-extreme-comet-apparitions) remain outside the current observation work. [Worldbuilding](roadmap.md#18-fictional-skies-and-worldbuilding) could combine them on an invented world. Apply the [same rule for overrides](roadmap.md#two-equally-valid-approaches) throughout. For example, extending a simulated totality should change supported daylight and terrain responses. An artistic tint alone leaves the calculated light unchanged.

### 3.20 Expanded sandbox controls

**Partial.** Layer switches, time controls, seeded playback, individual resets and the [fictional demo](../../src/simulation/index.ts) are available. [9B.1–9B.2](../scenario-storage.md#saving-and-opening-a-sky) added the local library and explicit saving. [9B.3](../milestone-9.md#9b3-personal-workspace-capture-and-restoration) keeps one private checkpoint per named sky and one for unnamed work. The checkpoint can retain the current study and one previous edited meteor. [Restart verification](../milestone-9.md#9b3f-verification) covers all four workspaces and competing edits.

**Implemented in 9B.4.** [Portable files](../scenario-storage.md#portable-scenario-files-in-9b4) carry the saved scenario, opening and public title. Export discloses the exact site and excludes private work. Recipients can experiment immediately and save a separate version. [9B.5](../scenario-storage.md#workflow-integration-and-recovery-in-9b5) adds guarded recovery for individual unavailable autosaves. [9B.6](../milestone-9.md#9b6-verification) verifies exchange and recipient ownership through restarts. Automatic repair, private workspace files and bulk cleanup remain outside M9.

**Implemented in [9C.5](../authored-meteors.md#manage-and-share-in-9c5).** Share complete saved skies with up to 32 authored events. Review the location clues in each source and placement. Recipients can keep personal copies with the same meteor identities.

**Implemented in 9H.** [Compose a sky](../scenario-composition.md) with an opening, a cross-device framing check and optional alternative observer coordinates for a shared copy. Hidden events are flagged. A disabled creative aurora can be omitted from a file.

**Proposed checks.** Reopen the file on another device with an empty library. Recompute derived histories from the saved settings. Verify site, UTC, model choices, independent seeds, event timing, camera direction and overrides on compatible versions. A narrower screen can change framing. Validate imports, explain missing data or incompatible versions and protect the recipient’s existing work. Flag location clues in event positions as well as the chosen site.

**Later proposals.** Reuse this library for individual [shower designs in M11](roadmap.md#11-meteor-shower-creator) and [meteor designs in M12](roadmap.md#12-meteor-artistry-and-storms). Consider manual triggers, per-phenomenon switches and independent animation rates. Record any changes to event timing so rewind still works. Keep realistic defaults easy to restore.

## Meteors and showers

### 2.6 Advanced meteors and showers

**Partial today.** Existing controls range from choosing an entire stream to experimenting on one flight. The public observation runs one shower. [9C.1](../authored-meteors.md) implements independent event IDs, replacement claims, duplication and physical reconstruction in memory. [9C.2](../authored-meteors.md#apply-to-sky-in-9c2) adds Apply to sky, updating, restoration, replay, a chronological list and local saving.

[9C.3](../authored-meteors.md#scheduling-and-placement-in-9c3) adds millisecond scheduling, independent copies, explicit geographic placement and a calculated preview at the current site.

[9C.4](../authored-meteors.md#combined-observation-in-9c4) combines both populations in local crossings, all-sky reports and searches. A source breakdown keeps shower activity separate from authored detections.

[9C.5](../authored-meteors.md#manage-and-share-in-9c5) adds optional names, a collection summary, event details, saved and working counts, and portable authored scenarios.

[9C.6](../authored-meteors.md#determinism-and-verification-in-9c6) verifies ten reference skies, direct light, independent observer draws, repeated configuration changes, cross-engine replay and compatibility with 9C.4.

[9D](../milestone-9.md#9d-multi-event-playback-and-illumination) combines atmospheric and landscape light from overlapping applied meteors. See [meteor and fireball illumination](#315-meteor-and-fireball-illumination).

| Area              | What exists                                                                                                                                                                                                                                                                                          | Deferred or proposed extension                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real showers      | [Geminids and Perseids](../perseids/observing.md) have seeded streams, distinct radiant and activity models, and supported flight models.                                                                                                                                                            | Keep the Leonids, Alpha Capricornids and Eta Aquariids in the [deferred 8C–8E catalog](../milestone-8.md). Refine profiles against evidence for each stream.                                                                                                                           |
| Populations       | The [shower definition](../../src/simulation/showers/types.ts) supports weighted populations and per-population defaults. [Synthetic fixtures](../../src/simulation/showers/fixture.ts) exercise internal capabilities. Each observation selects one shower.                                         | **M11** would expose radiant, velocity, activity and population authoring. For simultaneous showers in **M12**, merge independently identifiable streams across playback, detection, inspection, statistics and replay. Test that enabling a second shower leaves the first unchanged. |
| Light and breakup | [Fragmentation](../fragmentation.md), [spectral emission](../emission.md), [composition](../composition.md), [appearance](../appearance.md) and fireball examples exist. Na, Mg and Fe release edits in a Thermal trial redistribute light and material while preserving total power and trajectory. | **M12** would turn individual edits into reusable designs with editable light curves, terminal flares, bolide sequences and population-wide color choices. Keep simulated consequences distinct from direct visual overrides.                                                          |
| Aftermath         | A [prompt wake](../appearance.md) and a selected Thermal flight’s [persistent train study](../trains.md) serve different timescales. The latter models deposits, synthetic winds and two light components.                                                                                           | **M10** could bring overlapping persistent trains into ordinary playback, including rewind into a train whose source flight has ended. Account for memory, overlap and differing timescales.                                                                                           |
| Observation       | [Flight inspection](../inspection.md) and [all-sky reports](../sightings.md) already distinguish physical arrivals, candidate flights, detection probabilities and simulated results.                                                                                                                | **M10** could extend history and missed-event navigation. Compare streams or longer intervals while preserving those distinctions. Sporadic meteors remain a separate background proposal.                                                                                             |

### 3.14 Extreme meteor storms

**Proposed · M12.** Model concentrated bursts, simultaneous crossings, an adjustable bright-event mix, overlapping trains and flashes. Tie an exceptional historical return to specific evidence or label it an inspired reconstruction. Preserve the ordinary annual preset. A fictional storm can specify an exaggerated flux and mix without claiming calibration.

[ZHR](../flux-source.md) is an idealized visual reference. It cannot directly set the number of particles or meteors seen per hour. The [1 kg fireball trial](../illumination.md) demonstrates one exceptional event and supplies no frequency estimate. Test a dense minute against [numerical playback limits](../numerical-sky.md), including the current suspension of numerical flight rendering above 1×. Report any visual thinning separately from simulation counts.

### 3.15 Meteor and fireball illumination

**Implemented in Flight.** [Illumination](../illumination.md) lights the sky and [terrain](../landscape.md) for one selected Thermal flight or trial. Off by default, the study can use spectral tint, range, atmospheric scattering and the changing emission of fragments. A breakup can change the light curve without an extra flash added by hand. The **40× Enhanced** display gain leaves the physical estimates alone.

**Implemented in 9D.** The [Environmental flashes](../authored-meteors.md#environmental-flashes-in-9d) setting uses the [source calculation](../illumination-source.md) for each applied meteor. Bright events illuminate both landscapes and the sky even outside the camera view. The [reference cases](../milestone-9.md#9d-verification) cover overlapping flashes before and after seeking, occlusion, fast navigation, private inspection and graphics recovery.

**Implemented in [Phase E](../cloud-integration.md).** Once weather has been configured, eligible generated Thermal meteors can also light the environment. Moving clouds scatter flashes and attenuate direct light. Turning clouds off retains the extended flash policy. Resetting cloud settings restores the original behavior.

**Later proposals.** Consider extending illumination to more of the generated population. Count each source once. Treat transient effects on sighting reports as a separate modeling question.

## Celestial events

The [M14 retrospective](../milestone-14-retrospective.md) covers the three historical comets implemented locally. [Discovery and lunar eclipses in M13](roadmap.md#13-event-discovery-and-lunar-eclipses) and [solar eclipses and transits in M16](roadmap.md#16-solar-eclipses-and-transits) remain proposals.

### Shadows, overlaps and alignments

Emberwane already draws the [Sun and Moon](../moon-and-atmosphere.md) as disks. The [five planets](../planets.md) have positions and apparent diameters but render as points. The [renderer](../../src/renderer/illumination.ts) derives the Sun’s angular radius from distance while [object status](../../src/observer/celestialTargets.ts) uses a fixed threshold. Resolve that difference before claiming contact times. Use one observer-relative geometry for searching, drawing, identifying and reporting overlap.

The installed [Astronomy Engine](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md) offers `SearchLunarEclipse`, `SearchLocalSolarEclipse` and `SearchTransit`. These are candidates for finding real events. Emberwane does not yet expose these searches. Check time scales, local circumstances and agreement with an independent reference before publishing historical or future dates. The current [Moon model](../optics.md#moon) omits light-time, aberration and horizon refraction.

#### 2.1 Lunar eclipses

**Proposed · M13.** Show the Moon gradually passing through Earth’s penumbra and umbra, from subtle penumbral shading through partial and total phases. Use the [mapped lunar surface](../moon-and-atmosphere.md#lunar-surface-and-orientation) and a moving shadow. Ordinary lunar phase and eclipse shading need separate calculations. The shadow crossing is shared across Earth. Check at each site whether the Moon is up, visible above terrain and bright enough to see.

[NASA’s lunar eclipse guide](https://science.nasa.gov/moon/eclipses/) explains how sunlight filtered through Earth’s atmosphere reaches the eclipsed Moon. Treat red color and intensity as estimates. Vary softness, tint and darkness for artistic cases, recompute scattered moonlight and ground illumination where appropriate, and support invented timing or geometry through the scenario controls. Test one event from two sites, including a moonset during the eclipse.

#### 2.2 Solar eclipses

**Proposed · M16.** Use local apparent disk sizes and separation to distinguish [partial, annular and total phases](https://science.nasa.gov/eclipses/types/). Evaluate sunlight reaching the ground, directional sky darkening and light along the horizon. Check whether bright stars and planets become visible against the changing background. Keep an annular Sun’s bright ring distinct from totality. A single full-screen dimmer would also darken the stars.

Separate the first disk and light study from detailed corona, prominence, diamond ring and Baily’s bead effects. [Beads depend on valleys along the lunar limb](https://science.nasa.gov/eclipses/future-eclipses/eclipse-2024/what-to-expect/). The current color map supplies no such relief. Label artistic detail or use reviewed terrain data. Fictional presets could override alignment, duration and appearance.

#### 3.9 Planetary transits

**Proposed · M16.** Offer Mercury and Venus crossings with dated or fictional presets. A search from Earth’s center can identify candidate dates. Refine the silhouette and contacts for the site and confirm that the Sun is visible. The planet must cover part of the solar disk instead of disappearing behind it. Compare ordinary field of view with an optional magnified or explicitly enlarged view before proposing a new zoom range.

#### 3.10 Celestial occultations

**Partial.** The [star shader](../../src/renderer/shaders/stars.vert.glsl) and [finder](../sky-navigation.md) already handle points behind the Moon or Sun. Extend this to disappearance and reappearance times for lunar occultations of stars and planets. More demanding cases include resolved planetary disks, grazing contacts and planet-on-star events. The [star catalog](../catalog.md#selection) uses fixed J2000 positions. Check distance ordering, stellar motion and limb accuracy before offering dated predictions. Custom paths can illustrate the geometry.

#### 3.11 Conjunctions and alignments

**Partial · Possible M13 example.** Existing positions already produce apparent groupings. Add discovery, suggested viewing times, angular separation and optional labels or framing for planet pairs, Moon–planet pairs and multi-planet groups. Define whether a search means a [coordinate conjunction or closest angular approach](https://aa.usno.navy.mil/faq/asa_glossary). Their times can differ. Check the view from the selected site even if the mathematical event occurs in daylight.

### Objects that change over time

#### 2.3 Comets

**Implemented locally · [M14](roadmap.md#14-comets) qualified with limitations.** [Phase A research](../comets.md) covers NEOWISE, Hale-Bopp and McNaught. Date, time and observer site determine which supported apparitions are present. [Phase E](../comet-observation.md) follows [star identification](../sky-navigation.md#identify-find-and-frame) with Find, Center, Details and Current view. A compact bright center is usually the [inner coma](https://science.nasa.gov/learn/basics-of-space-flight/chapter1-3/). The [Phase B viewer](../comet-prototypes.md) compares three renderers over short, site-specific time windows. The [Phase C.1 historical viewer](../comet-catalog.md) uses the selected Hybrid technique with a local trajectory catalog for arbitrary sites. The [C.2.1 study](../comet-activity.md) adds brightness estimates, a changing coma and an activity graph. The [C.2.2 viewer](../comet-dust.md) compares reconstructed dust from dated grain releases with the earlier template. The [Phase D study](../comet-visibility.md) adds environmental visibility, reference comparisons and performance diagnostics. The main sky uses Integrated with temporary visits, suggested UTCs for the current site and selection of exposed tails. [Phase E.1](../comet-observation.md#phase-e1-review) refines the viewing windows, compact identification and private setup recovery.

The renderer models the [dust and ion tails](https://science.nasa.gov/solar-system/comets/facts/) separately. The [solar wind shapes the ion tail](https://science.nasa.gov/learning-resources/science-activation/helio-and-you-comets-the-sun-and-you/), which points generally away from the Sun. Dust can form a broad curved tail. Both are projected into the observer’s sky. [Phase F](../comet-qualification.md) compares direct seeks, two nights of accelerated playback and restoration. Retain the existing appearance models. A future shared astronomy review should evaluate [local north near the poles](../comet-historical-comparison.md#why-the-extreme-south-differs) consistently for all sky objects. Physical device and native browser qualification remain open.

**Before any catalog expansion.** The supported date ranges are disjoint. Revisit [overlapping apparitions and replay across catalog revisions](../milestone-14-retrospective.md#what-remains-open) before extending or revising those ranges. No additional comets are scheduled.

#### 3.13 Extreme comet apparitions

**Deferred creative extension of 2.3.** Naturally exceptional comets such as McNaught belong to the observing study. Retain a comet editor, fictional paths and direct visual controls here as separate ideas. Use the same object and activity history for exceptionally long or multiple tails, a luminous coma, separated fragments and dramatic close approaches. Distinguish a documented orbit, a Great Comet-inspired illustration and an unconstrained encounter. Test how a tail extending offscreen behaves when its head is behind the viewer.

#### 2.8 Artificial satellites

**Proposed · Unassigned.** Begin with a single ISS or satellite pass. Combine dated orbital elements, an appropriate propagation method, observer-relative motion and [reflected sunlight and Earth shadow](https://science.nasa.gov/image-article/apod-2025-may-21-international-space-station-crosses-the-sun/). A sunlit satellite can still be lost in twilight or behind terrain. Treat brightness, attitude and glints as uncertain. Record the orbit epoch, validity window and redistribution terms. Avoid presenting old elements as a live tracker.

Later options include a constellation, a train of separately moving satellites or fictional orbits. A satellite train is a series of objects. A meteor train is luminous material left in the atmosphere. Share timing and visibility, and keep their physics separate.

#### 3.12 Supernovae

**Proposed · Unassigned.** Add a sky position and time-dependent point-source brightness over the [stable stellar catalog](../catalog.md). Explore adjustable rise, peak, fade and duration, with daytime visibility determined by contrast. Let a creator choose a star or place a fictional source freely. For instance, the [1054 event](https://science.nasa.gov/image-article/apod-2025-august-8-dawn-of-the-crab/) could inspire a preset. An account of its appearance does not establish a complete light curve. A scene outside the supported date range needs an explicit illustrative date or new validation. Keep the catalog IDs and observer comparison indices stable.

## Atmosphere and landscape

Aurora and shared cloud weather are implemented on the feature branch. [M15 · Living Environments](roadmap.md#15-living-environments) proposes further atmospheric, light pollution and landscape refinements. The smaller optical effects remain individual options. Follow the existing [visual direction](../visual-direction.md). Start with the same seed, UTC, site, exposure and camera. A clear, still reference should remain available. Avoid assuming that a geographic site, panorama, sky brightness and weather are interchangeable.

### 2.4 Clouds and atmospheric weather

**Phase A · Research viewer implemented.** [Compare atmospheric scattering and three cloud techniques](../cloud-study.md) with independent wind, optical depth and coverage for two layers, seeded motion, a movable clearing and matched scenes. These experiments affect the local study display only. Prototype B informed the later Evolved design. [Phase B](../clear-sky.md) integrated the clear atmosphere.

**Phase C · Implemented in the dedicated viewer.** [Procedural clouds](../procedural-clouds.md) adds five families, ten presets and eight local regions. Coverage and optical depth are independent. A creator can add an isolated formation to an empty layer. Clearings take precedence in their own layer. The Moonlit Geminids comparison samples the full crossing for direct light.

**C.5.1 · Assessment complete.** The [diagnostics lab](../cloud-diagnostics.md) compares sampling choices and GPU passes at a fixed instant. The [ground-level reference guide](../cloud-references.md) identifies where cloud shape, atmospheric lighting and sampling need separate attention.

**C.5.2 · Implemented for review.** Compare [cloud morphology and evolution](../cloud-morphology.md) for Original, Sculpted, Cellular and Specialized. The viewer shares weather and time, lets creators freeze either side’s structure and compares the direct light reaching the observer. The later D.1.5 review selected Evolved.

**C.5.3 · Implemented for review.** The [lighting viewer](../cloud-lighting.md) compares Analytical, Spatial and Hybrid with the existing renderer. Air and illumination can be isolated. Compare CL03 with Sculpted and Specialized, then step through the measured meteor peaks in CL06 and CL22. All three combinations with Phase B air exceeded their provisional time targets and remain available for C.5.4.

**C.5.4.1 · Available for review.** Compare [cloud reconstruction](../cloud-reconstruction.md) with floating point and 8-bit textures. Review fine detail alongside motion stability and the extra GPU time over Clear. Linear is the baseline for both formats.

**C.5.4.2 · Sampling selected for research.** [Combined](../cloud-sampling.md) reduced distant transmission errors and pan variation at higher GPU cost. The baseline uses a ceiling of 64, a 350 m spacing target and Screen placement.

**C.5.4.3 · Configuration B selected for research.** [Optimized lighting, Contrast air and Source highlights](../cloud-optimization.md) preserve the independent meteor readings. Keep Screen placement to avoid visible Midpoint bands.

**C.5.4.4a · Deterministic reference selected.** Carry forward [512 px Blue noise at 75% with Linear and Luminous](../cloud-spatial.md). Retain 384 px Adaptive and Linear as independent alternatives.

**C.5.4.4b · Review complete.** Keep the [temporal viewer](../cloud-temporal.md) for research. Defer C.5.4.4c until the volume pass limits a measured workload and fewer fresh rays offer a credible advantage.

**C.5.4.5 · Review complete.** The [four-profile viewer](../cloud-profiles.md) retains Detail 512 as the sharpness reference and Smooth 384 in reserve.

**C.5.5 · Short desktop assessment complete.** The [qualification viewer](../cloud-qualification.md) opens on Balanced 448 and compares Linear 384. Keep Linear as a challenger until representative devices show a repeatable benefit. Follow up on first manual placement and Firefox replay pacing. The 1× GPU goal remains open. Full-duration playback, 20 edit cycles, real tab and lock transitions and physical phone testing remain pending before production qualification.

**D.1 · Implemented in the study.** [Direct light](../cloud-direct.md) uses the cloud field along individual sightlines, including fractional meteor times and the illuminated lunar face. Compare D.1, C.5.5 and Clear at the same instant. CL36–38 exercise stars, fragments and a persistent train. These changes preserve intrinsic emission and existing observer draws.

**D.1.5 · Review complete.** [Volumetric redevelopment](../cloud-art.md) selected Evolved with one low layer and Balanced 448. The study softens the indirect shading in dense interiors and offers High 640. Keep Revived for softness comparisons, Original B for artistic reference and Current for regressions. Retain independent manual placements and reserve full overcast for diagnostics.

**D.2 · Implemented in the study.** [Environmental interaction and observer visibility](../cloud-interaction.md) compares Clear, Direct and Integrated at the same time and location. The shared Evolved field affects the sky, ground, stars, meteor detection and Recovery. Eligible generated Thermal events and applied Thermal experiments light the environment. Other models retain direct visibility without environmental flashes. See Phase E below for production controls and saved weather.

**D.2.5 · Implemented in the study.** [Environmental lighting refinement](../cloud-interaction.md#lighting-refinements) separates terrain obstruction from cloud transmission, resolves flash scatter from small placements, brings out underside folds during flashes and gently lifts the glow around a partly covered Sun. CL53 and CL54 repeat the prairie weather over Mountain Valley.

**E.1 · Implemented.** [Production integration and persistence](../cloud-integration.md) uses one weather definition for playback, inspection, observer readings, opening previews and restoration. Existing clear skies keep their original behavior. Configured clouds use version 5 scenario files and version 6 private checkpoints.

**E.2 · Implemented.** [Creative controls](../cloud-integration.md#creative-controls) support live adjustments, reproducible weather seeds, eight manually placed clouds or gaps, undo and four local quality choices. [Prairie motion](../prairie-motion.md) and [upper-atmosphere train winds](../train-physics.md) remain independent of low cloud drift. Physical phones and sustained performance remain pending.

**E.3 · Implemented.** [Tester readiness](../cloud-integration.md#tester-readiness) covers interrupted checkpoints, direction-specific readings, first use, keyboard access and the mounted Pages workflow. Publication remains a separate step.

**Further exploration.** Review the edges of small, strong clearings after tester feedback. Study sunrise and sunset color, and compare dark rural and city skies under full diagnostic overcast. Keep the cloud state available to later phenomena.

### 2.5 Aurora

**9F · Implemented.** [Prototype B](../aurora-study.md) became the basis for the [geographic simulation](../aurora.md). The local study samples one seeded aurora at simulation UTC in either hemisphere and retains the staged 9E references. The regular observation opens with aurora disabled.

**9G · Implemented.** [The editor](../aurora-controls.md) supplies six presets, geographic and creative placement, modeled emission, independent appearance controls, motion, saving and file exchange. Directional light affects automatic visibility and ambient illumination. A manual threshold remains fixed.

**Lighting check.** Replay a faint meteor against a bright curtain. Increasing simulated brightness should reduce local contrast, affect automatic sighting estimates and cast a subtle glow on the landscape. Hold the trajectory, emitted power and direct received light fixed. Changing only the display tint should preserve all readings. Check the clear sky again with the aurora disabled.

**Further possibilities.** The viewer already includes quiet arcs, moonlit scenes and dramatic storms. Explore a separate diffuse component and compare modeled visibility against the same sky with moonlight disabled. Consider additional independent displays, finer activity curves and interactions with [moving cloud layers](#24-clouds-and-atmospheric-weather) separately. The first release needs no weather system.

### Ice-crystal optics

**Proposed family · 3.1–3.5.** Reuse the light source, crystal conditions, orientation and viewing geometry across the following effects. The existing [disk glare](../sky-rendering.md#lunar-and-solar-disks) and meteor lens halos are separate display treatments. Test the effects with both a low and a high source and with the viewer facing away.

| Proposal                        | What to explore                                                                                                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.1 Sun dogs (parhelia)**     | Place bright patches relative to the Sun. Vary crystal orientation, intensity and chromatic separation.                                                                                                    |
| **3.2 Moon dogs (paraselenae)** | Adapt the [same family of bright patches](https://cloudatlas.wmo.int/en/parhelic-circle.html) to lunar illumination and background contrast, with opacity and tint controls.                               |
| **3.3 Solar and lunar halos**   | Begin with a [22° angular radius](https://cloudatlas.wmo.int/en/22-halo.html). Explore thickness, spectral edges, intensity and other arc geometries.                                                      |
| **3.4 Light pillars**           | Model [reflections from oriented crystals](https://cloudatlas.wmo.int/en/luminous-pillar.html) for solar, lunar and suitably located artificial sources. Vary apparent height, width, color and intensity. |
| **3.5 Circumzenithal arcs**     | Use [solar elevation and plate orientation](https://cloudatlas.wmo.int/en/circumzenithal-arc.html) to place a spectral arc about the zenith. Offer brightness and visibility controls.                     |

### Diffuse light and high clouds

#### 3.6 Airglow

**Partial.** The [night background](../../src/simulation/visibility/environment.ts) already includes an airglow term. Explore subtle, slowly evolving red, green and other [upper-atmosphere emission bands](https://science.nasa.gov/earth/earth-observatory/aurora-meet-airglow-147122/). Account for the existing luminance before adding detail. Test whether the bands wash out appropriately under artificial light.

#### 3.7 Zodiacal light

**Proposed.** [Sunlight scattered by interplanetary dust](https://science.nasa.gov/image-article/apod-2013-october-18-venus-zodiacal-light-and-the-galactic-center/) follows the ecliptic. Give it Sun-relative orientation, brightness and extent. Compare seasonal dawn and dusk views from different latitudes through local extinction and skyglow. Keep it independent of the [Galactic background](../milky-way.md).

#### 3.8 Noctilucent clouds

**Proposed.** Compare a dark lower sky with [high ice clouds still in sunlight](https://science.nasa.gov/earth/earth-observatory/polar-mesospheric-clouds-south-pacific-ocean-80217/). Reuse layered visibility but calculate illumination at mesospheric altitude. Explore silvery ripples, density and brightness with seasonal, geographic and twilight influences.

### Observing conditions and the ground

#### 3.16 Advanced light pollution

**Partial.** [Pristine, Dark rural, Rural, Suburban and Urban presets](../../src/observer/conditionPresets.ts) and adjustable sky brightness already affect faint-source visibility. The [artificial component](../optics.md#directional-background) is symmetric in azimuth. Explore directional light domes, intensity and color temperature, plus scattering by low clouds. Preserve an explicit site override and check that the same artificial light is counted only once.

#### 3.17 Visibility and transparency

**Phase B · Clear-sky optics implemented.** The [shared profile](../clear-sky.md) supplies the new daylight, twilight and moonlight appearance and informs the default flash mixture. Clear, Typical and Hazy presets, adjustable extinction, altitude-dependent transmission and optional [stellar twinkling](../stellar-rendering.md) exist. Explore spatially varying haze, aerosol density, horizon transparency and turbulence. Keep the [density used for meteoroid entry](../atmosphere.md) separate from optical clarity. Compare the same star near the horizon and near the zenith, including reduced motion.

#### 3.21 Landscape enhancements

**Partial.** [Open Prairie and Mountain Valley](../landscapes.md) already have distinct silhouettes, sky masks, [material-based lighting](../landscape-rendering.md) and a reproducible visibility comparison. Open Prairie adds optional grass motion.

**Implemented in 9D.** Bright authored meteors can briefly light the terrain. **Implemented in [9G](../aurora-controls.md).** Strong displays add diffuse terrain illumination independently of meteor flashes.

**Proposed · M15.** Refine those two landscapes first. Consider new environments, more detailed horizon silhouettes, atmospheric perspective, changing terrain light and landscape-specific skyglow suggestions. Water reflections need a suitable surface and a way to distinguish it from the painted sky and terrain. Preserve the distinction between scenery and actual site data. Keep the observer stationary.

## Questions before promoting an idea

- **What would someone notice?** Name a viewing task and a comparison that would make the result convincing. Keep a direct route back to the original sky.
- **What can be trusted?** Identify data, validity range, uncertainty and any fictional overrides. Check [licensing and attribution](../../INSTALL-LICENSING.md#attribution-evidence) before incorporating external catalogs, assets, orbit data, dependencies or derived products. Reference links here confer no redistribution rights.
- **What changes together?** Specify which other layers, readings, observer estimates and saved settings should respond. Preserve reproducibility during rewind, accelerated time and camera turns.
- **What happens on a constrained device?** Measure frame time, memory, loading and recovery with overlapping events. Scale rendering detail explicitly. Preserve the event sequence and avoid silent changes to measurements. Keep keyboard and touch paths, reduced motion and [nonvisual readings](../gold/accessibility.md) usable.

Use the answers to narrow, combine or decline a proposal before promoting it to planned work.
