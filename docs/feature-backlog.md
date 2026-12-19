# Emberwane feature backlog

[Product vision and scope](roadmap.md#product-vision) · [Suggested phases](roadmap.md#one-possible-expansion-sequence) · [Gold release tracker](gold/README.md)

**Discussion draft · December 19, 2026.** The question for each idea is what someone beneath the sky could see, discover or change. The numbers preserve the original suggestions for discussion. **2.x** identifies the nine suggested major features and **3.x** the 21 suggested minor features or extensions. Neither label estimates effort or assigns priority. A small silhouette crossing the Sun, for instance, could require more precise geometry than a large auroral display.

[Shared interactions](#shared-interactions) · [Events and controls](#events-and-creative-controls) · [Meteors](#meteors-and-showers) · [Celestial events](#celestial-events) · [Atmosphere and landscape](#atmosphere-and-landscape)

## How to read this backlog

| Status      | Meaning here                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| Implemented | Available today. Internal capabilities and public controls are identified separately.                        |
| Partial     | A specific part works. The remaining behavior is proposed, with no implication that development has started. |
| Proposed    | An option to discuss. It may be revised, combined with another idea or dropped.                              |
| Planned     | Agreed scope awaiting work. A milestone number alone does not give an idea this status.                      |
| In progress | Work has started and there is an active record in the project tracker.                                       |
| Deferred    | Work was explicitly set aside. Resume from its existing record.                                              |

All new scope below is proposed. No expansion has moved to planned or in progress. [Gold](gold/README.md#progress-tracker) owns current release work. The milestone references below identify the closest related proposal. New event families have no assigned milestone. Use this page for feature scope, the [product roadmap](roadmap.md) for direction and the linked technical guides for implemented behavior.

## Shared interactions

### 2.9 Unified atmospheric and celestial interactions

**Partial · Shared foundation.** The [architecture](architecture.md#ownership) already separates simulation, observation and rendering. Keep that separation. Extend a shared calculation when two features need the same answer. Avoid a new engine or an event framework built ahead of its first use.

| Question                    | Existing basis                                                                                                                                                                                  | Proposed extension and a check                                                                                                                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| When and where?             | [UTC, site and coordinates](astronomy.md), [observation time](../src/observer/observationTime.ts) and full-sky queries. The demo uses elapsed time.                                             | Sample persistent objects at the requested instant and short events across an interval. The same seek from either direction should recover the same cloud pattern, pass or flash, even behind the viewer.                                              |
| What is in front?           | [Object status](../src/observer/celestialTargets.ts), [terrain blockage](terrain-visibility.md), altitude-dependent [transmission](optics.md) and separate [sighting estimates](sightings.md).  | Share apparent directions, distances, disk sizes and transmission along the sightline. A cloud may dim a source. A ridge can hide it. Neither should delete the source or resample a meteor. Distinguish hidden, too faint, out of frame and disabled. |
| What illuminates the scene? | [Directional background](optics.md#directional-background), [sky rendering](sky-rendering.md) and [surface response](landscape-rendering.md).                                                   | Expose source light, light reaching the observer and light reaching a surface separately. A solar eclipse can dim the ground and reveal stars. A hidden fireball can still light a cloud. Apply exposure and artistic gain after physical estimates.   |
| Which changes propagate?    | [Versioned showers](showers.md#versioning-rules), [worker and cache ownership](architecture.md#8a--generalized-meteor-showers) and [experiment settings](../src/observer/experimentHistory.ts). | Keep independent random streams for weather and each population. Changing a cloud seed may invalidate visibility results, never arrival identities. A display-only edit should leave reported brightness and detection unchanged.                      |

**Timing matters.** The [visibility report](sightings.md#numerical-method-and-limits) holds Sun and Moon positions at the UTC second of each flight’s intrinsic peak. The [90 × 31 sky brightness grid](sky-rendering.md#from-observing-conditions-to-the-gpu) is coarser than a stellar point or lunar limb. Before using either for a fast cloud edge or eclipse contact, compare a paused frame, normal playback, a long shutter and a direct seek. Decide where finer samples are necessary and label any remaining disagreement.

## Events and creative controls

These ideas extend [natural observation](roadmap.md#9-natural-observation), the [shower creator](roadmap.md#10-meteor-shower-creator) and [worldbuilding](roadmap.md#14-fictional-skies-and-worldbuilding). A preset describes what to open. Discovery helps someone choose it. A scenario brings one or more events together.

### 2.7 Celestial events and presets

**Partial.** [Explore](../src/observer/examples.ts) already combines a site, UTC, camera, landscape, shower, model and seed. A featured meteor resolves to a specific generated crossing. Leaving a visit can restore the parked sky. Even a sky-only example currently carries a shower definition.

Generalize the first non-meteor example around its own participants, time window, suggested site, viewing direction, source, uncertainty and optional seed. A proposed schedule could answer which events overlap an interval and when their peaks or contacts occur. The existing [sky scheduler](../src/observer/skyScheduler.ts) prioritizes worker jobs. Keep event timing independent of worker completion order.

Allow both documented and fictional events. Reuse Explore's visit and return behavior, including protection of edits, and [Sky Map's staged preview](architecture.md#8b5--choosing-a-shower) for customizing a visit. A deterministic orbital calculation needs a time and data version. A random seed alone cannot reproduce it.

### 3.19 Historical and future event discovery

**Partial.** [Find in sky](sky-navigation.md) answers “Where is it now?” The shower picker can jump to an annual [peak date](showers.md#test-arrivals-before-registration). The proposed planner would answer “When and where could I see it?”

Start with curated past and upcoming events, type filters and a jump to the viewing window. Show local circumstances, twilight, terrain and estimated visibility before replacing the current view. A calendar might later search for events by site and compare alternative locations. Keep a found event distinct from a saved scenario or a journal bookmark. The [current UTC editor](astronomy.md#time-and-earth-rotation) accepts 1900–2100. Earlier history and dates outside supported datasets need separate review.

### 3.18 Custom celestial events

**Proposed · Scenario authoring.** Combine fictional eclipses, comets, stellar explosions, unlikely alignments, storms and extreme auroras on one timeline. Let a creator set each event's start, duration, intensity, appearance and optional geometry overrides. Preserve the source preset when copying it. Label which details are calculated, which are illustrative and which have been changed.

**Open question.** If someone stretches totality to last an hour, should daylight and terrain follow it? One option is to let timing edits drive every dependent layer while a cosmetic tint affects only the display. A physical reading should always say which version it describes.

### 3.20 Expanded sandbox controls

**Partial.** Layer switches, time controls, seeded playback, individual resets, the [fictional demo](../src/simulation/index.ts) and one in-memory experiment restore exist. A general library of saved skies does not.

Explore per-phenomenon switches, manual triggers, visual and activity sliders, independent animation rates and restoration of original defaults. Give a manual trigger a simulation time so rewind works. Consider recording any independent time mapping in the scenario. Keep optional controls discoverable and provide a simple return to ordinary observation.

Use the proposed **10A/10E** local save and exchange path for scenarios as well as showers. Save versions, UTC or demo origin, site, landscape, model choices, event settings, seeds and overrides. Distinguish a saved camera from a simulated observer’s gaze. Recompute derived histories on load. Explain incompatible versions or missing data before replacing work. Validate imports and flag location data before sharing. No account or hosted sharing service is assumed.

## Meteors and showers

### 2.6 Advanced meteors and showers

**Partial · Milestone 8 and proposals 9–11.** Existing controls range from choosing an entire stream to experimenting on one flight. Only changes to the stream should change which meteors arrive.

| Area              | What exists                                                                                                                                                                                                                                                                              | Increment to consider                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real showers      | [Geminids and Perseids](perseids/observing.md) have seeded streams, distinct radiant and activity models, and supported flight models.                                                                                                                                                   | Keep the Leonids, Alpha Capricornids and Eta Aquariids in the [deferred 8C–8E catalog](milestone-8.md). Refine profiles against evidence for each stream.                                                                                                                     |
| Populations       | The [shower definition](../src/simulation/showers/types.ts) supports weighted populations and per-population defaults. [Synthetic fixtures](../src/simulation/showers/fixture.ts) exercise internal capabilities. Each observation selects one shower.                                   | **10B/C** would expose radiant, velocity, activity and population authoring. For simultaneous showers, merge independently identifiable streams across playback, detection, inspection, statistics and replay. Test that enabling a second shower leaves the first unchanged. |
| Light and breakup | [Fragmentation](fragmentation.md), [spectral emission](emission.md), [composition](composition.md), [appearance](appearance.md) and fireball examples exist. Na, Mg and Fe release edits in a Thermal trial redistribute light and material while preserving total power and trajectory. | **11** would turn individual edits into reusable designs with editable light curves, terminal flares, bolide sequences and population-wide color choices. Keep simulated consequences distinct from direct visual overrides.                                                  |
| Aftermath         | A [prompt wake](appearance.md) and a selected Thermal flight’s [persistent train study](trains.md) serve different timescales. The latter models deposits, synthetic winds and two light components.                                                                                     | Investigate multiple long-lived trains in ordinary observation, including rewind into a train whose source flight has ended. Account for memory, overlap and differing timescales.                                                                                            |
| Observation       | [Flight inspection](inspection.md) and [all-sky reports](sightings.md) already distinguish physical arrivals, candidate flights, detection probabilities and simulated results.                                                                                                          | **9** could extend history and missed-event navigation. Compare streams or longer intervals while preserving those distinctions. Sporadic meteors remain a separate background proposal.                                                                                      |

### 3.14 Extreme meteor storms

**Proposed · 10B/C.** Model concentrated bursts, simultaneous crossings, an adjustable bright-event mix, overlapping trains and flashes. Tie an exceptional historical return to specific evidence or label it an inspired reconstruction. Preserve the ordinary annual preset. A fictional storm can specify an exaggerated flux and mix without claiming calibration.

[ZHR](flux-source.md) is an idealized visual reference. It cannot directly set the number of particles or meteors seen per hour. The [1 kg fireball trial](illumination.md) demonstrates one exceptional event and supplies no frequency estimate. Test a dense minute against [numerical playback limits](numerical-sky.md), including the current suspension of numerical flight rendering above 1×. Report any visual thinning separately from simulation counts.

### 3.15 Meteor and fireball illumination

**Partial · Milestones 11 and 12.** [Illumination](illumination.md) already lights the sky and [terrain](landscape.md) for one selected Thermal flight or trial. Off by default, the study can use spectral tint, range, atmospheric scattering and the changing emission of fragments. A breakup can change the light curve without an extra flash added by hand. The **40× Enhanced** display gain leaves the physical estimates alone.

Consider ordinary all-sky fireball lighting, concurrent sources and illumination of moving clouds. Reuse the [source calculation](illumination-source.md) and preserve light from outside the camera. Check that adding a cloud changes direct visibility and scattered light appropriately, without applying the same energy twice. Decide separately how transient illumination should affect visibility reports.

## Celestial events

These are candidates for [observation and discovery](roadmap.md#other-opportunities). A curated case could come first. A searchable calendar and a fictional editor can reuse a phenomenon once its basic behavior is understood.

### Shadows, overlaps and alignments

Emberwane already draws the [Sun and Moon](moon-and-atmosphere.md) as disks. The [five planets](planets.md) have positions and apparent diameters but render as points. The [renderer](../src/renderer/illumination.ts) derives the Sun’s angular radius from distance while [object status](../src/observer/celestialTargets.ts) uses a fixed threshold. Resolve that difference before claiming contact times. Use one observer-relative geometry for searching, drawing, identifying and reporting overlap.

The installed [Astronomy Engine](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md) offers `SearchLunarEclipse`, `SearchLocalSolarEclipse` and `SearchTransit`. These are candidates for finding real events. Emberwane does not yet expose these searches. Check time scales, local circumstances and agreement with an independent reference before publishing historical or future dates. The current [Moon model](optics.md#moon) omits light-time, aberration and horizon refraction.

#### 2.1 Lunar eclipses

**Proposed.** Show the Moon gradually passing through Earth’s penumbra and umbra, from subtle penumbral shading through partial and total phases. Use the [mapped lunar surface](moon-and-atmosphere.md#lunar-surface-and-orientation) and a moving shadow. Ordinary lunar phase and eclipse shading need separate calculations. The shadow crossing is shared across Earth. Check at each site whether the Moon is up, visible above terrain and bright enough to see.

[NASA’s lunar eclipse guide](https://science.nasa.gov/moon/eclipses/) explains how sunlight filtered through Earth’s atmosphere reaches the eclipsed Moon. Treat red color and intensity as estimates. Vary softness, tint and darkness for artistic cases, recompute scattered moonlight and ground illumination where appropriate, and support invented timing or geometry through the scenario controls. Test one event from two sites, including a moonset during the eclipse.

#### 2.2 Solar eclipses

**Proposed.** Use local apparent disk sizes and separation to distinguish [partial, annular and total phases](https://science.nasa.gov/eclipses/types/). Evaluate sunlight reaching the ground, directional sky darkening and light along the horizon. Check whether bright stars and planets become visible against the changing background. Keep an annular Sun’s bright ring distinct from totality. A single full-screen dimmer would also darken the stars.

Separate the first disk and light study from detailed corona, prominence, diamond ring and Baily’s bead effects. [Beads depend on valleys along the lunar limb](https://science.nasa.gov/eclipses/future-eclipses/eclipse-2024/what-to-expect/). The current color map supplies no such relief. Label artistic detail or use reviewed terrain data. Fictional presets could override alignment, duration and appearance.

#### 3.9 Planetary transits

**Proposed.** Offer Mercury and Venus crossings with dated or fictional presets. A search from Earth’s center can identify candidate dates. Refine the silhouette and contacts for the site and confirm that the Sun is visible. The planet must cover part of the solar disk instead of disappearing behind it. Compare ordinary field of view with an optional magnified or explicitly enlarged view before proposing a new zoom range.

#### 3.10 Celestial occultations

**Partial.** The [star shader](../src/renderer/shaders/stars.vert.glsl) and [finder](sky-navigation.md) already handle points behind the Moon or Sun. Extend this to disappearance and reappearance times for lunar occultations of stars and planets. More demanding cases include resolved planetary disks, grazing contacts and planet-on-star events. The [star catalog](catalog.md#selection) uses fixed J2000 positions. Check distance ordering, stellar motion and limb accuracy before offering dated predictions. Custom paths can illustrate the geometry.

#### 3.11 Conjunctions and alignments

**Partial.** Existing positions already produce apparent groupings. Add discovery, suggested viewing times, angular separation and optional labels or framing for planet pairs, Moon–planet pairs and multi-planet groups. Define whether a search means a [coordinate conjunction or closest angular approach](https://aa.usno.navy.mil/faq/asa_glossary). Their times can differ. Check the view from the selected site even if the mathematical event occurs in daylight.

### Objects that change over time

#### 2.3 Comets

**Proposed.** Follow a persistent object over hours, days or months. Resolve its orbit at the requested date, use the observer’s location and Sun direction, and keep it available when the observer turns away. A compact bright center is usually the [inner coma](https://science.nasa.gov/learn/basics-of-space-flight/chapter1-3/). Resolving the solid nucleus would require an explicitly illustrative close-up.

Model the [dust and ion tails](https://science.nasa.gov/solar-system/comets/facts/) separately. The [solar wind shapes the ion tail](https://science.nasa.gov/learning-resources/science-activation/helio-and-you-comets-the-sun-and-you/), which points generally away from the Sun. Dust can form a broad curved tail. Project both into the observer’s sky. Distinguish a sourced trajectory from uncertain brightness and activity. Explore coma size, brightness, color, activity, outbursts and fragmentation. Allow authored paths for invented comets. Check the same apparition by direct seek and continuous playback over several nights.

#### 3.13 Extreme comet apparitions

**Proposed extension of 2.3.** Use the same object and activity history for exceptionally long or multiple tails, a luminous coma, separated fragments and dramatic close approaches. Distinguish a documented orbit, a Great Comet-inspired illustration and an unconstrained encounter. Test how a tail extending offscreen behaves when its head is behind the viewer.

#### 2.8 Artificial satellites

**Proposed.** Begin with a single ISS or satellite pass. Combine dated orbital elements, an appropriate propagation method, observer-relative motion and [reflected sunlight and Earth shadow](https://science.nasa.gov/image-article/apod-2025-may-21-international-space-station-crosses-the-sun/). A sunlit satellite can still be lost in twilight or behind terrain. Treat brightness, attitude and glints as uncertain. Record the orbit epoch, validity window and redistribution terms. Avoid presenting old elements as a live tracker.

Later options include a constellation, a train of separately moving satellites or fictional orbits. A satellite train is a series of objects. A meteor train is luminous material left in the atmosphere. Share timing and visibility, and keep their physics separate.

#### 3.12 Supernovae

**Proposed.** Add a sky position and time-dependent point-source brightness over the [stable stellar catalog](catalog.md). Explore adjustable rise, peak, fade and duration, with daytime visibility determined by contrast. Let a creator choose a star or place a fictional source freely. For instance, the [1054 event](https://science.nasa.gov/image-article/apod-2025-august-8-dawn-of-the-crab/) could inspire a preset. An account of its appearance does not establish a complete light curve. A scene outside the supported date range needs an explicit illustrative date or new validation. Keep the catalog IDs and observer comparison indices stable.

## Atmosphere and landscape

These extend [Milestone 12](roadmap.md#12-living-environments) and the existing [visual direction](visual-direction.md). Start with the same seed, UTC, site, exposure and camera. A clear, still reference should remain available. Avoid assuming that a geographic site, panorama, sky brightness and weather are interchangeable.

### 2.4 Clouds and atmospheric weather

**Proposed.** Explore a shared cloud field that can be sampled at any time, with clear, partly cloudy, overcast and custom conditions. Explore seeded procedural shapes, types and layers, altitude, coverage, density, optical depth, wind and evolution. Let thin cloud dim a star and thick cloud hide it. Consider the distance to each emitter. Only material between the viewer and the source should attenuate its direct light.

Use the same layers for obscuration and for light scattered from the Sun, Moon, artificial sources and bright meteors. Study sunrise and sunset color and the difference between a dark rural sky and a bright city under overcast. Give later phenomena access to the same cloud state. [Prairie motion](prairie-motion.md) and [upper-atmosphere train winds](train-physics.md) operate at different heights and serve different purposes. Neither supplies a general weather model.

**First comparison.** Replay [Moonlit Geminids](moon-and-atmosphere.md#watch-the-same-meteor-twice) through a moving cloud edge. Keep the crossing and emitted power fixed. Compare the rendered streak, received light and observer estimate before and after a seek. Decide explicitly whether an early cloud study changes only appearance or also these measurements.

### 2.5 Aurora

**Proposed.** Explore northern and southern arcs, bands, curtains, rays and diffuse glows. Use geographic location to position the observer and geomagnetic context to estimate the display’s location and activity. Consider darkness, viewing direction, moonlight, lower cloud and background contrast. Use [oxygen and nitrogen emission](https://science.nasa.gov/sun/auroras/) as color references. Let creators adjust geomagnetic activity, altitude, brightness, shape and motion.

Treat plausible auroral activity as a scenario with uncertainty. Do not promise a forecast. A severe storm and a fictional aurora placed anywhere can use the same shapes and controls with distinct labels. A clear-sky trial can precede weather integration.

### Ice-crystal optics

**Proposed family · 3.1–3.5.** Reuse the light source, crystal conditions, orientation and viewing geometry across the following effects. The existing [disk glare](sky-rendering.md#lunar-and-solar-disks) and meteor lens halos are separate display treatments. Test the effects with both a low and a high source and with the viewer facing away.

| Proposal                        | What to explore                                                                                                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.1 Sun dogs (parhelia)**     | Place bright patches relative to the Sun. Vary crystal orientation, intensity and chromatic separation.                                                                                                    |
| **3.2 Moon dogs (paraselenae)** | Adapt the [same family of bright patches](https://cloudatlas.wmo.int/en/parhelic-circle.html) to lunar illumination and background contrast, with opacity and tint controls.                               |
| **3.3 Solar and lunar halos**   | Begin with a [22° angular radius](https://cloudatlas.wmo.int/en/22-halo.html). Explore thickness, spectral edges, intensity and other arc geometries.                                                      |
| **3.4 Light pillars**           | Model [reflections from oriented crystals](https://cloudatlas.wmo.int/en/luminous-pillar.html) for solar, lunar and suitably located artificial sources. Vary apparent height, width, color and intensity. |
| **3.5 Circumzenithal arcs**     | Use [solar elevation and plate orientation](https://cloudatlas.wmo.int/en/circumzenithal-arc.html) to place a spectral arc about the zenith. Offer brightness and visibility controls.                     |

### Diffuse light and high clouds

#### 3.6 Airglow

**Partial.** The [night background](../src/simulation/visibility/environment.ts) already includes an airglow term. Explore subtle, slowly evolving red, green and other [upper-atmosphere emission bands](https://science.nasa.gov/earth/earth-observatory/aurora-meet-airglow-147122/). Account for the existing luminance before adding detail. Test whether the bands wash out appropriately under artificial light.

#### 3.7 Zodiacal light

**Proposed.** [Sunlight scattered by interplanetary dust](https://science.nasa.gov/image-article/apod-2013-october-18-venus-zodiacal-light-and-the-galactic-center/) follows the ecliptic. Give it Sun-relative orientation, brightness and extent. Compare seasonal dawn and dusk views from different latitudes through local extinction and skyglow. Keep it independent of the [Galactic background](milky-way.md).

#### 3.8 Noctilucent clouds

**Proposed.** Compare a dark lower sky with [high ice clouds still in sunlight](https://science.nasa.gov/earth/earth-observatory/polar-mesospheric-clouds-south-pacific-ocean-80217/). Reuse layered visibility but calculate illumination at mesospheric altitude. Explore silvery ripples, density and brightness with seasonal, geographic and twilight influences.

### Observing conditions and the ground

#### 3.16 Advanced light pollution

**Partial.** [Pristine, Dark rural, Rural, Suburban and Urban presets](../src/observer/conditionPresets.ts) and adjustable sky brightness already affect faint-source visibility. The [artificial component](optics.md#directional-background) is symmetric in azimuth. Explore directional light domes, intensity and color temperature, plus scattering by low clouds. Preserve an explicit site override and check that the same artificial light is counted only once.

#### 3.17 Visibility and transparency

**Partial.** Clear, Typical and Hazy presets, adjustable extinction, altitude-dependent transmission and optional [stellar twinkling](stellar-rendering.md) exist. Explore spatially varying haze, aerosol density, horizon transparency and turbulence. Keep the [density used for meteoroid entry](atmosphere.md) separate from optical clarity. Compare the same star near the horizon and near the zenith, including reduced motion.

#### 3.21 Landscape enhancements

**Partial.** [Open Prairie and Mountain Valley](landscapes.md) already have distinct silhouettes, sky masks, [material-based lighting](landscape-rendering.md) and a reproducible visibility comparison. Open Prairie adds optional grass motion. Refine those views first. Consider new environments, more detailed horizon silhouettes, atmospheric perspective, changing terrain light and landscape-specific skyglow suggestions. Water reflections need a suitable surface and a way to distinguish it from the painted sky and terrain. Preserve the distinction between scenery and actual site data. Keep the observer stationary.

## Questions before promoting an idea

- **What would someone notice?** Name a viewing task and a comparison that would make the result convincing. Keep a direct route back to the original sky.
- **What can be trusted?** Identify data, validity range, uncertainty and any fictional overrides. Check [licensing and attribution](../INSTALL-LICENSING.md#attribution-evidence) before incorporating external catalogs, assets, orbit data, dependencies or derived products. Reference links here confer no redistribution rights.
- **What changes together?** Specify which other layers, readings, observer estimates and saved settings should respond. Preserve reproducibility during rewind, accelerated time and camera turns.
- **What happens on a constrained device?** Measure frame time, memory, loading and recovery with overlapping events. Scale rendering detail explicitly. Preserve the event sequence and avoid silent changes to measurements. Keep keyboard and touch paths, reduced motion and [nonvisual readings](gold/accessibility.md) usable.

Use the answers to narrow, combine or decline a proposal before assigning it to a milestone.
