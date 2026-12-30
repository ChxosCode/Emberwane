# Emberwane · Approved product realignment

**Approved product scope · [R1–R3 complete](realignment-retrospective.md).** The title for the realigned experience is **Emberwane · Explore the Sky**. The [inventory](product-scope.md) records how these decisions apply to the local application at `7ae7f74`. The [observation guide](guides/observation.md) covers the current controls. The scope registers retain their pre-R1 baseline.

[Observation](#one-observation-two-ways-in) · [Meteors](#meteors-and-replay) · [Environment](#sky-and-environment) · [Saved observations](#saved-observations) · [Carbon interface](#one-predictable-carbon-interface) · [Notifications](#notification-center) · [Scope boundaries](#scope-boundaries)

> The landscape is the stage. The sky is yours to explore.

Emberwane is an immersive astronomical exploration simulator. Choose a place on Earth and a moment in time. Watch a quiet sky unfold, discover an extraordinary event, learn what made it visible and keep a view worth revisiting.

This specification applies the [product vision](product-vision.md) and supersedes earlier recommendations where they differ. Implementation strategy, visual proposals, storage transitions and [release decisions](roadmap.md#stewardship-and-release) remain separate. The approval covers product scope only.

## Who the experience serves

Design first for a curious observer with little astronomical knowledge. Give enthusiasts access to precise facts and let people who enjoy composing a scene shape its atmosphere. Resolve competing demands in this order.

1. **Explore and discover.** Give people reasons to visit different places and times.
2. **Observe and immerse.** A quiet sky with the controls hidden is a complete experience.
3. **Understand and learn.** Start with what caught someone’s attention, then offer measurements.
4. **Personalize.** Let people influence conditions through meaningful, reversible choices.
5. **Experiment.** Keep specialist science where it improves the sky, understanding or validation.

Someone should be able to experience and understand a supported observation without learning how it was built. Preserve useful science independently of its editors.

## One observation, two ways in

A visitor can ask **“What could I see from here?”** and choose a place and evening, or **“Where and when could I see this?”** and start from an object or event. Both routes lead to the same stationary view beneath the sky. A guided visit temporarily parks the original observation. Leaving restores its moment, camera, playback and work.

### Opening and movement

- Start in **Open Sky** at the current instant and the last explicitly confirmed place, falling back to Chicago. Offer **Resume previous session** separately. Keep the familiar Geminid crossing under **Explore → Watch Geminids** with its timing and framing. Respect the landscape of a saved or guided observation. This R3 opening supersedes the original curated default.
- Retain 360° horizontal rotation, horizon-to-zenith viewing, adjustable field of view, compass, drag, touch, keyboard and numeric camera alternatives. Preserve fullscreen where available.
- Selecting an object ordinarily leaves the camera still. Center, Frame and Follow are explicit where supported. Interrupt a move, restore prior framing or reset the view without rewinding.
- Keep the sky running beyond the viewport. Turning around and rewinding must recover the same supported event under the same conditions.

### Place and time

| Decision        | Expected behavior                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Place           | Search recognizable locations, browse curated destinations or enter coordinates and elevation precisely. Scenery and observing conditions remain independent of geography.                                                  |
| Local clock     | Show local civil date, time and zone first. Keep UTC precise and authoritative. Explain repeated or missing civil times, historical uncertainty and limits of coverage.                                                     |
| Same moment     | Default when relocating. Keep the UTC instant and show the new local time.                                                                                                                                                  |
| Same local time | Keep the local calendar date and wall-clock reading. Resolve a new UTC instant in the destination zone.                                                                                                                     |
| Navigation      | Move directly forward and backward throughout the supported astronomical range, including before the original start. Offer useful stepping scales and a return to the present. Routine travel should not require a restart. |
| Continuity      | Keep simulation anchors distinct from the displayed clock. Seeking must not reschedule a relative meteor or reset moving clouds. Keep local camera angles and zoom unless the visitor asks to reframe.                      |
| Acceleration    | Preserve event history and normal-speed replay. Explain any transient presentation limits. The technique for displaying sub-frame events at extreme speeds remains open.                                                    |

The [current UTC editor](astronomy.md#time-and-earth-rotation) supports 1900–2100. An individual dataset can cover a shorter interval. Start with search and precise entry. A geographic map can follow when it helps a specific journey.

### Discovery and identification

- **Sky** describes the current circumstances, visible subjects, supported activity and live environmental adjustments. A quiet night deserves useful information of its own.
- **Explore** offers interesting places, times, guided observations and supported phenomena. Preserve observational demonstrations, consolidate repeated inspection routes and separate technical comparisons. Remove the fictional demo from ordinary navigation. Its technical entry point can be evaluated separately.
- **Find** brings together objects, events, locations and controls. Distinguish information, temporary visits and changes to the current sky before activation. Searching must not silently enable a layer or replace the observation.
- **Identify** by selection or the center reticle. Explain the subject, visibility, meaningful facts and possible actions, with precision on request. Distinguish offscreen, below the horizon, behind terrain, cloud-obscured, faint, disabled and outside supported dates. Retain constellation, name and radiant guides. A visible comet tail can still be interesting after the head sets.
- **Current View** gives a concise, accessible interpretation of the displayed moment from simulation data. Keep the capture time, position, orientation, subject and conditions together. Refresh explicitly while ordinary playback can continue.

[Observation decisions O01–O26](scope/observation.md) · [Disposition of all 17 visits](scope/observation.md#all-17-guided-destinations)

## Scientific promise

Represent what someone could reasonably have witnessed under the selected conditions. Distinguish calculated positions and timing, simulated populations, illustrative detail and intentional changes. Reserve claims about particular historical events for evidence that supports them. A real date does not establish the weather or an individual streak on that date.

Start with favorable conditions and natural illumination. Respect atmospheric loss, relative brightness, the horizon and quiet intervals. Let people discover activity without forced crossings, unsolicited camera movement or routine event notices. A change to physical conditions should propagate to the phenomena it affects. A presentation adjustment should leave scientific readings intact.

## Meteors and replay

Supported showers occur naturally in season. Let people visit a suitable date when a shower is inactive. Preserve activity curves, radiant geometry, variation, coloration, breakup, wake, physical illumination and stable event identity. Use appropriate validated models internally. Do not silently substitute another solver when replaying a witnessed event.

| Ordinary adjustment | Meaning                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| Activity            | Influence frequency within an active shower.                                                   |
| Brightness          | Adjust visual prominence without changing physical magnitude.                                  |
| Fireball frequency  | Influence the occurrence of exceptional events and allow their modeled consequences.           |
| Regenerate          | Produce a different reproducible population while leaving weather and aurora randomness alone. |

Keep restoration of natural settings, meteor visibility and observational guides distinct from these four adjustments. Automate minimum mass, population, seed handling and material choices. No manual fireball trigger is required.

**Flight becomes contextual meteor identification and replay (Option B).** Keep direct selection, featured replay, recent in-view recall and useful event finding. Preserve slow motion, loop, scrubbing, precise stepping, centering, tracking, trajectory, radiant relationship, visible fragmentation and a brightness curve integrated into playback with accessible readings. Lead with origin, brightness at the site, speed, altitude, duration and breakup. Offer range, mass estimates, geometry, constellation and parent where supported.

Remove the prominent simulated Seen/Missed verdict. Keep camera history distinct from simulated detections. Separate solver and material choices, physical trials, chemistry, spectral editing, exposure comparisons, arbitrary scientific plots, probes, surface measurements and statistical instrumentation from ordinary use.

Retire the dedicated **Train** and **Observer Recovery** consumer editors. Preserve useful calculations and evidence selectively. A naturally drifting train with a connection to its source remains a later observational opportunity. Physiological adaptation is outside this foundation. Graphics and session recovery remain essential.

[Meteor decisions M01–M40](scope/meteors.md)

## Sky and environment

- **Open Sky** is the working name for the new default. No panorama, foreground geometry, vegetation or artificial silhouette obscures the sky. Retain Earth’s physical horizon, atmosphere, clouds, aurora and flashes. An intentional empty foreground is distinct from a failed landscape load. Keep Open Prairie and Mountain Valley, their masks, lighting, motion and fallback behavior.
- **Astronomy.** Preserve stars, Natural and Detailed presentation, twinkling, the Milky Way, Sun, Moon, planets and the three historical comets. Let stable systems rest within their documented limits.
- **Air and light.** Favor understandable clarity and light pollution settings. Keep **both Sunlight and Moonlight independently switchable**. Default both to natural behavior, make overrides recognizable and restore them easily. Keep actual astronomical circumstances distinct from a lighting comparison.
- **Clouds.** Keep the single low Evolved layer, bounded weather presets, coverage, size, development, wind, regeneration, direct cloud and clearing placement, drift, strength, management and undo. Simplify seed entry and diagnostics. Do not reintroduce a high layer into this system. A distinct phenomenon such as noctilucent clouds can be considered separately.
- **Aurora.** Retain presets, geographic and creative placement, Find, activity, coverage, brightness, movement, color, selected structure, regeneration and reset. Simplify geometry and motion controls, separate direct emission mixing and retain the science behind background and terrain light. Choose the exact structural controls through visual comparison.
- **Graphics and motion.** Preserve local motion and accessibility choices. Move toward coordinated quality profiles with optional individual overrides when performance evidence supports the choices. Keep quality local, preserve graceful fallback and avoid unexpected visible quality changes.

[Environment decisions E01–E31](scope/environment.md)

## Saved observations

Use **Observation** in the consumer experience. Internal formats and identifiers can retain their existing terminology. [R3](saved-observations.md) uses N · Direct with M photographic labels. Review a saved view before opening it and step through the Browse strip manually. Keep the selected position on return to Library until browsing ends.

- **Save a snapshot.** Capture the intended instant, site, camera, zoom, landscape, conditions, relevant presentation, procedural identities and playback preferences. Open paused by default with optional autoplay. Keep a way to frame a brief discovery so the visitor can witness it again. Distinguish that intent from saving the current instant.
- **Explore freely.** A named snapshot changes only through an explicit update. Offer Save as new, Update, Rename, Duplicate, Delete, Open, Import and Export. Keep useful preview and visibility guidance. Retire the dedicated Opening editor and event choreography timeline.
- **Resume one previous session.** Keep one private, best-effort record of the last ordinary session, separate from named snapshots. A guided detour should not displace it. Preserve safe handling of interrupted writes, competing tabs, quota failures and potential loss. Do not resume automatically on startup.
- **End consumer authoring of individual meteors.** Remove creation, experiment application, replacement, duplication, naming, timing, relocation and collection management. Initially retain playback, identification, replay and sharing of compatible authored observations, including curated sequences. Keep internal authoring only where useful.
- **Share deliberately.** Use portable, locally validated files and independent recipient copies. Review the version, exact coordinates and possible location clues in meteor sources, placements and creative aurora anchors. Exclude private work and device settings. A failed import must preserve the active observation.
- **Protect compatibility selectively.** Allow compatible rendering improvements. Protect saved intent, explicit layer choices, event identities and schedules. A simpler phone interface must preserve compatible values it cannot edit. Decide how to handle earlier private studies and unsupported versions before changing their readers. Never silently discard content or publish a draft.

[Saved-work decisions S01–S32](scope/saved-work.md) · [Four positions in the current system](scope/saved-work.md#the-four-positions)

## One predictable Carbon interface

**Emberwane · Explore the Sky** is the approved consumer title. Reflect the identity in the browser, accessible application name, introductory help and public descriptions. Keep the view free of permanent branding.

Use a common rail or toolbar for most actions. Organize Observation, Explore, Sky, Find, Library and Settings around intent. Keep the surrounding navigation, time, playback, orientation and zoom familiar when contextual content changes. Direct selection and shortcuts lead to the same tools. Preserve Carbon Neutral’s open viewport, restrained palette, compact typography and visible focus. Exact placement, icons and responsive arrangements remain design decisions.

| Interaction                                                                            | Clock and return                                                                                                                          |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Sky, Find, Help, persistent object details, Current View and ordinary live adjustments | Leave the clock alone. A captured reading remains fixed until refreshed.                                                                  |
| Explore, Library, precise site or time entry, numeric Camera and cloud placement       | Temporarily hold the displayed moment. Release only the relevant hold and respect a deliberate pause.                                     |
| Meteor inspection or guided visit                                                      | Pause at the relevant crossing or park the original observation for a visit. Provide a clear way back.                                    |
| Hidden tab, graphics interruption or incomplete replacement                            | Protect the last coherent state. Resume prior playback only after other holds have cleared. Never present one date’s result as another’s. |

Manual hiding remains available. **Automatic hiding is opt-in and off by default.** Protect focus, active input, open editors and important interruptions. Retain keyboard, pointer and touch ways back.

### Mobile and accessibility

Desktop provides the fullest consumer tools. Adapt tablets and compact layouts to available space and input. Phones retain complete observation, time and place, discovery, identification, meteor replay, presets, essential adjustments, save, open, share and recovery. Fine controls, expanded readings and advanced graphics options may differ. Avoid simultaneous panels where space is scarce.

Keep every offered action accessible. Preserve keyboard alternatives, shortcut opt-out, native editing, browser magnification, reflow, readable focus, reduced motion, nonvisual descriptions and precise chart readings. Zooming or rotating must not strand someone mid-task or erase state.

### Notification center

**Use a lightweight, unified notification center. No routine floating toasts.** Give it an unobtrusive launcher and a chronological history for the current session. Group repeats, distinguish information, warnings and failures, and indicate unread or unresolved items. Offer recovery actions, individual dismissal and a way to clear read messages. A dismissed warning must leave any necessary recovery action available.

| Situation                                                                  | Feedback                                                                                                                                                                |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct adjustments, validation and reset                                   | Show the state or error beside the control. Keep these out of history by default.                                                                                       |
| Routine completed actions, such as a save or import                        | Acknowledge locally and record a quiet confirmation in the center.                                                                                                      |
| Recoverable problem, such as fallback quality or failed session protection | Record the warning with a subtle indicator and a way to act. Leave consequential failures visible at the affected action, especially unsaved work.                      |
| A decision or failure that prevents safe continuation                      | Interrupt immediately with a safe way back or recovery action. A destructive confirmation belongs at the decision point. Never require opening history to protect work. |

Keep astronomical discoveries in Sky, Explore and contextual information. Omit notification sounds, push delivery and permanent message storage.

[Shared decisions X01–X26](scope/shared.md)

## Engineering and evidence

Keep the client-side, account-free foundation with strict TypeScript, Vue 3, Vite, Three.js, WebGL 2, GLSL, local resources, workers and deterministic simulation. Separate presentation from scientific behavior. Reuse the observation’s clock, site and environmental state. Maintain responsive navigation, bounded resource use, validation, retries, cancellation, truthful loading states and graphics recovery.

Organize Help around using Emberwane and understanding the sky. Consolidate consumer instructions with the experiences they serve. Preserve scientific references, limitations, credits and attribution. Keep verification that protects science, replay, compatibility, access and performance. Maintain research tools selectively while they answer active questions. Preserve significant historical evidence without committing to maintain every prototype.

Match verification to risk. An approved retirement can change an interaction test. Underlying scientific and data-protection guarantees still deserve coverage. Judge improvements in representative skies and retain the [known evidence limits](roadmap.md#stewardship-and-release).

## Scope boundaries

The foundation succeeds when the [five observing journeys](roadmap.md#completed--exploration-foundation) work together with the existing astronomical content and the new unobstructed default. The [inventory](product-scope.md#approved-additions) connects new outcomes to current capabilities.

**Outside this foundation** are new shower and comet catalogs, simultaneous streams, sporadics and advanced persistent trains, eclipses and other new astronomical or atmospheric phenomena, autonomous weather, additional scenery beyond Open Sky, a full map or globe, exhaustive event calendar, gyroscopic input, photography or video production, a standalone scientific laboratory, WebGPU migration, a new UI framework, ambient audio, accounts, backend infrastructure and deployment.

**R1 delivery.** The observation shell uses the Essentials rail and daylight timeline. Open Sky, seasonal activity, local city search, free temporal travel and session feedback are integrated. [Implementation notes](exploration-foundation.md) cover data, compatibility and verification. [R2 delivery](natural-observation.md) covers M · Guided, identification, meteor replay, population adjustments and simplified environmental controls. [R3 delivery](saved-observations.md) covers the current-time opening, snapshots, the Gallery, browsing, private recovery and sharing.

**Still open** are high-speed transient presentation, detailed motion and control ranges, evaluation of the integrated experience with observers, the research tools worth maintaining and the fate of development-only routes. The [backlog](feature-backlog.md) keeps future opportunities separate from these decisions.
