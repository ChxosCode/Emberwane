# Phase E · Clouds in observations and scenarios

Run `npm run dev` and open the local application. Choose **Sky → Atmosphere → Clouds**. The first activation starts with Scattered. For a moonlit comparison, start **Explore → Moonlit Geminids**, pause, enable clouds and replay the featured meteor. Switch them off and replay. Both views use the same meteor.

The [D.2.5 viewer](cloud-interaction.md) remains available separately for diagnostics. No viewer server, research route or extra dependency is required by the application.

## Weather and ownership

- New observations and the existing guided examples start with their clear skies. Clouds require Phase B air. For an original saved sky use **Save a copy → Use new atmosphere**. The upgrade reads the last saved version and keeps private studies with the original.
- Sparse, Scattered, Broken and Heavy broken tune a single Evolved low layer. Coverage describes the generated pattern. It does not guarantee that any particular view is open. Manual only disables generation and preserves any locally placed formations or clearings delivered in a scenario.
- Switching **Clouds** off parks the configuration and releases its rendering resources. The saved wind still follows simulation time. Switch back on to see the same field at the current instant. **Reset clouds** while off asks before removing the setup, including its placements.
- The [weather definition](../src/simulation/clouds/config.ts) stores the seed, bounded controls, motion phase, stable placement identities, shape seeds and wind anchors. Heights, optical depth and detail follow revision 1. A preset change preserves current drift and evolution before applying the new rates. Rewind evaluates the new configuration throughout. It does not replay the editing gestures.
- Weather follows the observer's local horizon and uses time relative to the observation start. Changing sites recomputes the shell geometry. An alternative location on export can change what lines up with a gap. Authored meteors and geographically fixed aurora retain their own anchoring rules.

## Creative controls

**E.2.** Open **Sky → Atmosphere → Edit clouds**. The same [editor](../src/components/CloudEditor.vue) is available from Highlights when active, **View all → Clouds** and Find. Try searching for “wind speed”, “clear a gap” or “cloud quality”. Navigating to a tool leaves the sky unchanged.

### Weather

Turn on **Clouds** to start with Scattered or resume your previous setup. You can also choose a preset directly while clouds are off. **Choose a preset…** means weather is inactive. **Custom** means the active values differ from every preset. Finding **Cloud wind** while clouds are off focuses the switch without changing the sky.

Coverage runs from Manual only to Heavy broken. Formation size is 1.4–4.5 km, vertical growth is 0–100%, and wind travels at 0–30 m/s toward the indicated bearing. Zero speed stops translation while formations continue to evolve. Regenerate changes the seed alone. Expand **Weather seed** to copy or apply an integer from 0 to 999999. **Undo weather edit** restores the last accepted weather edit in this visit, including a reset. Switching observations clears that one step.

The [controller](../src/observer/observationWeather.ts) holds the applied configuration separately from a slider or placement preview. Input previews borrow the existing animation frame and avoid invalidating visibility reports. One finished gesture verifies the resulting frame, records one undo step and publishes a single configuration change for checkpoints. A canceled preview leaves the committed sky and camera intact.

### Placements

Choose **Add cloud** or **Clear a gap**. A first placement on a previously unconfigured sky uses Manual only. A parked setup reappears for the preview. A new cloud follows the wind, while a new gap stays pinned to the local direction. A pinned gap does not track a celestial object.

The clock holds the displayed instant while the [placement surface](../src/components/CloudPlacement.vue) borrows its own camera. Tap to aim, drag to aim at the center, pinch or scroll to zoom. Keyboard users can aim with arrows, use Shift for larger steps and zoom with plus or minus. The ring estimates the transverse radius at mid-height. The rendered bank shows the actual variation. Place or Enter keeps the framing and selects the edit. Cancel or Escape restores the original view. Playback returns to its previous state.

Manage up to eight clouds and clearings. Size uses a nonlinear slider for small radii. A clearing takes priority over additions. Locate aims at the current position and supports **Return to previous view**. Move keeps the existing shape identity. An out-of-sight placement can be moved or removed.

### Reading conditions

Open **Conditions** to sample the displayed sky once. The snapshot records UTC, azimuth and altitude. Turning the camera leaves those measurements intact and flags the previous direction. Choose **Refresh conditions** to measure again, even while paused. **Current view** also resolves the selected object's visibility at the same weather instant as the center reading.

**Open sky** estimates the share of sky above the landscape that passes at least 95% of direct light. The estimate uses 384 equal-area directions, excludes terrain and displays whole percentages. A warning appears below 5% open sky. Center, Sun and Moon transmission retain finer precision. The Coverage slider describes the generated pattern. Its accessible value includes the position on the 0–70 control scale, which differs from measured open sky.

### Rendering quality

Use **Cloud quality** or **Sky → Stars & planets → Sky display**. Performance (384), Balanced (448), Detail (512) and High (640) set the maximum cloud buffer width. [Preferences](../src/observer/cloudQuality.ts) persist in local browser storage when available. A denied write keeps the choice in this tab. An allocation failure attempts to restore a working profile and offers Retry. A change leaves observation time, weather, undo and scientific results alone.

## Production path

The [observer](../src/observer/observationWeather.ts) loads the optional [rendering layer](../src/renderer/clouds/productionLayer.ts) when active weather is needed. The default is Balanced 448. The comparison modes and intermediate buffer views remain exclusive to the study. Rendering quality never enters a saved sky or sighting calculation.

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

### Tester readiness

**E.3.** An automatic checkpoint delayed by cloud preparation retries after the load succeeds, fails or is canceled. Only committed weather enters the snapshot. The [checkpoint tests](../src/observer/useAutomaticCheckpoints.test.ts) cover both orders of cancellation and capture completion.

Build with `VITE_BASE_PATH=/Emberwane/ npm run check` and run `npm run check:pages` against that output. The [mounted test](../e2e-pages/hosted.spec.ts) checks that rendering and flash modules load on demand, places a pinned clearing, saves the sky, reloads and reopens it. The distribution check requires the reviewed weather assets and rejects extras. Both commands run locally without publishing.

For hands-on testing, try opening a gap over the Moon, turning away and refreshing the reading, then saving and reopening the scene. Compare the opening at the same simulation time. Physical phones, sustained rendering and Firefox playback pacing remain separate follow-ups.

### Development checks

- `npm test` covers definitions, older files, malformed configurations, time and site changes, checkpoint reconstruction, direct visibility, report provenance, flash eligibility and failed draws.
- `npm run test:e2e -- --workers=1 e2e/cloud-playback.spec.ts e2e/cloud-storage.spec.ts` exercises the normal application and the scenario activation fixture. It includes a paused moonlit sky with meteor layers disabled, context recovery, a Mountain Valley preview with aurora and authored meteors, Flight, Train, Recovery, an Activity report, file exchange and private resume.
- The [research comparison](cloud-interaction.md#reproduce) remains the numerical and visual reference. The deliberately opaque study scenes exceed ordinary production weather bounds.

### Local evidence

The built application opened portable versions of CL44, CL45 and CL54 at their key instants. At 1280 × 800 in Chromium, each control-free image matched the corresponding D.2.5 Integrated capture pixel for pixel. A fourth file combined Winter’s Last Light with Scattered and a drifting clearing. The archived viewer also reproduced all 15 checked images across five scenes.

The browser journeys verified first use, switching presets and parking the field in Chromium and WebKit at 1280 × 800, 390 × 844 and 568 × 320. The two optional renderer and flash chunks were absent until the first activation. The initial software-rendered Chromium attempt exceeded the 15-second first-use test window. The cloud journeys use hardware rendering on the development Mac. A large export with 32 detailed authored meteors, an aurora and eight regions fit the existing 128 KiB limit.

A local CPU comparison of a Chicago Geminid minute with Scattered and a 0.2 mg cutoff returned the same report as exhaustive evaluation of all 1,529 luminous flights. Screening reduced that run from roughly 38 to 3 seconds. Large fragment sets and the quarter-second catalog refresh still warrant profiling on representative devices.

### E.2 verification

Run `npm run test:e2e -- --workers=1 e2e/cloud-creative.spec.ts e2e/cloud-navigation.spec.ts e2e/cloud-placement-storage.spec.ts` alongside the E.1 checks. These journeys cover preview isolation, editing, undo, placement limits, compact rotation, keyboard access, quality, navigation and private versus shared placements.

Short local Chromium measurements on Apple M5 at 1280 × 800 with Balanced recorded 60 stellar submissions in each roughly one-second window for broken daylight, Heavy broken, eight placements and an aurora sky. The largest p95 submission gap was 21.1 ms in the aurora window. A 45-step coverage drag recorded 45 submissions in 779 ms. Three off/on cycles returned to the same tracked 2D texture counts, 13 off and 18 on. Settled pauses recorded no submissions. The probe measures application submissions and tracked 2D resources. Physical phone testing and sustained performance qualification remain open.

Two production imports reproduced their opening pixels after a ten-second seek and rewind and again after a page reload and reimport. The first framed the Moonlit Geminid through a drifting gap. The second placed two banks over the twin Thermal fireballs. Chromium and WebKit exercised the production editor, placement and compact layouts. The targeted Playwright suite also covered keyboard and touch interaction, accessibility scans and saved versus private weather. One existing Carbon Find journey timed out in grouped runs and passed with its original timeout in isolation. The cause remains unconfirmed.
