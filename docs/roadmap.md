# Emberwane product roadmap

**Proposal · December 16, 2026.** Milestones 9–14 are open for discussion. The numbers indicate a suggested order. No start dates or release commitments have been set.

**Release priority.** The [Gold MVP release plan](gold/README.md) takes precedence. Prepare the current feature set for its first hosted release, then review feedback before choosing a new feature milestone.

Emberwane should serve three purposes equally well.

- **Observe.** Spend time under a convincing night sky, with the freedom to look anywhere and replay a moment worth seeing again.
- **Investigate.** Follow a meteor from its arrival through its flight and aftermath. Understand which results come from observations, physical models or artistic choices.
- **Create.** Design a meteor, build a shower around it and share a sky someone else can reproduce.

The [flight inspector](inspection.md), [train experiments](trains.md) and [observer recovery studies](recovery.md) already give **Investigate** considerable depth. The proposed direction after release is **Observe**, then **Create**.

## At a glance

| Milestone                                   | Direction                         | What someone could do                                                              |
| ------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------- |
| [8C–8E](milestone-8.md)                     | Additional showers · **Deferred** | Observe the Leonids, Alpha Capricornids and Eta Aquariids.                         |
| [9](#9-natural-observation)                 | Natural observation               | Watch a whole evening unfold, then revisit a meteor that passed behind the camera. |
| [10](#10-meteor-shower-creator)             | Meteor shower creator             | Duplicate a shower or build one from scratch, save it and share it.                |
| [11](#11-meteor-artistry)                   | Meteor artistry                   | Shape a meteor in a looping preview and use that design in a population.           |
| [12](#12-living-environments)               | Living environments               | Watch moonlight move across a landscape as clouds pass overhead.                   |
| [13](#13-cinematography-and-capture)        | Cinematography and capture        | Turn a simulated night into a photograph, composite or film.                       |
| [14](#14-fictional-skies-and-worldbuilding) | Fictional skies and worldbuilding | Observe a custom shower from an invented world or an orbital viewpoint.            |

The [shared shower architecture](showers.md) and [Perseids](perseids/observing.md) are complete through 8B.5. Catalog expansion can resume independently. The Geminids over Open Prairie remain the opening experience.

## 9. Natural observation

**Would someone hide the controls and watch for twenty minutes?** Use that question to evaluate the next round of work. The existing guided examples make the first meteor easy to find. The opportunity is to make the minutes between meteors rewarding too.

- Offer a minimal viewing interface with an optional way to discover recent events, rewind to one and return to the original view.
- Explore a separately seeded background of sporadic meteors. Preserve the selected shower's event identities when the background is toggled.
- Build on [stellar rendering](stellar-rendering.md) with more varied scintillation, subtle atmospheric changes and gradual visual adaptation to darkness.
- Smooth transitions between dates and times. Explore how to keep brief meteors visible in a time-lapse while preserving their original timing for inspection. Start with Empirical playback because [Classical and Thermal](numerical-sky.md) currently suspend flight rendering above 1×.

**Natural** would preserve modeled rates, faint events and quiet intervals. An optional **enhanced experience** could let viewers adjust frequency and visibility for artistic effect. Any change to event frequency should be explicit and reproducible. Today's **Enhanced** control only changes display brightness by 40×. Keep that distinction visible in the controls and scientific readings.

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

Give people a way to start from a familiar shower, change its behavior and watch the result across the entire sky. Preserve the original scientific preset when someone edits a copy.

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

The first complete workflow would be to duplicate the Perseids, add a population, save the shower and reopen it at the same site and UTC. A shared configuration should reproduce the same crossings with the same simulation version.

## 11. Meteor artistry

Start with a single meteor in a continuously looping preview. Hold its trajectory and seed steady while the creator edits its appearance. Save the design for use in a population from Milestone 10.

- Extend the [appearance](appearance.md), [composition](composition.md) and [fragmentation](fragmentation.md) tools with controls for the head, elemental emission, ionization, wake, fragment separation, terminal flashes and illumination.
- Draw curves for luminosity, color, fragmentation intensity, trail opacity, train expansion and flare behavior. Show which curves override a calculated result.
- Explore Earth grazers, cascading fragmentation, wind-distorted trains, bolides, reentry-like sequences and fictional multicolored meteors.

## 12. Living environments

Refine [Open Prairie and Mountain Valley](landscapes.md). Keep a clear, still sky available for observation and repeatable comparisons. Ambient audio remains deferred.

- **Atmosphere.** Explore slowly moving clouds, thin cirrus, localized haze, horizon scattering and changing light pollution. Study how clouds respond to moonlight and fireballs.
- **Landscape.** Build on [prairie grass motion](prairie-motion.md) with subtle tree movement, drifting mist, depth between mountain ridges and gradual lighting changes.
- **Optional sky phenomena.** Consider airglow, zodiacal light, aurora, noctilucent clouds, lunar halos and crepuscular or anticrepuscular rays individually.

## 13. Cinematography and capture

Use deterministic replay to compose a shot, refine it and capture it again. A first showcase could combine an entire night of Geminids into a single image with trails radiating from Gemini.

- **Photography.** Extend [single-flight exposures](exposure.md) to long exposures, simulated ISO and aperture, star trails, meteor composites, stacking and high-resolution stills.
- **Camera direction.** Save viewpoints, keyframe rotation and zoom, track celestial objects or meteors and compose time-lapses.
- **Export.** Render without interface elements at a chosen resolution, frame rate and orientation. Explore frame-by-frame image sequences and video export.

## 14. Fictional skies and worldbuilding

Let creators design the world beneath a shower as well as the shower itself. This longer-term direction builds on reusable shower definitions, meteor designs and environmental controls.

- Configure multiple moons, planetary rings, nearby planets, binary stars, custom star fields, galactic backgrounds, atmospheric colors and rotation periods.
- Explore high-altitude, orbital, lunar and other planetary viewpoints, including a view of a meteor stream from space.
- Stage planetary debris fields, comet fragmentation, global meteor storms, fictional alignments and ring-plane crossings.

## Other opportunities

These ideas can be considered independently of milestone order.

| Area                | Opportunity                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Mobile observation  | Add optional gyroscopic pointing alongside existing touch controls.                         |
| Observation planner | Compare sites, dates and times for a selected shower.                                       |
| Real-time sky       | Start an observation at the current time and the observer's chosen location.                |
| Observatory journal | Bookmark events and revisit the original sky and inspection settings.                       |
| Performance         | Use the [WebGPU evaluation](webgpu.md) to compare demanding scenes on consumer hardware.    |
| Public release      | See the [Gold MVP plan](gold/README.md) for onboarding, compatibility and Firebase Hosting. |
| Workspace design    | Make it easier to move between casual viewing, scientific investigation and creation.       |

## Choosing the next milestone

Three directions could reasonably come first after the hosted release. These are qualitative planning estimates.

| Direction               | Primary audience          | Visual impact | Creative freedom | Complexity    | Reuse of existing work |
| ----------------------- | ------------------------- | ------------- | ---------------- | ------------- | ---------------------- |
| A · Natural observation | Stargazers                | High          | Moderate         | Moderate      | Very high              |
| B · Shower creator      | Creators                  | High          | Very high        | High          | High                   |
| C · Astrophotography    | Photographers and artists | Very high     | High             | Moderate–high | Very high              |

**After release, consider natural observation first, then the shower creator.** Natural observation can improve both existing showers immediately. The creator would then let people watch their own showers under the same conditions. Astrophotography could move forward sooner if producing shareable images becomes the priority.
