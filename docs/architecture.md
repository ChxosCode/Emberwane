# Architecture decisions

This guide describes the systems in use. The [feature backlog](feature-backlog.md#shared-interactions) records possible extensions to time, visibility and lighting for future phenomena.

## A queryable sky

The demo's contract is `sampleMeteors(seconds, seed?)`. It returns the active events in the entire sky. Each sample carries a stable event ID, two observer-relative 3D points, relative intensity and normalized flight progress. The caller can sample any time directly.

The sky map uses a separate pure function, `observeAt({ epochUtcMs, site }, elapsedSeconds)`. This provides astronomical geometry for a specific instant and location. Both views share the same camera, playback and rendering controls. The optional [Geminid entry layer](arrivals.md) adds calibrated physical crossings. The [flight layer](flight-rendering.md) derives time, position, photometry and projected trails from those same crossings. The demo retains its fictional flights. See [astronomical conventions and validation](astronomy.md).

```ts
import { sampleMeteors } from './src/simulation'

const opening = sampleMeteors(0)
const behind = opening.filter(({ head }) => head.z > 0)
```

The observer sits at the origin. East is +X, up is +Y and north is −Z. Azimuth increases clockwise from north. Altitude goes from 0° at the horizon to 90° at the zenith. All distances are in arbitrary scene units for this demo. Parallel lines of flight point away from a common radiant 30° above the east horizon. The perspective camera produces the apparent convergence.

## Ownership

| Module                                                     | Responsibility                                                                                                                                |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [Astronomy](../src/astronomy/observation.ts)               | Calculate UTC and TT, observer frames, solar longitude, radiant, atmospheric geometry and sky orientation outside the renderer.               |
| [Atmosphere](../src/simulation/atmosphere/index.ts)        | Supply atmospheric mass density at the meteoroid using a standard or exponential profile.                                                     |
| [Physics](../src/simulation/physics/index.ts)              | Integrate a single 2B arrival using either classical or thermal ablation in SI units.                                                         |
| [Photometry](../src/simulation/photometry/index.ts)        | Convert instantaneous mechanical loss into optical power and 100 km absolute magnitudes and extract light-curve milestones.                   |
| [Emission](../src/simulation/emission/index.ts)            | Calculate relative spectral intensity and linear color per component, preserving broadband photometry.                                        |
| [Perception](../src/simulation/perception/index.ts)        | Compile fixed-gaze incident exposure and sensitivity loss, query arbitrary UTC and evaluate local star thresholds independently of rendering. |
| [Surfaces](../src/simulation/surfaces/index.ts)            | Project scattered light, retain visible direct beams and calculate illumination and diffuse reflection on an oriented reference plane.        |
| [Illumination](../src/simulation/illumination/index.ts)    | Compute V-equivalent direct illuminance and directional single scattering from one selected Thermal history.                                  |
| [Trains](../src/simulation/trains/index.ts)                | Compile one atmospheric deposition record, sample transport and light at any UTC, and measure the sky distribution.                           |
| [Appearance](../src/simulation/appearance/index.ts)        | Define the virtual shutter, optical profile and quantitative diagnostics independently of Vue and WebGL.                                      |
| [Composition](../src/simulation/composition/index.ts)      | Partition a selected Thermal flight’s existing mass and evaporation histories and transfer surviving elements to each descendant.             |
| [Flights](../src/simulation/flights/model.ts)              | Build and sample empirical trajectories and intrinsic light curves. The observer and exposure modules calculate received light.               |
| [Environment](../src/simulation/visibility/environment.ts) | Combine the local Moon, solar illumination and site conditions to compute a directional sky and stellar limits.                               |
| [Sightings](../src/simulation/visibility/sightings.ts)     | Score one physical flight once, with distinct maxima for received light, contrast and contrast within the observer's field.                   |
| [Arrivals](../src/simulation/arrivals/index.ts)            | Generate seeded physical entries from absolute UTC, solar longitude and versioned population profiles.                                        |
| [Simulation](../src/simulation/index.ts)                   | Pure TypeScript. Given time and seed, generate the same samples without a DOM, camera, wall clock, Vue or Three.js.                           |
| [Playback](../src/observer/playback.ts)                    | Convert a monotonic timestamp in milliseconds to elapsed simulation seconds. Preserve fractional time across pause, seek and rate changes.    |
| [Observer](../src/observer/useObserver.ts)                 | Connect Vue controls to the clock, schedule frames, handle camera changes and release resources on unmount.                                   |
| [Renderer](../src/renderer/renderer.ts)                    | Project a view and draw the supplied samples. No scheduling of events or choices about their visibility in the simulation.                    |
| [App](../src/App.vue)                                      | Own the browser UI, fullscreen state, help, shortcuts and input bindings.                                                                     |

## Replay without a history buffer

The demo divides time into half-second slots. Each slot has an integer ID and its own seeded pseudorandom stream. A flight lasts at most three seconds. Sampling inspects the current slot and six preceding slots, regardless of elapsed time. This keeps work bounded and lets a rewind regenerate a meteor even if its original flight occurred between rendered frames.

The fictional demo seed is `374740`. The opening event for this seed is deliberately framed at peak brightness. The clock starts partway through the schedule, so negative slot IDs are valid. The engine computes positions analytically from event age. Changing playback speed or skipping frames cannot consume extra random numbers. The elapsed display rounds down to whole seconds, while the renderer receives fractional time.

The seeded output is reproducible for this implementation. Save a generator version alongside seed and configuration before introducing durable replays. An all-sky population of long-lived trains would require a correspondingly longer lookup window or an index of still-visible events.

## Rendering and performance

1. The renderer unprojects screen coordinates into world directions. A GLSL shader builds the gradient and atmospheric glow. The fictional band uses seeded noise. The demo uses a hemisphere of 82,000 seeded stars. Sky Map rotates [8,870 catalog stars](catalog.md) and orients the [survey background](milky-way.md) to the Galactic plane. The synthetic points are exclusive to the demo.
2. A render target caches the diffuse sky. [Celestial motion](../src/renderer/celestialMotion.ts) interpolates the catalog rotation from absolute UTC at each rendered frame. Flight geometry and exposure use fractional UTC milliseconds on every frame. The drawing buffer is capped at two device pixels per CSS pixel and five million pixels in total.
3. Sky Map batches [luminous samples](flight-rendering.md) from across the geometric horizon. In the demo Three.js projects each event's endpoints. The vertex shader clips behind-camera segments and expands visible paths into thin strips. The fragment shader draws the luminous head, tapered trail and illustrative sparks. The renderer reuses strips across frames.
4. A transparent panorama occludes the lower sky. Mountain Valley and Open Prairie each cover one full turn. The terrain scale and sky colors are artistic choices. The [tiered landscapes and independent masks](panorama-production.md) and [icon](../public/emberwane.png) are local assets. All stars and meteor motion are rendered in code.

Paused playback draws only when input or viewport changes require it. Visible playback uses elapsed time. A hidden page holds the last presented instant until it becomes visible again. The demo clock is suspended while the sky map is active. Returning restores its view, time, speed and play state.

WebGL 2 is the baseline. See [the WebGPU decision](webgpu.md) for migration criteria and benchmark design.

## Visibility and replay

The [optics model](optics.md) evaluates the background in physical units. The sky panel replaces its conditions object when inputs change. Existing arrivals, UTC, flight selection and exposure history remain intact. The [display](sky-rendering.md) uses two lookup textures for the broad sky and extinction, with analytical disk geometry and direct atmospheric attenuation in the CPU exposure integrator. The interactive camera has no effect on simulated sightings.

The [reference observer](sightings.md) uses its own seed. Selection depends on the complete flight, including portions behind the camera. The study uses a level horizon. In the app, [terrain](../src/observer/terrain.ts) mirrors the panorama shader's azimuth repeat and elevation mapping in local sky coordinates. The canonical mask is extracted once per landscape load. A nearest texel with at least half coverage blocks the light. Display filtering can differ near individual branches. Both landscapes are illustrative at every site.

The [sky service](../src/observer/skyService.ts) owns a lazy [worker](../src/observer/visibility.worker.ts) for the site, shower seed, terrain, selected sky model and material profile. It receives one copy of the terrain mask. Empirical playback stays analytical. Numerical playback, local brightness ranking and all-sky reports share a compact trajectory cache. The [timeline controller](../src/observer/useSkyReport.ts) cancels superseded queries, reports progress and visits up to ten adjacent minutes. A change of model, material profile or population retires the original worker. Numerical time navigation above 1× suspends flights and statistics. Empirical playback continues at all speeds and suspends reports above 60×.

## Numerical atmospheric entry

The [3A solver](entry.md) consumes the immutable 120 km incident state and preserves its ID. It solves distance, speed and mass in elapsed seconds with a fixed Earth-frame direction. It keeps only the initial and terminal states by default. A diagnostic callback can inspect every accepted step. The solver reads a [density profile](atmosphere.md) along the path and is independent of Vue, Three.js, the observer, rendering speed and the astronomical clock after entry.

The [3B solver](thermal.md) shares drag, geometry and the [propagation loop](../src/simulation/physics/propagate.ts). A thermal step evaluates temperature-dependent mass loss in place of the classical equation. The optional two-region calculation tracks the cooler interior separately. [Photometry](photometry.md) consumes the step's mechanical powers without changing the physical evolution. The offline [comparison with measured Geminids](observed-thermal.md) uses separate trajectory and brightness records. The observation archive is used only by offline benchmarks and tests.

## Selected-flight inspection

The [inspection workspace](inspection.md) parks the observation and retains one shared fractional UTC across all [solutions](solutions.md). The [physics worker](../src/observer/physics.worker.ts) prepares transferable numerical trajectories. Its [controller](../src/observer/useSolutions.ts) caches up to 16 original numerical solutions with a 16 MiB total knot-buffer budget. The current selection and worker scratch space are additional. Requests are coalesced by model. Serial numbers, entry identity and worker ownership isolate superseded results. Trial edits are debounced by 65 ms and kept outside the original cache.

The [observer and exposure adapters](observer-solutions.md) replace only the selected event in the rendering batch. The background arrival generator, sky model and all-sky report stay fixed while comparing a single meteor. The shared comparison window starts at the shell crossing and ends after the last model's 180 ms wake. The [plot](../src/components/FlightPlot.vue) redraws its sampled curves on domain, model, metric, size or optical changes. A moving cursor reads the cached trajectories directly. The sky uses an offset perspective projection to frame the region above the controls. The panorama shader inverts the same offset for backgrounds and terrain.

## Numerical observation

[Milestone 3D](numerical-sky.md) adds a site-wide numerical sky independent of the camera. [Conservative discovery](numerical-region.md) works from incoming particles and geometric, drag and speed bounds. [Compact solutions](numerical-motion.md) share the same interpolation as inspection. The [population cache](../src/simulation/flights/numericalSky.ts) and generators run in TypeScript with no DOM, Vue or Three.js dependencies. The [worker scheduler](../src/observer/visibility.worker.ts) services exposures ahead of rankings and reports. A [rolling buffer](../src/observer/skyBuffer.ts) on the main thread holds recent and upcoming trajectories for rendering, hit testing and replay. The clock stops at an unprepared UTC and resumes from the same instant. Reports assign each entry to its own model's peak minute and evaluate the full flight once.

## Material assignment and calibration

Milestone 3E keeps the 2B entry generator intact. [Material profiles](materials.md) resolve separately from entry ID, sampler version and draw index. The incoming mass, motion and observer draw are shared across all profiles. Revision changes invalidate physical solutions without perturbing the original random percentiles. The [numerical discovery bound](numerical-region.md), [compact sky solution](numerical-motion.md), [diagnostic trace](solutions.md) and experiment initialization all use the same material assignment.

The sky worker owns one fixed recipe per profile in the current bundle. Changing profile retires the worker and resets coverage, local ranking, recent hits and the all-sky report. Full diagnostics key the cache by entry ID, versioned profile key, model, shell and photometric options. The inspector can reuse the previous profile's results after switching back. Experimental overrides affect only the selected flight. The [population study](material-study.md) separates variation in material assignment from variation in incoming particles. [Observation comparisons](calibration.md) withhold scores for missing measurements.

## 3F branching thermal events

One arrival owns one [flight system](fragmentation-solutions.md). The parent and descendants use the same elapsed clock, line of flight and inherited velocity at transfer. Each physical segment maintains its own accepted RK4 history. [Mass and energy accounting](fragmentation-physics.md) distinguishes loss by evaporation from redistribution into solids. Group multiplicities represent equivalent particles and enter both aggregate light and the energy budget.

The [selection and worker caches](../src/observer/useSolutions.ts) include the structural policy or resolved settings in addition to the material. Changing the whole sky's structure resets coverage and sighting queries. Changing a trial does not affect the original sky. The selected event supplies the full exposure even while the Flight Inspector graphs a single component. Each branch has its own [extinction and terrain assessment](fragmentation-observer.md). All sky assigns one peak and a single detection draw to the arrival. New [search bounds](numerical-region.md) include compacted grains and retain obscured maxima for reports.

The [fragmentation guide](fragmentation.md) describes the controls. The [validation study](fragmentation-validation.md) retains source-station ordinals and compares multiple definitions of apparent position. The original data and time alignment are unchanged.

## 4A spectral emission and color

The [spectral model](emission-science.md) consumes only the selected template, current speed and original entry speed. It has no dependency on Vue, Three.js or a worker. Neither emission settings nor camera state enter the trajectory cache, the random streams or the detection function. A full spectrum has 401 wavelength bins. A compiled model computes the equivalent linear color for the render loop without allocating a spectrum for each exposure sample.

The [frame integrator](../src/simulation/flights/exposure.ts) applies one model to the background sky and can substitute another for the selected ID. Color changes request another draw using the existing sky texture. Each historical sample uses its own speed and atmospheric transmission. The [GPU](emission-rendering.md) accumulates intensity independently of signed spectral RGB. The [inspector](emission.md) can restrict its measurement to one component while retaining all components in the image. Its local settings survive changing physical models for the same entry and expire with the selection.

The [comparison study](emission-validation.md) checks fixed flight histories, measured line ratios, conservation of scalar light, and component exposure. The modeled spectrum is an illustrative reconstruction from three line groups and a smooth background. It does not calibrate absolute spectral power or predict perceived color for a dark-adapted observer.

## 4B composition and differential ablation

The [passive inventory model](composition-physics.md) binds to one diagnostic Thermal history. The physical interpolator provides representative mass, evaporation, dissipated power, optical power and velocity at any UTC. Exact physical endpoints remain available even at exclusive transfers. The composition model reads group totals and follows parent IDs through successive segments. It does not modify the existing steps, birth times, compact sky layout, random streams or worker messages.

The [material emission model](composition-light.md) translates instantaneous release rates into relative line strengths. It leaves the existing scalar photometry intact. The integrator samples the corresponding physical component and its historical color at each shutter midpoint, including previous parent segments. The fixed templates remain available for direct comparison. Neither optical model estimates chemical abundances from images.

The [inspector](composition.md) caches composition and optical functions separately from physical solutions. The same settings follow a selected entry across Thermal and its experiments. A model switch to Empirical or Classical uses the fixed profile. Edits stay scoped to the selected meteor and can be restored through the inspection history. [Element plots](../src/observer/elementPlot.ts) share the existing time domain and transfer samples, with axes scoped to one event or component. [Half times](../src/simulation/composition/study.ts) recompute for a different solution, inventory, emission recipe or component. Scrubbing only samples the existing history.

## 4C luminous heads and trails

The [appearance workspace](appearance.md) stores two independent recipes for each inspection visit. The camera, playhead and calibration are shared. The virtual shutter is separate from camera follow, the gain from the optical profile, and both from the physical solver and the observer report. The reference and refined profiles accept the same [adaptive shutter](exposure.md) and cannot change the source power, trajectory or probability of detection. The 180 ms ceiling preserves existing retrieval windows.

[Refined rendering](appearance-rendering.md) expands normalized, swept responses over the projected endpoints of each interval. Linear broad wings distribute a fixed fraction of the light. This avoids an additional full-screen blur. The renderer rejects offscreen intervals conservatively before uploading the visible batch. No rendering state is required for replay. The [profile estimate](../src/observer/appearanceProfile.ts) runs on demand in the Measure view without a GPU readback. The [study](appearance-validation.md) checks independent temporal and spatial references and documents the limits of the optical approximation.

## 4D persistent trains

The [train workspace](trains.md) opts a single selected Thermal flight or trial into an independent atmospheric history. [Deposition](../src/simulation/trains/deposition.ts) uses the same whole-event composition inventory for intact flights, fragments and grain groups. Its bounded record stores physical endpoints and release data. A new solution or composition invalidates that record. The train tab, viewing direction, gain, clock, wind and emission controls can all change without requesting a new flight solve.

[Transport](train-physics.md) evaluates the age of each packet at the requested UTC. The projected sample includes range, extinction, color and terrain checks. The [renderer](train-rendering.md) can draw the train after the head stops contributing. Every redraw begins with an empty light target. The graph uses analytic sums after the last release. Neither playback direction nor frame rate changes the sampled history.

The two inspectors reuse one playback clock. Each has its own range, camera behavior and playback speeds. A bookmark preserves the short-interval cursor. At accelerated train speeds the background meteor layer pauses and the selected flight continues. The existing sky worker, 180 ms shutter history, seeds and detection statistics remain unchanged. [Matched cases](train-validation.md) illustrate why a fixed vapor threshold would be insufficient to predict train occurrence.

## 4E atmospheric illumination

[Illumination](illumination.md) lets each A/B slot opt a selected Thermal flight or trial into a sky flash. [Source sampling](illumination-source.md) uses intrinsic, time-weighted branches before visibility checks, camera tracking or synthetic wake. This preserves offscreen emitters and avoids double-counting extincted or amplified light. The two direct illuminance measurements at the observer include only visible branches. Scattered light has its own two transmission paths. The 4D train contributes no absolute power.

The [atmospheric model](illumination-physics.md) exposes an accurate numerical reference, a faster single-direction probe and a reusable angular grid. The renderer updates the [transient layer](illumination-rendering.md) independently of the cached astronomical background. Direct light and atmospheric light share fractional UTC. A paused camera movement or pinned probe cannot alter the underlying distribution. No changes to seeds, detection, worker payloads or the numerical sky window are required.

The [graph](../src/observer/flashPlot.ts) queries a whole event at a fixed direction even when the camera turns or a fragment is selected. Its instantaneous series stays separate from the shutter-averaged display. The [benchmark](illumination-validation.md) checks the angular field against a reference with explicit optical depth on the source and observer legs.

## 4F landscape and surface response

The observer's [scene lighting](../src/observer/landscape.ts) passes the same time-weighted emitters to a sky grid and a direct-beam collector. At zero extinction, direct illumination survives and the diffuse grid can be absent. A new [surface model](surface-physics.md) compresses the diffuse hemisphere to 18 spherical harmonic coefficients per channel and preserves beam directions separately. Surface properties never change incoming meteor emission, sky brightness or detection statistics.

The [landscape shader](landscape-rendering.md) derives continuous estimates of relief, covering material and sky access using the shipped image and its mip levels. It shades the three repeated sections in their own world directions. It preserves the alpha mask and original terrain path when disabled. The renderer can gain or isolate the channels without multiplying photometry by display gain.

[Landscape and Surface](landscape.md) share the existing Illumination panel and A/B slots. The reversible ridge view preserves camera, guides and follow state. Portrait projection makes room for the open drawer. The two large inspectors load on demand to keep the default viewer smaller. The [reference probe](../src/observer/surfacePlot.ts) holds a local plane fixed, evaluates all physical components and interpolates diffuse response coefficients along their common path. Its instantaneous [graphs and benchmarks](surface-validation.md) are independent of shutter integration and panoramic material estimates.

## 4G observer perception and recovery

The [observer workspace](recovery.md) isolates one selected Thermal event and its fragments. The initiating observation, flight cursor, camera and speed are bookmarked. The one-second pre-roll uses a temporary playback range while the configured observation and minute grid stay fixed. The three timeline ranges end 2, 60 and 600 seconds after the last branch. Returning from outside the flight interval restores the bookmarked cursor. Loops and arbitrary seeks query the same history.

The [stimulus](perception-model.md) uses transmitted beams and a projected sky hemisphere in local coordinates. The beam and sky response are evaluated from physical source samples. Masks apply to local direct light, with the existing 4F open-sky approximation for diffuse light. The 4E and 4F display modes, camera shutter, synthetic wake and train brightness are excluded. A [shared atmospheric path cache](../src/simulation/surfaces/skyPath.ts) supplies the 4F plots and 4G integrator. The exposure and recovery model stores prefix integrals during flight and evaluates decay analytically thereafter. Fixed-gaze ambient and contrast conditions use the whole event's intrinsic peak second.

The [catalog](../src/simulation/perception/catalog.ts) rotates at the same whole UTC seconds as the physical sky. At fractional UTC the [observer adapter](../src/observer/useRecovery.ts) passes unamplified sky and beam data for local contrast. The star graph samples the target separately to avoid scanning every catalog entry at every plot point. Threshold crossings are resolved in individual sky seconds. Reference and Adaptation share the selected physical flight, observer slots are independent of Appearance slots, and the population-wide sighting model retains one seeded draw per meteor.

The [WebGL preview](perception-rendering.md) separates moving catalog responses from a cached diffuse backdrop and restores the original rendering path outside the study. The [checks](perception-validation.md) distinguish the physical input, adjustable model output and effects on display pixels.

## 4H.1 interaction correctness and trust

The [solution controller](../src/observer/useSolutions.ts) tracks idle, calculating, ready and failed trials. A replacement withdraws the previous experiment from consumers immediately. Only the matching worker reply publishes a trajectory. Retry uses the requested inputs. Restoring previous settings solves the last successful physical and fragmentation parameters together. Invalid [numeric drafts](../src/components/ValidatedNumber.vue) stay in the editor until corrected or reverted.

[Experiment history](../src/observer/experimentHistory.ts) stores the [last edited meteor](inspection.md#restore-last-experiment) in one in-memory slot. It retains the entry and settings rather than solver buffers. The observer reapplies those inputs and restores a paused UTC after recalculation. A [recovery session](../src/observer/useRecovery.ts) tracks observer settings and time relative to flight end so a new solution can reuse the study without reusing its old light history.

[Timeline steps](../src/observer/timelineSteps.ts) feed transport controls, shortcuts and Help. Graph sliders retain their precision controls. [Panel focus](../src/observer/usePanelFocus.ts) follows the active drawer. Collapsing Geminids cancels hidden searches while preserving layers. Browsing emission tabs, selecting graphs and editing the material source are independent actions.

## 4H.2 visual design system

The [visual design system](design-system.md) defines shared CSS tokens, control states, panel surfaces and typography for observation and scientific tools. Scoped styles retain instrument geometry and the measured space needed for camera projection. Native inputs keep their keyboard semantics. Scientific series retain their own color and line conventions.

The [measurement formatter](../src/observer/measurements.ts) applies engineering prefixes to long standalone readings. Comparisons and graph values keep their labeled units. Formatting leaves solver inputs, precision, projection and replay unchanged.

## 4H.3 navigation and scientific workspace

[Explore](../src/components/ExploreSky.vue) launches a temporary visit from the demo or an observation. [Example definitions](../src/observer/examples.ts) specify the site, epoch, model and structure. The observer locates a deterministic entry by ID and crossing time, then uses the normal solution worker and the same commands as manual inspection. One bookmark preserves the original observation across switches. Leaving restores its settings, clock, camera and saved experiment. Creating a custom observation is a separate action.

The [setup dialog](../src/components/ObservationDialog.vue) stages settings locally. The live sky and dialog reuse [meteor controls](../src/components/SkyModelSelect.vue), [conditions](../src/components/ConditionsPanel.vue) and [display settings](../src/components/SkyDisplay.vue). Applying restarts observation at the submitted epoch. Canceling leaves the active observation intact. **Find a meteor** starts an on-demand [reference sighting search](../src/observer/useSkyReport.ts) using the same worker as All sky. Local entry rankings and reference sightings use different selection criteria.

The [flight tool registry](../src/observer/flightTools.ts) maps one set of destinations to the full-width strip and the compact **Tools** dialog. Browsing leaves the flight timeline mounted. Compare starts off and remembers explicit user choices for the session. [Visibility labels](../src/observer/flightVisibility.ts) distinguish emitted light, blocked paths, detection probability and the seeded reference observer's actual draw. [Contextual help](../src/components/ObserverHelp.vue) provides instructions, keyboard shortcuts and a downloadable guide for the current workspace.

## 4H.4 responsive design and accessibility

[Inspector layout](../src/observer/useInspectorLayout.ts) observes the timeline, header, workspace and editor. A measured timeline height sets the editor's lower edge. The visible [preview rectangle](../src/observer/view.ts) is a separate result. Portrait uses the top of the bottom sheet as its lower boundary. Landscape subtracts the open rail from the width. The full WebGL canvas stays mounted. Three.js uses an off-center view offset so the camera, projection of tracked points, selection and gesture scale agree. A fully covered or hidden workspace retains its last usable projection.

The editor handle has discrete sizes with a 24 px drag threshold. Each scientific workspace remembers its most recent open size in memory. Folding leaves controls mounted and removes their contents from the tab order. Moving the same secondary controls to the native More dialog preserves state. The [keyboard viewport handler](../src/observer/keyboardViewport.ts) accounts for a software keyboard while an input is focused, without interpreting page magnification as lost layout space.

The [shortcut dispatcher](../src/observer/shortcuts.ts) respects browser modifiers, input composition, native controls and the session preference. [Current view](../src/observer/viewSummary.ts) reads observer state only on request. [Chart readings](../src/observer/chartReadings.ts) expose the active metric at the clock cursor separately from pointer hover. These features reuse the selected solutions and leave worker inputs, scientific histories and the observation clock unchanged.

## 4H.5 feedback, resilience and final product QA

[Sky lifecycle](../src/observer/useSkyLifecycle.ts) owns startup, graphics recovery and frame scheduling. The catalog and panorama load before the first frame. Terrain mask preparation precedes a destructive map transition. A new renderer can replace the canvas alone. Editors, observer state, histories and the one saved experiment remain in memory. [Workspace loading](../src/observer/useWorkspaceModules.ts) checks the current destination before installing each asynchronous result.

The [clock](../src/observer/playback.ts) tracks the last presented time separately from requested time. Visibility, graphics, missing numerical coverage, workspace loading and destructive confirmations take independent holds. The final release moves the time anchor forward without adding elapsed interruption time. Transport controls retain the requested playback intent.

[Calculation timing](../src/observer/calculationTiming.ts) counts visible wait time. Activity appears after 250 ms, a slow notice after 8 seconds and a restart option after 30 seconds without progress. The sky service matches worker ownership, request ID, result kind and requested interval. Restarting a shared worker redispatches surviving requests. Failed searches retain their precise continuation. The selected-flight queue separately tracks the options associated with the last successful Thermal result. Deferred seeks and camera changes yield to newer navigation.

[Work protection](../src/observer/workProtection.ts) compares immutable settings. Recovery retains the calculated initial comparison for change detection. Automatically prepared examples establish a fresh baseline. Reset rebuilds the selected meteor from its original profile and structure and forgets only a matching saved record. Confirmation callbacks run once, after the native dialog returns focus. Local success messages expire after 2.5 seconds.

See the [4H.5 release checks](qa-4h5.md).

## 5A environment architecture and interchangeability

The [landscape registry](../src/landscapes/registry.ts) owns identity, revision, projection, orientation, framing, display material and ambient reference. The [texture sources](../src/renderer/skyAssets.ts) own visual variants and canonical scientific masks. The [observer controller](../src/observer/useLandscape.ts) stages a replacement with its own abort signal, independent of physics and observer settings. A landscape-specific clock hold preserves the last presented instant, even across simultaneous graphics or page interruptions. After validating mask data and uploading the new texture, the controller publishes the selection and releases the old resources. Graphics recovery keeps the committed assets.

The [angular obstruction model](../src/landscapes/obstruction.ts) is independent of rendering quality. It is shared by main-thread observations and the sky worker through structured-cloneable arrays. A terrain change invalidates sightings, active searches, projected guides, recent hits, light and observer readings. The worker keeps numerical trajectories and geometric rankings. Each new mask gets its own evaluation function so Recovery reprojects stars and reconstructs the earlier exposure even at fixed UTC.

See [switching and validation](landscapes.md) and the [panorama authoring guide](prairie-assets.md). The original landscape projection and the simulated meteor stream remain the regression baseline. Narrow openings can change visibility results under the refined search.

## 5B panoramic landscapes and asset quality

Every [landscape](../src/landscapes/registry.ts) has distinct appearance and obstruction revisions. The shared [band projection](../src/landscapes/projection.ts) uses the top and bottom elevations plus the north registration. The legacy warped projection is retained for tests against the [archived valley mask](../src/landscapes/fixtures/ridgeline-v1.png). The canonical mask is the sky-facing crop of a band, independent of display resolution. The renderer uploads band textures top-down, compensates for horizontal mip gradients at the wrap and compresses the last few degrees of ground to cover offset inspection frames.

The [controller](../src/observer/useLandscape.ts) treats a change of quality as a display update. It can reuse the current image, replace just the texture or fall back once to Compact on a High allocation failure. It retains the original mask and does not hold the clock, replace observer histories or refresh the sky worker. An interrupted upload leaves the committed image available for graphics restoration. Startup and graphics restoration also check the actual texture allocation and can retry Compact. A corrupt initial mask is discarded and fetched again on Retry.

The [offline pipeline](panorama-production.md) generates both setup previews from the shipped panoramas and checks their registration against the scientific masks. The [terrain shader](../src/renderer/shaders/landscape.glsl) estimates how each panorama responds to the selected meteor's direct and scattered light.

## 6A stellar rendering and natural observation

The first ordinary observation shares its epoch, site and framing with Watch Geminids. The [graphics lifecycle](../src/observer/useSkyLifecycle.ts) holds the clock until the first successful draw. The fictional hemisphere remains available under Explore and on the `?demo` route. The separate sky-only visit parks the observation using the existing bookmark.

The observer resolves the featured crossing from the first minute by stream ID and entry UTC. A visit retains the entry and the Empirical onset, peak and end through observation bookmarks. The [opening cues](../src/observer/openingHints.ts) follow sampled observation UTC and keep progress per visit. A compatible sky can replay by seeking in place or inspect the exact peak through the normal Flight path after that minute has passed. Custom observations never inherit a featured event. Explore holds the presented instant independently of settings, confirmation, landscape and visibility holds.

[Navigation](../src/observer/navigation.ts) describes the saved origin using the existing observation bookmark. Its exit labels follow the active visit and workspace. A failed import follows the original launch request, which can lead to a different destination. The chooser keeps its playback hold while the example confirmation is open. Acceptance closes the chooser before navigation and cancellation leaves focus on the chosen item.

[Dismissal](../src/observer/navigationSurfaces.ts) lets mounted panels own their local close and fold operations. A visible celestial card takes precedence, followed by the focused or most recently used panel. Native dialogs, field drafts, popovers and the radiant relationship handle their own dismissal first. A compact Tools selection reopens the same editor in place. Only the explicit close or a change of tool removes that editor.

The [catalog layer](../src/renderer/stellar.ts) has one entry per HIP identifier, in the original Recovery order. Natural and Detailed share photometric inputs. Their visibility transfer ignores simulated-observer overrides. The [pixel-integrated shader](../src/renderer/shaders/stars.frag.glsl) uses a normalized projection profile independent of the meteor display curve. Optional atmospheric fluctuations depend on stellar identity and UTC. See [numerical and browser validation](stellar-rendering.md).

## 6B — The Milky Way

The [offline conversion](../tools/milky-way.mjs) uses NASA SVS's faint-only Galactic map. The [observer](../src/observer/useGalaxy.ts) retains the decoded survey planes separately from the active renderer. Once installed, the [sky shader](../src/renderer/shaders/sky.frag.glsl) samples the planes before the diffuse cache, flash, Recovery and terrain stages. The procedural band also supplies the first astronomical frame during [progressive loading](milky-way.md). No survey values enter the observer model.

The July example uses the same temporary bookmark as the December observations, with separate camera and site presets. Its temporary override of the Milky Way toggle ends on departure. See the [Milky Way guide](milky-way.md) for coordinates, data provenance and validation.

## 6C — Moon, planets and atmosphere

[Moonlit Geminids](moon-and-atmosphere.md) locates a reproducible 2024 entry. Display-only [planetary ephemerides](planets.md) use the two endpoints of the existing sky interpolation. Their five optical profiles render independently of the HIP index in the same ordinary, flash and Recovery stages. The lunar frame interpolates with the diffuse sky. Surface imagery loads the first time the Moon can rise into the live sky and can be retried independently. The sky shader uses directional solar, lunar and artificial contributions from the existing environment table. The observer model never consumes display colors.

The 2° astronomical zoom limit is independent of the 30° demo and automatic framing minimum, the 1° inspector minimum and the simulated observer field. Paths sample more densely at narrow angles. The next stage adds selection, search and labels.

## 6D — Constellations and astronomical navigation

The [identity adapter](../src/astronomy/identities.ts) joins the existing HIP catalog to [separate naming and figure tables](sky-catalog.md). The catalog buffer and Recovery offsets stay fixed. [Target resolution](../src/observer/celestialTargets.ts) uses the same sky snapshot, terrain and layer preferences as the live observation. [Navigation](../src/observer/useCelestial.ts) owns a selected identifier, one previous view and session guide preferences. It never moves the scientific observer.

The [guide renderer](../src/renderer/guides.ts) clips arcs before perspective division and batches their strokes in the existing scene, between stellar points and meteor light. The [annotation layer](../src/components/CelestialOverlay.vue) measures text once per font and avoids interface regions, active meteors, occupied stellar cores and other labels. Hidden controls suppress both the overlay and WebGL guides. [Radiant study](../src/observer/useRadiantStudy.ts) preserves the flight workspace and playhead while using the full viewport for a paused comparison. See [interaction, scientific scope and verification](sky-navigation.md).

## 8A — Generalized meteor showers

The [catalog and definition guide](showers.md) describes how to add a preset. A [definition](../src/simulation/showers/types.ts) extends the arrival model with the data needed for observation, model selection, emission and calibration. An observation owns one immutable definition and a separate set of observer choices. Each generated entry carries its originating ID, version and population. A second observation can instantiate its own queries without changing the first.

The low-level generator retains its original Geminid default and event keys. [Population queries](../src/simulation/arrivals/index.ts) use the whole shower's resolved shares. Empirical and numerical discovery each compute independent spatial and time bounds for a population. They merge disjoint streams by crossing time and ID. A material or structural override used by numerical discovery must also reach the motion solver and the selected-flight worker.

The main thread passes plain data once when initializing the sky worker. The worker validates the definition and rebuilds local functions. The separate physics worker receives the selected entry and resolved numerical inputs. The shower ID, arrival version and calibration revision identify compatible work. Changing them retires incompatible sky jobs and buffers, even when seed, site and UTC agree. A landscape-only change retains trajectories while invalidating the visibility report. Bookmarks preserve the full suspended configuration, and the one-step experiment and Recovery records check compatibility before applying edits.

The public entry point opens the original Chicago Geminids. A [separate Playwright entry](../e2e/fixtures/shower.html) mounts the same app, workers and graphics lifecycle using a synthetic southern shower. This entry is outside the production dependency graph.

## 8B.5 — Choosing a shower

The [public registry](../src/simulation/showers/index.ts) contains GEM.1.1 and PER.1.2. Both depend on shared preparation code. The archived empirical-only Perseid revision is imported directly by the validation tools. The browser uses only the runtime definitions and the fitted parameters, with no remote data requests.

[Explore](../src/observer/examples.ts) assigns a shower, site, epoch, view, seed, model and action to each guide. Meteor examples locate their original crossing by ID and UTC. Inspection uses the solver's peak. The [Pegasus example](perseids/observing.md) can enter Empirical inspection immediately while the numerical workers calculate comparison curves. The first guided visit suspends the observation and navigation together. Later visits reuse that bookmark until the user leaves or commits a new custom observation.

The [settings draft](../src/observer/setupDraft.ts) starts from the visible observation's configured epoch, independently of its running clock. Each selectable shower owns a private set of model, material, breakup and minimum-mass choices for that dialog visit. A local shower context drives the controls. The preview derives seasonal activity, illumination, radiant position and moonlight from the staged sky. The enabled layers determine which radiant to show and whether meteor streaks can appear. The assessment retains simultaneous warnings and prioritizes one for guidance. The live sky and current worker keep their prior inputs throughout editing.

The [location and UTC editor](../src/components/ObservationFields.vue) stores pending input separately from the last accepted field value. An incomplete site or epoch suspends dependent readings. The conditions editor stays mounted so a temporary coordinate error cannot erase an observer-seed draft. The [observation preview](../src/components/ObservationPreview.vue) describes the restart from the proposed start, current observation, guided origin, playback preference and saved-work state. Closing settings drops the draft. Canceling a replacement warning keeps it.

On submit the dialog emits one plain [ObservationSetup](../src/observer/observationSetup.ts). The observer asks about saved work in either sky, then prepares the landscape. Only a successful callback ends the guided visit and installs the new observation. Installation applies fields together with synchronous layer watchers suspended, refreshes the workers once and starts on the local timeline. The separate settings clock hold composes with graphics recovery, confirmation, visibility, landscape preparation and missing numerical coverage.

## Gold A.2 — Session ownership

The application shell owns layout, input routing, focus and visible panels. The [observer](../src/observer/useObserver.ts) coordinates the following transitions. The public scientific definitions, trajectory solvers and calibration versions are unchanged.

| Owner                                                      | State and lifetime                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Observation time](../src/observer/observationTime.ts)     | The configured start fixes the minute grid. A separate origin converts nonnegative playback seconds to absolute UTC. Bookmarks carry precise UTC and the earliest navigable instant. Only the demo bookmarks elapsed seconds.                                                                                           |
| [Playback](../src/observer/playback.ts)                    | Parking a running sky uses the last presented frame. An explicit seek immediately replaces that position even while waiting for numerical coverage. Independent holds preserve play intent and release only their own reason.                                                                                           |
| Observation and Flight                                     | The first inspection parks the observation controls once. Entry changes retain that bookmark. Return restores it. Continue keeps the inspected instant, conditions and direction at the parked zoom, paused. A guided visit separately parks the original sky, navigation and saved experiment across example switches. |
| Train and [Recovery](../src/observer/useRecovery.ts)       | Both use the same Flight bookmark and return rule. A cursor inside the flight carries over. A cursor outside restores the earlier Flight time. Each study retains its own controls and cursor offset from physical flight end.                                                                                          |
| [Experiment history](../src/observer/experimentHistory.ts) | A single in-memory record keeps identity, the original comparison baseline, requested settings, successful fallback inputs and study state. Inherited appearance settings and generated examples establish the baseline for a fresh visit. Restoration reuses the original baseline, even after a swap.                 |
| [Landscape controller](../src/observer/useLandscape.ts)    | A blocking navigation owns the hold across download failure, retry and graphics interruption. Commit or cancel ends it. Live selectors can release on failure. Display-only quality changes leave playback running.                                                                                                     |

### Earlier events and temporary time ranges

A fading marker or a study can precede the configured start. Selection opens only the necessary earlier range. Local entries and all-sky reports keep the original minute grid and restrict candidates to that range. The report cache includes the effective lower bound. Reaching the configured start retires the temporary allowance. Moving through an earlier instant cannot change a subsequent settings draft.

### Restoring a calculation

The [solution controller](../src/observer/useSolutions.ts) accepts the requested Thermal options and physical trial with breakup before dispatching jobs. Each has its own last successful inputs. An available cached result can supply a labeled previous solution. A cold cache retains the settings for recalculation without claiming that a trajectory exists. An invalid field draft stays in its editor.

The saved model is selected immediately. Only a matching result can supply its measurements. Restore success requires the selected model and all saved edits that need calculations. A failed unrelated background comparison does not prevent success. A saved time beyond the current partial interval waits for the remaining comparisons before clamping. A user seek, camera movement, model selection or a new edit cancels deferred positioning. The original sky peak remains the anchor for event navigation.

## Gold A.3 — Startup and resource lifetime

The [initial document](../index.html) owns recovery until the entry and required styles are ready and Vue mounts. The build marks the entry styles so the document can paint while those sheets download. A missing file exposes manual recovery. A delay leaves the mount eligible to complete. An application reload is always a separate user action.

The [graphics lifecycle](../src/observer/useSkyLifecycle.ts) watches the canvas before starting downloads. The [renderer](../src/renderer/renderer.ts) checks the actual WebGL 2 context, selects a compatible panorama, then draws with verified catalog and terrain data. A direct demo defers terrain. A distinct horizon hold covers preparation, interruption, retry and handoff to navigation or settings. Optional detail never holds the observation.

Each renderer owns its materials, textures and render targets. The committed bitmap survives a rebuild. The [graphics checks](../src/renderer/graphics.ts) cap both dimensions and total pixels and verify new framebuffer bindings after allocation, resize or context restoration. Failed candidates are disposed. In-flight loads use cancellation and identity checks so a stale completion cannot reach a replacement renderer.

A [workspace request](../src/observer/useWorkspaceModules.ts) remembers where to return before resolving the import. A guided launch restores the original parked session. A study opened from Flight returns to Flight. Retry keeps that destination and the hold. A late completion cannot replace the current view. A second failure offers an explicit warning and manual reload.

## Gold A.4 — Calculation ownership and publication

The observer owns the request and its lifetime. The two workers compute results. No scientific reference or sampling rule depends on how many times a request yields.

| Owner                                                     | Responsibility                                                                                                                                                                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Selected flight](../src/observer/useSolutions.ts)        | Keep one active calculation and the latest queued request for each model. A replacement experiment retires an obsolete running trial after the 65 ms editing delay. An explicit model selection takes priority over automatic selection.          |
| [Flight contract](../src/observer/flightCalculation.ts)   | Resolve the original crossing, profile and trial-adjusted entry. Verify the returned options and trajectory before replacing the applied solution, cache or successful inputs.                                                                    |
| [Shared sky worker](../src/observer/visibility.worker.ts) | Keep the current physical configuration, terrain revision, completed reporting cache and resumable discovery iterators. Return a local ranking as an ID.                                                                                          |
| [Sky service](../src/observer/skyService.ts)              | Bind requests to a worker, generation, job and configuration. Ignore retired owners and canceled IDs. Fail a bad response locally when its request is identifiable. Reissue surviving operations and reset their progress after a shared restart. |
| [Sky validation](../src/observer/skyValidation.ts)        | Check the report's original calculation context and reconstruct incoming crossings from individual generator cells. Check flight intervals, ordering, eligibility, summary consistency and each reference observer draw.                          |
| [Playback buffer](../src/observer/skyBuffer.ts)           | Decode a whole one-second interval into temporary references. Resolve every ID once before updating the page and shared trajectory accounting. Retry the missing interval while retaining valid neighbors.                                        |
| [Observer study](../src/observer/useRecoveryHistory.ts)   | Keep the requested slider values separate from the applied history. Prepare the history and any expensive Star margin data in order. Publish them together. Invalidate stale work on physical context or slot changes.                            |

A worker has a 14 ms scheduling target. [Discovery](../src/simulation/flights/numericalRegion.ts) yields at block boundaries and after 32 candidate evaluations within dense blocks. The [scheduler](../src/observer/skyScheduler.ts) prioritizes the displayed interval. A pending next interval can move to the front without starting over. Waiting rankings and reports rotate and receive at least one of four turns when competing with next-second preparation. Speculative work runs last. Individual bounds and integration solves can outlast the target.

The [timing controller](../src/observer/calculationTiming.ts) counts visible time. A new attempt starts from zero. Discovery checkpoints and repeated or decreasing progress cannot extend the stall timer. Calculation limits are deterministic. Interruptions offer retry while a step or duration limit calls for a change of inputs. [Gold A.4 evidence](gold/gold-a.md#a4-computational-and-runtime-reliability) covers corrupt replies, replay, costs and stress fixtures.

## Gold B.4 — Reading scientific results

The observer layer formats applied results from the existing science and rendering interfaces. A local minute groups crossings by their time at 120 km. The all-sky report groups emission peaks, keeps a brightest received flight even if it falls below the detection threshold, and records whether all luminous paths were blocked. Candidate probability describes a viewer looking at the best part of a flight. A separate fixed-field probability supplies the expected count and the seeded observer draw.

Flight uses the selected component for time samples and the root solution for detection. The common comparison quantity is the chosen standard metric or explicitly labeled emitted power for a specialized graph. The sky model, applied result and requested edits have separate labels. The Help snapshot reads applied observer settings on demand. Display gain affects rendering and display diagnostics only.

Train source light and received light use distinct labels. The Recovery target search distinguishes an initial positive margin, a later crossing, a completed search without a crossing and a search interrupted by an obstruction. Only the first two outcomes provide seek times. The integration and star sampling models are unchanged.

## Gold B.5 — Contextual Help and visitor guides

Opening Help samples the current view once without taking a playback hold. **Refresh** replaces that snapshot in place. A fresh Help visit or section change recreates the scrollable content, starting with tasks for the active workspace. Keyboard help uses the model key order and stepping constants that drive the shortcuts. A focused Flight graph retains independent navigation.

Each visitor guide has a stable download name and a separate Vite asset URL. The [guide loader](../src/observer/visitorGuides.ts) requests Markdown on demand, checks the selected document and hands its bytes to the browser. It rejects missing files and HTML responses. The [download controls](../src/components/GuideDownloads.vue) abort obsolete requests and never reload the original session. A new tab uses the application's configured base and starts independently. The long repository documents retain technical links. [Guide verification](gold/verification.md#visitor-guides) checks the four visitor documents as independent files.

The Activity panel distinguishes a completed empty search, the start boundary, a calculation limit and an interrupted request. Only the first receives observing advice. A retained experiment is identified by its shower and atmospheric entry UTC. The restore route follows the current workspace and layer visibility. No new persistence is involved.
