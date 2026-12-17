# Spectral color through the observer and renderer

Milestone 4A treats the [emission model](emission-science.md) as a color experiment at fixed [broadband photometry](photometry.md). **Classic** retains the original near-white head, warm wake and illustrative reddening. **Spectral** evaluates the color of each luminous sample from a versioned template. Both use the same geometry, intrinsic and apparent magnitudes, virtual shutter, detection decisions and playback history.

## Following the light

1. At each quadrature midpoint the [exposure integrator](../src/simulation/flights/exposure.ts) samples the emitting track’s position, velocity and scalar intensity. The template receives the speed now and the speed at the original 120 km crossing, both in km/s relative to co-rotating air. Fragments keep the original reference speed. In an experiment this is the edited entry speed. An empirical flight travels at constant speed.
2. Each component contributes its own intensity, already weighted by multiplicity. The atmosphere and observer operate at its actual range and elevation. For geometric range `r` in km, scalar intensity `I` and atmospheric loss `A` in magnitudes, the received weight is `I × (100 / r)² × 10^(−0.4 A)`. The color model applies a separate chromatic adjustment and normalizes back to unit photopic Y. Spectral samples bypass the Classic vertex shader's red tint.
3. The [selected shutter](exposure.md) and the immediate wake weight the same historical color. The Observation preset uses a 50 ms tapered shutter and a synthetic wake with a 32 ms decay constant and 180 ms cutoff. Each interval is clipped at birth or termination. A parent’s pre-split light retains its earlier positions and colors while a daughter begins a new track. There is no separate chemical afterglow model.
4. The [renderer](../src/renderer/flights.ts) projects the samples, adds the local core, short wake and glare, and uses the same sky contrast and Natural or Enhanced gain as Classic. The terrain shader covers obscured pixels after compositing. Camera orientation, pixel density, gain and field of view never enter the emission calculation.

## Reading the inspector

The [diagnostic sampler](../src/simulation/emission/diagnostics.ts) takes the selected solution, observer, fractional UTC, extinction, emission model and optional terrain mask. It can sample the whole event or one component. Color swatches use a common luminance of Y = 0.5, so differences can be compared even if the actual image is too faint or saturated.

| Reading  | Samples and weights                                                                                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Emitted  | Current unattenuated source colors weighted by simultaneous intrinsic intensity, including any hidden components. The relative spectrum and effective line share use the same weights.          |
| Received | Instantaneous colors at the observer, weighted by each visible component’s received flux.                                                                                                       |
| Exposure | All visible historical colors weighted by their contributions to the virtual shutter and wake. This is a sum across the track before the camera, pixel kernels, local display contrast or gain. |

The received and exposure readings reject rays below the local horizontal plane, Earth-obstructed rays and points blocked by the sampled terrain mask. The foreground in the rendered image uses filtered texture samples, so visibility can differ near a tree branch. A missing swatch indicates zero contributing light. After a transfer, an original body can have only an exposure swatch. Conversely, a newly born fragment has instantaneous light before it has accumulated any exposure. Selecting one component narrows these diagnostics while the image continues to show the entire event.

The `exposureWeight` field gives the visible integrated light in zero-magnitude reference units. Divide a component’s weight by the whole event’s weight to find its share. When the whole event has no visible exposure the share is undefined. This fraction describes light before any pixel response or saturation.

## Mixing colors

For the sky, supply an optional `emission` model on the frame. A selected event replaces its counterpart once for the complete exposure. When `selectedEmission` is omitted it inherits the sky setting. An explicit model applies a local spectral override, and `null` applies Classic to the selection. The extra per-sample GPU attribute holds linear RGB and a mode flag. Trajectory knots, cache keys and worker transfers are unchanged. Only the diagnostics request a full wavelength array.

On devices with floating-point color attachments, the [sweep shader](../src/renderer/shaders/sweep.frag.glsl) and [reference point shader](../src/renderer/shaders/flight.frag.glsl) write signed linear spectral RGB times the reference intensity into RGB and the independent reference intensity into alpha. Classic samples supply artistic RGB values with their own reference intensity. The half-float target clears to transparent black, with **ONE + ONE** blending for both RGB and alpha. This keeps green or blue sources visible even with zero or negative red and avoids multiplying intensity twice. The [Refined optical profile](appearance-rendering.md) redistributes light across the detector and reduces chroma at low display levels.

The [compositor](../src/renderer/shaders/light.frag.glsl) divides accumulated RGB by accumulated alpha. The same scalar response used for the Classic image sets the screen gray level. For unit-Y spectral colors the [gamut mapping](../src/renderer/shaders/flight-color.glsl) decodes this level to linear Y, then reduces chroma toward that neutral gray just enough to fit each channel within the display range. Saturated highlights approach white. Finally, it encodes the result for sRGB. Neutral and bounded Classic multipliers retain the original display response. Mixed Classic and Spectral overlaps remain an artistic approximation since Classic tints are display multipliers. Finite half-float precision can affect very faint samples and overexposed pixels.

On the 8-bit fallback, the shader computes each sample’s fraction of its source response and fits that color before adding it to the frame. Overlapping samples can therefore differ from the floating-point path. The diagnostic readings are independent of GPU capabilities.

## Verification

Run `npm test -- src/simulation/emission/exposure.test.ts src/renderer/flights.test.ts` for selection replacement, signed colors, exact scalar replay, fractional transfers, component weighting, atmospheric attenuation, occlusion, darkness, target clearing and blend factors. See the [emission study](emission-validation.md) for the reference flights and comparison with published data.
