# Emberwane product vision

**Emberwane is an immersive astronomical exploration simulator.** Choose a place on Earth and a moment in time. Look up, discover what is happening and make the observation your own.

> The landscape is the stage. The sky is yours to explore.

The [approved product realignment](product-realignment.md) applies these principles to the [delivered experience](realignment-retrospective.md). The [inventory](product-scope.md) compares the earlier product with the approved scope. See the [observation guide](guides/observation.md) for the current application, the [roadmap](roadmap.md) for priorities and the [backlog](feature-backlog.md) for opportunities.

## What makes a sky worth visiting?

Over Duluth in July 2020, NEOWISE sinks toward the horizon. Less light from the comet reaches the observer, yet its plume becomes easier to see as twilight fades. Someone can watch that happen, select the comet to find out why, or simply enjoy the view. The [twilight comparison](comet-visibility.md#observe-twilight) records the science behind that moment.

That is the kind of experience Emberwane should make easy to find. A quiet evening with the controls hidden is equally complete.

> The sky should reward curiosity without demanding expertise.

### Who comes first

Design first for a curious observer who may know very little astronomy. An enthusiast should be able to ask for precise measurements. Someone who loves the atmosphere of a scene should be able to shape it and save it. Specialist experiments earn their place when they help people understand or improve the simulation.

When goals compete, use this order.

1. **Explore and discover.** Give people reasons to visit different places and times, including moments they would never have known to look for.
2. **Observe and immerse.** Let them stay beneath a convincing, continuously evolving sky without having to operate the interface.
3. **Understand and learn.** Begin with what caught their attention. Offer a short explanation, then measurements and their limits on request.
4. **Personalize.** Let people adjust the conditions that matter to them, restore natural settings and revisit or share a favorite observation.
5. **Experiment.** Preserve useful scientific investigation selectively. A phenomenon can succeed without an editor or a dedicated workspace.

### Two ways into the same sky

| Starting question                    | What the observer should be able to do                                                                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **What could I see from here?**      | Choose a place and a local date and time, understand the time zone, and look around. Keep precise coordinates and UTC available. A night without an active shower is a valid destination.           |
| **Where and when could I see this?** | Start with an object or event. Discover suitable circumstances, visit an example temporarily or review a suggested time at the chosen site. Return to the original observation without losing work. |

Both journeys lead to the same ground-level view. Changing the observing site changes the astronomical circumstances. Choosing an illustrative landscape changes the foreground and what the horizon hides. A mountain valley can frame a historic sky without claiming to reproduce the terrain of that site.

## What a date and place promise

Emberwane represents **what someone could reasonably have seen under the selected conditions**, within the limits of the supported dates, catalogs and models. Reserve claims about what actually occurred for documented events. Explain uncertainty where it affects a conclusion.

| Basis                    | What to trust and what to explain                                                                                                                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Astronomical calculation | Prioritize position, timing, orientation and geometry at the observing site. Check them against independent references. State [known limits](milestone-14-retrospective.md#what-remains-open) when reporting precision.                               |
| Scientific simulation    | Model relationships and natural variation. A shower can follow a measured activity profile while each individual meteor is one reproducible possibility. A simulated detection describes a model observer, never what the visitor personally noticed. |
| Visual approximation     | Use evidence to guide details such as comet dust, auroral folds and cloud structure. Distinguish an illustration from a measured historical appearance.                                                                                               |
| Deliberate customization | Identify what the visitor changed and make it reversible. An increase in meteor activity changes the population. A display gain leaves measured brightness alone.                                                                                     |

These can coexist in a single view. A documented comet can appear behind simulated clouds beside a generated meteor. Show the distinction when someone inspects the object or changes a setting. Keep the sky free of permanent explanatory overlays.

### Let the sky unfold

- **Start with favorable conditions.** Use Open Sky for an unobstructed default view within Earth’s atmosphere. Favor clear air, low light pollution and natural illumination. Keep independent Sunlight and Moonlight overrides explicit and reversible. An object below the physical horizon stays there.
- **Let supported events occur naturally.** Place and time determine what is present. Conditions and viewing direction determine what can be seen. Offer help finding an opportunity without silently changing the requested date, steering the camera or announcing every crossing.
- **Preserve surprise and quiet.** Let rare events be rare. Never fill a lull with an extra meteor to hold attention. Favor effects that emerge from appropriate conditions. Independently evolving weather remains an optional possibility.
- **Keep the whole sky continuous.** Events proceed behind the observer. Turning around and rewinding should reveal the same event under the same settings. Preserve this relationship across playback rates, direct time changes and compatible saved observations.

## Where the controls belong

**The user chooses the conditions. The sky unfolds.** A useful control expresses an intention someone can recognize in the sky. Let people clear a gap in the clouds, darken the surroundings or choose an auroral display. Calculate the transmission, contrast and effect on the landscape for them.

Prefer direct interaction and well-chosen presets. A control earns its place when the observer can anticipate its effect, perceive the result and reverse the choice. Keep physical changes distinct from presentation. A cloud can dim a star at the observer. A display adjustment should leave that star’s reported magnitude intact.

### Meteors as a test of the principle

The intended experience lets supported showers become active in season without requiring a selection. A visitor seeking an inactive shower can explore a suitable date. Keep natural behavior as the default and limit ordinary meteor customization to four choices.

| Choice             | Intention                                                                   |
| ------------------ | --------------------------------------------------------------------------- |
| Activity           | See more or fewer meteors during an active shower.                          |
| Brightness         | Make streaks easier to see without changing physical readings.              |
| Fireball frequency | Influence how often exceptional events occur.                               |
| Regenerate         | Experience another reproducible population without entering a numeric seed. |

Let the simulation handle radiant, velocity, material, color, breakup and any resulting wake or train. Preserve the joy of catching a brief event, replaying it slowly and learning where it came from. A drifting train can be worth watching without requiring anyone to understand atmospheric chemistry.

**Current implementation.** The [daylight timeline and place search](guides/observation.md#move-through-time-and-change-location) use local time and UTC. [Guided](natural-observation.md) combines seasonal observation, star identification, meteor replay and reversible adjustments. [R3](saved-observations.md) opens the sky at the current time at the last confirmed site or Chicago. Visitors can keep a moment, frame a meteor, browse their saved views or resume their previous session. Older private studies retain their instruments.

### Protect the observation

Keep the [Carbon Neutral](carbon-neutral.md) visual language. Use a familiar rail or toolbar, direct selection and a consistent view of the sky. Protect keyboard, touch and nonvisual access. Phones should offer complete observation with selective editing, preserving compatible settings even when their controls are unavailable.

Let people save a moment without constructing a sequence. Distinguish an explicit snapshot, the current observation and a temporary visit. Keep the previous personal session private. Protect existing observations, authored content and unfinished work through any transition.

## How to decide what belongs

Start with one experience someone can describe. Ask what they will notice, discover or understand, what must be accurate for that experience to hold up, and what the simulation can decide for them. Consider the cost to an ordinary observer, including startup, frame pacing, attention and the effort of returning to a moment.

**Simplify comprehensively.** Evaluate the phenomenon, calculation and interface separately. Preserve what serves observation. Simplify interactions. Keep useful specialist tools in research where appropriate. Consider retiring capabilities that no longer justify their ongoing cost. Any removal needs an explicit decision and a way to protect existing work.

**Establish the essentials first.** Use the skies already available to judge whether people can choose a place and time, discover a subject, personalize the view and return to it. Let concrete observing needs guide shared engineering. Keep precision research, professional forecasting, general-purpose editing, landscape traversal and spaceflight outside the core product.

**Know when to stop.** A feature can rest once it delivers its intended experience credibly, accessibly and responsively in the ordinary sky. Match research and verification to uncertainty and risk. Revisit a settled system for a demonstrated discrepancy, usability or performance problem, new integration need or substantial opportunity. Modernize several systems together when they share a clear benefit.

**Keep the future flexible.** Preserve completed milestones, scientific references and verification limits. Treat earlier proposals as ideas to reconsider. Give near-term decisions more detail than distant possibilities. Product direction, a tester deployment and [production release readiness](gold/README.md) each require their own evidence and decision.
