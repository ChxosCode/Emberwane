# Rendering observer recovery

The [observer calculation](perception-model.md) predicts sensitivity and instantaneous contrast. The [catalog study](../src/simulation/perception/catalog.ts) evaluates stars in local sky directions. The [WebGL preview](../src/renderer/perception.ts) consumes their results at the requested UTC. It never feeds pixels, camera settings or previous frames back into the exposure history.

## Star response

The [catalog](catalog.md) supplies 8,870 stars through V = +6.5. For each star the study supplies two signed margins in magnitudes, in catalog order. A margin is the corresponding local limiting magnitude minus the star's catalog V magnitude. Positive values are above the modeled threshold. Geometry and direct extinction are already included in the margins.

The display uses a smooth transition around zero. Let b be the unperturbed margin, m the current effective margin and D the delayed sensitivity deficit in magnitudes. The current margin already includes instantaneous sky contrast, the configured glare model and one D. In Adaptation, x = m. In Diagnostic, x = m − 2D. Only the delayed deficit is thus tripled in the diagnostic display. The physical margins and counts stay unchanged.

```text
step(x) = 1 / (1 + exp(−10x))
weight  = min(1, step(x) / step(b))
```

The [stellar vertex shader](../src/renderer/shaders/stars.vert.glsl) multiplies the integrated display energy by this weight while holding the profile shape fixed. A bright star can keep most of its brightness while a nearby faint one fades. Normalizing to the baseline preserves the original artwork in the absence of a sensitivity change. The width of the transition is illustrative. There is no random visibility draw per frame, no implication of a calibrated probability, and no claim that the screen reproduces a retinal image. The threshold counts use the unamplified model even where a display sprite remains barely visible.

## Diffuse response

For a display deficit d of D or 3D, the qualitative gain for low-brightness features is 0.30 + 0.70 exp(−0.55d). The [diffuse transfer](../src/renderer/shaders/perception.glsl) blends this toward one for peak display RGB values between 0.15 and 0.55, preserving bright disks and highlights. This adjustment applies to the sky, Milky Way and shaded foreground. The train contribution receives the qualitative gain separately before the meteor display curve. The physical train sample, direct head and wake are unchanged. The existing [atmospheric flash](illumination-rendering.md) is applied once, after the perceived stellar background is assembled.

These gains are presentation choices. The relative light of the train is excluded from stellar statistics. The preview does not model a user's room lighting, display calibration, pupil motion or retinal afterimages.

## WebGL cache

[Sky rendering](../src/renderer/sky.ts) keeps the [catalog](stellar-rendering.md) separate from the ordinary diffuse cache. For an active preview the extra texture contains only the diffuse sky and disks. Recompute it only for a new viewing geometry, a new sky snapshot, or a switch into this rendering path.

At fractional UTC the renderer blits the static image with the diffuse response and draws the real stars with one dynamic float per star. The extra texture uses RGBA8 and no depth buffer, up to about 20 MB at the five-million-pixel cap. Its large allocation is released on leaving the preview. The stellar attribute contains 35,480 bytes. Pausing, jumping, switching conditions and turning the camera require no retained exposure framebuffer. Returning to Reference restores the ordinary sky and independent stellar pass.

## Verification

Run `npm test -- src/renderer/perception.test.ts` for soft thresholds, masked entries, Diagnostic gain, immutable inputs, cache transitions, resource release and deterministic replay.

A historical renderer check before 6A used the Chicago 1 kg trial, gaze on HIP 104756, a 13° vertical field, and the fixed sky orientation at 08:01:28 UTC on December 14, 2026. Holding the orientation fixed allows identical pixel crops at different recovery times. Compare a pre-entry frame with the frame 250 ms after the end of flight, beyond the [180 ms prompt wake](exposure.md). On a 1280 × 800 image the brightest green-channel value in a 7 × 7 crop at HIP 104756 dropped from 26 to 11. HIP 760 dropped from 81 to 10. The brighter HIP 112519 stayed near its original level, 127 to 124. The initial no-loss image, restored Reference and repeated sample after a pan were pixel-identical to their respective controls. A 390 × 844 check with floating-point render targets disabled confirmed replay and the same direction of change for the stars inside that narrower viewport.

In an isolated Apple M5 run using headless Chromium with ANGLE Metal, the following single-render median GPU times were observed in milliseconds. The active exposure was evaluated at flight end plus 250 ms, with the sky orientation and catalog margins held fixed.

| Drawing pixels | Fixed reference | Fixed adaptation | Panning reference | Panning adaptation |
| -------------- | --------------: | ---------------: | ----------------: | -----------------: |
| 1280 × 800     |           0.232 |            0.233 |             1.502 |              1.599 |
| 2560 × 1600    |           0.593 |            0.806 |             5.425 |              5.761 |
| 2828 × 1767    |           0.721 |            0.976 |             4.448 |              4.693 |

Use the [single-frame timing procedure](illumination-rendering.md) with one warmup draw immediately before each measured render, alternating the two modes, skipping the first three rounds and taking the median of 28 samples per mode. For the panning case move the camera 0.01° in azimuth on every draw and call `setView` before rendering. Building the response weights in JavaScript took about 0.04 ms per image in a separate timing of 15 batches of 80 updates. These figures exclude the exposure history, selection UI, star study and browser scheduling. The isolated test exercised two Chromium WebGL paths on an Apple GPU, with no physical phone or Safari measurements.
