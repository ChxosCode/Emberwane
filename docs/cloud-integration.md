# Phase E.1 · Clouds in observations and scenarios

Run `npm run dev` and open the local application. Choose **Sky → Atmosphere → Clouds**. The first activation starts with Scattered. For a moonlit comparison, start **Explore → Moonlit Geminids**, pause, enable clouds and replay the featured meteor. Switch them off and replay. Both views use the same meteor.

The [D.2.5 viewer](cloud-interaction.md) remains available separately for diagnostics. No viewer server, research route or extra dependency is required by the application.

## Weather and ownership

- New observations and the existing guided examples start with their clear skies. Clouds require Phase B air. For an original saved sky use **Save a copy → Use new atmosphere**. The upgrade reads the last saved version and keeps private studies with the original.
- Sparse, Scattered, Broken and Heavy broken tune a single Evolved low layer. Coverage describes the generated pattern. It does not guarantee that any particular view is open. Manual only disables generation and preserves any locally placed formations or clearings delivered in a scenario.
- Switching **Clouds** off parks the configuration and releases its rendering resources. The saved wind still follows simulation time. Switch back on to see the same field at the current instant. **Reset clouds** while off asks before removing the setup, including its placements.
- The [weather definition](../src/simulation/clouds/config.ts) stores the seed, bounded controls, motion phase, stable placement identities, shape seeds and wind anchors. Heights, optical depth and detail follow revision 1. A preset change preserves current drift and evolution before applying the new rates. Rewind evaluates the new configuration throughout. It does not replay the editing gestures.
- Weather follows the observer's local horizon and uses time relative to the observation start. Changing sites recomputes the shell geometry. An alternative location on export can change what lines up with a gap. Authored meteors and geographically fixed aurora retain their own anchoring rules.

## Production path

The [observer](../src/observer/observationWeather.ts) loads the optional [rendering layer](../src/renderer/clouds/productionLayer.ts) when active weather is needed. The default is Balanced 448. The study's other profiles, comparisons and intermediate buffers are outside the production controls. Rendering quality never enters a saved sky or sighting calculation.

A live edit verifies a draw before accepting it. Cancel or a failed load retains the previous configuration. A saved opening, temporary preview and private resume use the same [staged activation](../src/observer/scenarioActivation.ts) as other astronomical observations. Graphics recovery reconstructs the layer for the current observer. Clear skies use the original rendering path.

The clear atmosphere supplies the base sky. The cloud pass handles the extended background, disks and terrain response. Direct sources receive transmission once at the star, planet, individual shutter component or drifting train packet. The meteor generator, trajectory solutions, emitted light and observer draws stay independent of weather.

**Environmental flashes.** Configuring clouds opts the sky into the D.2.5 illumination model. Eligible complete generated Thermal flights with a peak at least as bright as approximately −2.5 mag at 100 km join applied Thermal events. This remains true when the configuration is parked or empty. Unconfigured skies retain applied-only flashes. The local switch for environmental flashes and existing fast-playback restrictions take precedence. Inspection retains its own flash settings. A hidden fireball can illuminate a bank without becoming a directly witnessed meteor.

**Visibility.** Reports include the resolved weather in their source identity. Weather edits supersede old reports without regenerating arrivals or trajectories. A brightness bound can skip a flight only when it cannot contribute a detection or replace the brightest result. Geometric rankings retain their meaning. A manual observer threshold still permits direct attenuation. **Current view** reports cloud transmission along the camera direction.

**Recovery.** A moving cloud can hide the target after the observer's sensitivity has returned. Selected stars use the requested instant. The wider catalog uses a 250 ms weather estimate to bound work, labeled in the interface. The simulation is an approximation of a synthetic sky.

## Storage and transfer

| Contents                                          | Scenario and file  | Private checkpoint |
| ------------------------------------------------- | ------------------ | ------------------ |
| Original atmosphere                               | Existing 1–3 rules | Existing readers   |
| Phase B air without a cloud configuration         | 4                  | 5                  |
| Phase B air with configured clouds, including Off | 5                  | 6                  |

The [validator](../src/scenarios/clouds.ts) rejects unsupported revisions, extra fields, invalid anchors and more than eight placements before activation. The existing database layout, identity, conflict rules and file size limits remain unchanged. The portable file contains the reviewed named sky. A private checkpoint owns a separate working sky, study and cursor. **Save underlying sky** in Flight, Train or Recovery preserves weather with the return observation.

## Verification

- `npm test` covers definitions, older files, malformed configurations, time and site changes, checkpoint reconstruction, direct visibility, report provenance, flash eligibility and failed draws.
- `npm run test:e2e -- --workers=1 e2e/cloud-playback.spec.ts e2e/cloud-storage.spec.ts` exercises the normal application and the scenario activation fixture. It includes a paused moonlit sky with meteor layers disabled, context recovery, a Mountain Valley preview with aurora and authored meteors, Flight, Train, Recovery, an Activity report, file exchange and private resume.
- The [research comparison](cloud-interaction.md#reproduce) remains the numerical and visual reference. The deliberately opaque study scenes exceed ordinary production weather bounds.

### Local evidence

The built application opened portable versions of CL44, CL45 and CL54 at their key instants. At 1280 × 800 in Chromium, each control-free image matched the corresponding D.2.5 Integrated capture pixel for pixel. A fourth file combined Winter’s Last Light with Scattered and a drifting clearing. The archived viewer also reproduced all 15 checked images across five scenes.

The browser journeys verified first use, switching presets and parking the field in Chromium and WebKit at 1280 × 800, 390 × 844 and 568 × 320. The two optional renderer and flash chunks were absent until the first activation. The initial software-rendered Chromium attempt exceeded the 15-second first-use test window. The cloud journeys use hardware rendering on the development Mac. A large export with 32 detailed authored meteors, an aurora and eight regions fit the existing 128 KiB limit.

A local CPU comparison of a Chicago Geminid minute with Scattered and a 0.2 mg cutoff returned the same report as exhaustive evaluation of all 1,529 luminous flights. Screening reduced that run from roughly 38 to 3 seconds. Large fragment sets and the quarter-second catalog refresh still warrant profiling on representative devices.

Phase E.2 covers detailed weather editing, interactive placement and quality preferences. Physical phone testing and sustained performance qualification remain open.
