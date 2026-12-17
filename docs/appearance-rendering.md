# Luminous heads, swept light and glare

The [WebGL 2 flight renderer](../src/renderer/flights.ts) offers two optical profiles. **Reference** uses the earlier point sprites with brightness-dependent width and added glare. **Refined** draws each shutter interval as a continuous luminous segment with a normalized optical response. Both accept the same [temporal exposure](exposure.md), meteor colors and Natural or Enhanced gain. Omitting appearance settings in an old benchmark still selects the original fixed quadrature and reference points.

Optics act after projected direction, range, atmospheric loss, [elemental color](composition-light.md) and exposure weights have been evaluated. Changing a lens leaves the physical solution, observer report and sky history untouched. The unresolved spot represents an image response. A measurement of its width in display pixels does not measure the physical width of the solid, gas or trail.

## Project the intervals

The observer supplies a physical midpoint and chronological endpoints for each historical sample. The original midpoint sets Classic reddening and local contrast even when a tracked shutter reprojects the endpoints. Spectral colors already include relative atmospheric color loss. Each branch owns separate intervals. An interval never connects two particles, joins a retired parent to its daughters, or extends a trajectory beyond a transfer. An instantaneous ray supplies a coincident pair of endpoints.

Each refined interval is one instance of a quad. The [vertex shader](../src/renderer/shaders/sweep.vert.glsl) uses the current view and projection matrices, including the offset of the inspection camera above its graph. It clips the segment in homogeneous coordinates against the camera plane and a viewport expanded by the optical footprint. This preserves light entering from a head just outside the image. The clipped time fraction scales the interval's energy. The shader converts to drawing-buffer pixels and expands the quad along and across the projected line. A stationary source uses a fixed axis to avoid dividing by zero.

The CPU discards intervals whose endpoints both lie outside a common expanded clipping plane. This skips invisible uploads and, for a frame with no contributing segment, the entire meteor accumulation and composite. The temporal integration itself remains independent of camera orientation. Both batches grow on demand, retaining samples already written when refining an interval generates more light records than first estimated. No fragment count is used as a cap on renderable records.

## Allocate light across the image

The [optical profile](../src/simulation/appearance/optics.ts) has three circular Gaussian lobes. Let s be the selected core width in CSS pixels, E the envelope fraction, and G the glare fraction.

| Lobe        | Nominal standard deviation in CSS px | Light fraction | Head and wake | Persistent train |
| ----------- | ------------------------------------ | -------------- | ------------- | ---------------- |
| Core        | s                                    | 1 − E − G      | 89%           | 86.5%            |
| Envelope    | 1.2 + 1.3s                           | E              | 10%           | 10%              |
| Broad glare | 5.8 + 1.6s                           | G              | 1%            | 3.5%             |

These are the [version 4 defaults](../src/simulation/appearance/index.ts). The head uses one profile for the entire flight batch, including neighbors, bright flares and the selected solution. The [train layer](train-rendering.md) resolves its own optical weights before the compositor combines the light. An explicit glare edit takes precedence over both defaults. Recovery’s eye glare is a separate observer calculation.

At the default s = 0.72, these nominal widths are 0.72, 2.136 and 6.952 CSS px. They are adjustable design choices. Use the actual capped drawing-buffer scale d rather than the screen's nominal device pixel ratio. For each nominal width b, the sampled standard deviation σ is max(0.68, √((bd)² + 1/12)) in drawing pixels. The extra variance approximates the effect of averaging over a pixel. The lower bound reduces aliasing as a narrow source moves between pixels. For a stationary, isolated core the resulting full width at half maximum in CSS pixels is 2√(2 ln 2) σ / d. The envelope and glare, subpixel phase, motion, saturation and display response will alter the width measured in a screenshot.

Each Gaussian integrates to one before finite truncation. With fixed weights its convolution commutes with summing the tracks. Allocating part of each ray to broad wings gives the same linear result as blurring the combined light with those wings, without extra full-screen textures or a threshold applied to individual fragments. The optical weights do not depend on power or gain. Faint wings can fall below the screen's quantization level. Brighter sources bring out smooth glare around a saturated center. Classic uses its warm tint on the wake and outer wings. Spectral retains each historical color. No additional plasma, terrain illumination or persistent train is implied.

## Sweep a Gaussian

For an interval of projected length L with midpoint at the origin, let x be distance along the path, y distance perpendicular to it and Φ the standard normal cumulative distribution. The [sweep shader](../src/renderer/shaders/sweep.frag.glsl) uses the following average for each lobe.

```text
K(x,y) = exp(−y²/(2σ²)) / (√(2π) σ)
         × [Φ((x + L/2)/σ) − Φ((x − L/2)/σ)] / L
```

This integrates an interval with constant projected speed and luminance, using the interval's own integrated head and wake weights. At 2° a single millisecond can span several pixels. Sweeping between endpoints prevents the gaps that independent points could leave. Short, adaptive temporal intervals limit errors from changing speed, changing color and perspective. Projection across a single interval is a linear approximation.

The shader evaluates the Gaussian tails with the error-function approximation in Abramowitz & Stegun 7.1.26. For L/σ below 0.35 it replaces the longitudinal distribution with a Gaussian of matching variance σ² + L²/12. This avoids cancellation of two nearly equal cumulative values and covers L = 0. The finite quad extends 4.5σ beyond either end of the broadest active lobe. Each lobe fades smoothly between about 4.12σ and 4.5σ of the nearest point on the interval to avoid revealing rectangular borders. Truncation and discrete pixel sampling introduce a small residual in the otherwise normalized area.

## Display response

When floating-point attachments are available, signed RGB and independent scalar light in alpha accumulate in the existing half-float target. Enhanced applies its factor of 40 to the incoming weights once. A change in detector resolution redistributes light among pixels. Only after accumulation does the [compositor](../src/renderer/shaders/light.frag.glsl) multiply the refined scalar by d² to express intensity per CSS pixel area. A constant presentation factor of 3.8 places the default unresolved source near the catalog star reference. The result drives the [shared display curve](../src/renderer/catalog.ts). It is independent of the optical widths and gain. Low screen levels have reduced chroma. The [display color mapping](emission-rendering.md) compresses highly saturated spectral colors toward neutral at the bright limit.

These display choices do not model a specific eye, telescope or photographic sensor. Conservation tests use linear light before the display curve. The final screen can saturate, and neither the signed color channels nor alpha have unlimited precision. On systems without floating-point attachments, the fallback uses a share of the individual source response for each interval before additive blending. It still sweeps the same geometry. Saturation, overlap, very weak samples and equivalent groupings can differ from the higher-precision path. The foreground is drawn over the final meteor image.

## Verification

Run `npm test -- src/renderer/optics.test.ts src/renderer/flights.test.ts` for independent fine spatial quadrature, subpixel detector phases, width and glare extremes, buffer growth, camera-plane rejection, view-offset edge coverage, signed colors and fallback geometry. See the [appearance validation study](appearance-validation.md) for time convergence, projected lengths, grouping and gain checks on physical trajectories.
