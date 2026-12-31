# Emberwane feature backlog

[Product vision](product-vision.md) · [Approved realignment](product-realignment.md) · [Roadmap](roadmap.md#at-a-glance) · [Existing product scope](product-scope.md) · [Original proposals and research](history/feature-backlog.md)

Use this as a library of ideas. Start with the experience a person wants, check what already works, then ask whether the remaining gap warrants the cost. References such as 2.6 and 3.14 lead to the original proposals. They preserve the research without committing to every control described there.

| Label       | How to read it                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| Available   | Present in the local application. Hosted builds and research viewers have separate scopes.                            |
| Foundation  | R1–R3 delivered. The [retrospective](realignment-retrospective.md) records remaining questions.                       |
| Planned     | Intended for a future version. Timing and implementation details remain open.                                         |
| Research    | Under evaluation in an isolated study. The main application does not yet include it.                                  |
| Candidate   | A promising opportunity after the foundation. No start or order is assigned.                                          |
| Possibility | Keep for comparison when the need arises.                                                                             |
| Deferred    | An explicit pause remains in effect.                                                                                  |
| Historical  | An earlier proposal outside the current direction. The scope inventory records decisions about existing capabilities. |

[Places and time](#exploring-the-existing-sky) · [Discovery](#finding-an-opportunity) · [Meteors](#meteors-and-showers) · [Events](#celestial-events) · [Atmosphere](#atmosphere-and-landscape) · [Saving and capture](#remembering-an-observation) · [Earlier ideas](#ideas-outside-the-current-direction)

## Exploring the existing sky

**Foundation.** The [five visits](roadmap.md#completed--exploration-foundation) describe success. The [specification](product-realignment.md#scope-boundaries) sets the boundary. [R1](exploration-foundation.md) provides the Essentials rail, the daylight timeline and the initial location and activity data. [R2](natural-observation.md) adds the field guide, live adjustments and contextual replay. [R3](saved-observations.md) adds the current-time opening, saved views, a Gallery and one previous session.

| Intent                          | Available                                                                                                                                                                                              | What the foundation should make easier                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visit a familiar place          | [Local city search, curated sites and precise entry](guides/observation.md#move-through-time-and-change-location). Relocate at the same moment or local time.                                          | Check discovery with observers. A map remains a possibility.                                                                                                                           |
| Return to a particular evening  | Local and UTC clocks, daylight preview and reversible travel across 1900–2100. Go to now plays at 1×.                                                                                                  | Verify the experience of finding and returning to a favorite evening.                                                                                                                  |
| See what is happening naturally | The supported seasonal Geminids and Perseids follow the date. Quiet periods are valid.                                                                                                                 | Check quiet-sky guidance and the revised observing list with visitors.                                                                                                                 |
| Understand a brief event        | [Guided replay](natural-observation.md#which-crossing) preserves the original crossing, a received brightness curve, slow motion, framing, tracking and the radiant relationship.                      | Verify with observers how easily they distinguish Last meteor, Watch again and featured replay.                                                                                        |
| Personalize the view            | [Sky conditions](guides/observation.md#browse-the-live-sky), [aurora](aurora-controls.md), [clouds and clearings](cloud-integration.md#creative-controls), Open Sky, Open Prairie and Mountain Valley. | Refine the essential controls. Keep natural illumination by default with independent Sunlight and Moonlight overrides. Preserve the ability to change scenery and conditions directly. |
| Take a detour and return        | [Temporary examples](guides/observation.md#visit-the-perseids-and-come-back), [saved observations and private recovery](saved-observations.md#previous-session).                                       | Keep visits distinct from changing or saving a sky. Protect the original position and previous session. Preserve familiar navigation and direct object selection.                      |

### Live view

**Planned · Device sky pointing.** On a supported phone or tablet, the observer can opt in to using the device’s gyroscope and orientation sensors to aim Emberwane’s simulated view. Turn toward a patch of sky, tilt up toward the zenith and tap an object to identify it. The observer stays in one place. This carries forward the [mobile observation proposal](history/roadmap.md#other-opportunities).

**Example.** Choose your observing site and **Go to now**. Point the back of the phone toward the Moon to identify a nearby bright point. Then pause the sky or revisit Hale-Bopp in 1997 and look around the same way. “Live” describes how the view responds to your hand. The selected site, simulated time, playback and zoom remain under your control.

**Proposed behavior to validate**

- Offer pointing through the existing [Camera controls](guides/observation.md#look-around). Request motion or orientation access only after the observer opts in. Keep sensor readings on the device. Pointing needs neither a camera feed nor automatic location access.
- Use a reliable north reference when available. Gyroscope rotation alone cannot establish true north. If only relative orientation is available, explain that distinction and let the observer align the view with a known direction or object and realign if it drifts. See [W3C Device Orientation and Motion](https://www.w3.org/TR/orientation-event/).
- Keep pinch zoom and object selection available. Let the observer stop pointing and hold the current framing. Hand control back to manual aiming for deliberate camera moves such as **Frame** or **Reset view**, so sensor updates cannot undo them.
- If access is denied, readings stop or the device lacks support, preserve the last usable view and the existing touch, keyboard and numeric controls. Stop sampling when hidden or disabled. Save the resulting direction and zoom without recording sensor history or enabling pointing when someone opens a saved observation.

**What would establish readiness.** On physical devices, check alignment against a known object, drift, portrait and landscape rotation, crossing north, looking overhead, interruption and return to manual control. Verify that moving the device while paused changes only the view. Decide supported browsers and acceptable pointing accuracy from those trials.

## Finding an opportunity

**Implemented locally · [O1 and O1.1](observing-opportunities.md).** The original ten families cover local and worldwide views. [Lunar eclipses](lunar-eclipses.md#discovery-and-guided-observation) add a contact-based family. Compare a clearer opening with the original, revisit a stable night and explore stronger replays and lingering twilight. The [three historical comets](comet-observation.md#two-ways-to-visit-a-comet) retain their supported dates.

**Implemented locally · [O2 and O2.1](observing-opportunities.md#o2--unified-guide).** Explore, [Find](sky-navigation.md#identify-find-and-frame) and Sky connect to calculated opportunities. Preview a local time, visit a worldwide sky or ask for a surprise. Keep the route order across layout changes, recover hidden subjects and save the view separately before returning to the parked observation. Dated examples remain available under **Explore → Examples** and through Find.

**Possibilities.** Search past and future events, compare two sites, browse by phenomenon or revisit a bookmarked moment. Keep occurrence, visibility and convenience separate. A close approach in daylight may have a better observing window later. Extended dates beyond the supported range need their own evidence.

Earlier ideas · [2.7 Events and presets](history/feature-backlog.md#27-celestial-events-and-presets) · [3.19 Event discovery](history/feature-backlog.md#319-historical-and-future-event-discovery) · [3.11 Conjunctions](history/feature-backlog.md#311-conjunctions-and-alignments)

## Meteors and showers

**Foundation.** Let supported showers occur in season. Preserve faint crossings and quiet intervals. The [four adjustments](product-realignment.md#meteors-and-replay) are Activity, Brightness, Fireball frequency and Regenerate. Visibility, guides and restoring natural conditions stay separate. The [inventory](scope/meteors.md) covers the transition from technical controls to observation and replay.

| Opportunity                                   | Standing                                            | What would justify it                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sporadic meteors                              | Candidate                                           | Give a quiet night a chance of an unexpected crossing. An independently seeded background should preserve the named showers and their replay identities.                                                                                                                                                                                          |
| More seasonal coverage                        | Deferred · [8C–8E](milestone-8.md#deferred-presets) | Leonids, Alpha Capricornids and Eta Aquariids remain interesting for different seasons and speeds. Reopen each with appropriate observational support. A peak rate alone cannot predict local sightings.                                                                                                                                          |
| Natural overlap                               | Possibility                                         | When supported seasons overlap, identify the source of each meteor and preserve unrelated streams through a change. Multiple populations within a single shower already exist.                                                                                                                                                                    |
| Persistent trains during ordinary observation | Candidate                                           | Today a [short wake](appearance.md) and a [selected Thermal study](trains.md) serve different purposes. Look for a convincing remnant at ordinary scale and brightness, including when rewinding after the source has ended. [Measured vapor alone cannot predict visibility](train-validation.md). Keep wind and chemistry experiments separate. |
| Recover a missed crossing                     | Candidate                                           | Extend history only if current replay and in-view recall leave people unable to recover an event. Returning should restore the previous moment and framing.                                                                                                                                                                                       |
| Exceptional storms                            | Possibility                                         | A documented return or clearly identified inspired observation could justify dense bursts. Preserve ordinary annual behavior, account for overlap and check [playback limits](numerical-sky.md#timing-and-readiness).                                                                                                                             |
| Environmental flashes                         | Available for selected sources                      | [Applied events](authored-meteors.md#environmental-flashes-in-9d) and [eligible generated Thermal meteors in configured weather](cloud-integration.md#weather-and-ownership) can light terrain and clouds. Extending that coverage needs credible source light and a visible benefit.                                                             |

Earlier ideas · [2.6 Meteor simulation](history/feature-backlog.md#26-advanced-meteors-and-showers) · [3.14 Storms](history/feature-backlog.md#314-extreme-meteor-storms) · [3.15 Illumination](history/feature-backlog.md#315-meteor-and-fireball-illumination)

## Celestial events

| Experience and original proposal                                                   | Standing    | What matters to the observer                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [2.1 Lunar eclipses](history/feature-backlog.md#21-lunar-eclipses)                 | Available   | [Phase C.1](lunar-eclipses.md) adds discovery, local visibility, preview and guided playback to the natural Moon, lighting, readings and saved skies from Phase B.                                                             |
| [2.2 Solar eclipses](history/feature-backlog.md#22-solar-eclipses)                 | Possibility | Compare total, partial and annular views. Local apparent sizes and alignment must agree across search, sky and readings. Show changes in sunlight, horizon, stars and landscape. Detailed limb effects need separate evidence. |
| [3.9 Mercury and Venus transits](history/feature-backlog.md#39-planetary-transits) | Possibility | Resolve a foreground silhouette against the Sun at the chosen site. Distinguish real angular sizes from illustrative enlargement.                                                                                              |
| [3.10 Occultations](history/feature-backlog.md#310-celestial-occultations)         | Possibility | Existing disk masking gives a starting point. Reliable disappearance and reappearance times depend on consistent positions, ordering and limb geometry.                                                                        |
| [2.3 Historical comets](history/feature-backlog.md#23-comets)                      | Available   | NEOWISE, Hale-Bopp and McNaught are available in their supported windows. Revisit [overlap and catalog revisions](milestone-14-retrospective.md#what-remains-open) before adding apparitions. No new editor is needed.         |
| [2.8 Satellite passes](history/feature-backlog.md#28-artificial-satellites)        | Possibility | A dated pass could show a satellite fading into shadow. Check orbital data age, redistribution terms, local geometry and brightness uncertainty before offering predictions.                                                   |
| [3.12 Historical stellar events](history/feature-backlog.md#312-supernovae)        | Possibility | A carefully sourced supernova observation could show change across nights. Distinguish historical reports from an illustrative light curve and respect date coverage.                                                          |

## Atmosphere and landscape

**Available.** [Clear-sky optics](clear-sky.md), [one low cloud layer](cloud-integration.md), [auroral displays](aurora-controls.md) and [two landscapes](landscapes.md) already interact with observation. The [cloud studies](history/feature-backlog.md#24-clouds-and-atmospheric-weather) and [aurora studies](history/feature-backlog.md#25-aurora) retain comparisons beyond the ordinary controls. Let stable rendering rest until a visible problem or useful integration justifies revisiting it.

**Foundation.** [Open Sky](product-realignment.md#sky-and-environment) is the default alongside the two landscapes. Preserve cloud placement and clearings in the single low layer. High layers stay out of this cloud system. Keep geographic and creative aurora, expressive adjustments and regeneration. Select finer structural controls through visual review.

**Possibilities.** Each can be judged independently in the same sky.

- [3.1–3.5 Ice-crystal optics](history/feature-backlog.md#ice-crystal-optics) include sun dogs, moon dogs, solar and lunar halos, light pillars and circumzenithal arcs. Favor discoveries arising from suitable light and atmospheric conditions, with shared geometry where appropriate.
- [3.6 Airglow](history/feature-backlog.md#36-airglow) could add subtle structure while accounting for existing background light. [3.7 Zodiacal light](history/feature-backlog.md#37-zodiacal-light) belongs with Sun-relative viewing opportunities. [3.8 Noctilucent clouds](history/feature-backlog.md#38-noctilucent-clouds) need illumination appropriate to their height. Twilight rays are another possibility.
- [3.16 Directional light pollution](history/feature-backlog.md#316-advanced-light-pollution) and [3.17 transparency](history/feature-backlog.md#317-visibility-and-transparency) could change what is visible toward the horizon. Compare against current darkness and clarity presets. Judge subtle scintillation or adaptation at normal viewing scale.
- [3.21 Landscapes](history/feature-backlog.md#321-landscape-enhancements) could add silhouettes, atmospheric perspective or reflections where a surface supports them. Keep geography independent of illustrative scenery and observation stationary.
- [2.4 Weather](history/feature-backlog.md#24-clouds-and-atmospheric-weather) already moves and evolves within a chosen configuration. Autonomous changes in weather or [2.5 auroral activity](history/feature-backlog.md#25-aurora) would be optional. Preserve predictable observing conditions and reproducible playback.

## Remembering an observation

**Available.** [Save an observation](saved-observations.md) at the current view or frame a meteor with a three-second lead. Choose paused or playing, make an independent copy or update explicitly. The Gallery and manual Browse strip use local photographs of saved views. One previous session and older private studies stay separate from named observations and exported files. Check whether people can readily distinguish preview, open, update and resume.

**Possibilities.** A personal collection or observing journal could link back to a moment. [Capture](history/roadmap.md#17-cinematography-and-capture) could start with a clean still or a short recording. A time-lapse would need to explain how it represents brief meteors.

## Ideas outside the current direction

- **Historical.** [M11 shower creation](history/roadmap.md#11-meteor-shower-creator), [M12 design libraries and editable curves](history/roadmap.md#12-meteor-artistry-and-storms), [3.18 fictional event authoring](history/feature-backlog.md#318-custom-celestial-events) and [3.20 unrestricted controls](history/feature-backlog.md#320-expanded-sandbox-controls) remain references. The [approved retirements](product-scope.md#consumer-retirements-and-retained-outcomes) concern consumer workflows. Existing authored playback remains supported initially.
- **Historical.** Professional camera choreography, custom orbital mechanics and [M18 fictional worlds](history/roadmap.md#18-fictional-skies-and-worldbuilding) fall outside the present Earth-based observing experience.
- **Deferred.** [3.13 Fictional comet apparitions](history/feature-backlog.md#313-extreme-comet-apparitions) and ambient audio remain set aside. Reconsidering either requires a separate decision.

## Shared interactions

**Foundation.** Keep a [common Carbon rail or toolbar](product-realignment.md#one-predictable-carbon-interface), a familiar HUD, accessible Current View, optional auto-hide and a complete mobile observing experience with selective tools. The approved [session notification center](product-realignment.md#notification-center) keeps routine toasts off the sky. Retain local validation and immediate recovery for serious failures.

Use the [current architecture](architecture.md#ownership) and [2.9 interaction research](history/feature-backlog.md#29-unified-atmospheric-and-celestial-interactions) as needed. One clock and site should govern what is present. Terrain, transmission and background affect visibility. The camera controls framing. A display adjustment must leave scientific measurements intact.

Before advancing an idea, name a single observable result and a reason to stop. Identify the evidence, uncertainty, [data rights](../INSTALL-LICENSING.md#attribution-evidence), replay and save implications. Consider the cost to startup and ordinary playback, especially on constrained devices. Retain keyboard, touch, reduced motion and [nonvisual access](gold/accessibility.md). Evaluate [WebGPU](webgpu.md) or broader modernization only against an identified need.

Keep the [roadmap](roadmap.md) and the relevant entry in agreement when a decision changes. Record approved work and verification in its delivery record, with explicit distinctions between planned, in progress and completed work. A research result alone does not change feature availability.
