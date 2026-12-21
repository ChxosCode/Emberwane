# Rendering a fireball flash

The [renderer](../src/renderer/renderer.ts) receives a directional [scattering field](../src/simulation/illumination/field.ts) at the same fractional UTC as the visible frame. In observation, [all active applied events](authored-meteors.md#environmental-flashes-in-9d) feed one grid with natural gain and both terrain channels. Private studies provide their own field. A flash can change many times during the one-second interval between [celestial updates](sky-rendering.md). The field has no dependency on the camera or the previous rendered image.

## Two independent images

1. The [cached backdrop](../src/renderer/sky.ts) contains the ordinary sky, Milky Way and disks. During illumination the stellar pass joins this backdrop before flash compositing. Without a flash it draws separately. Recompute it when orientation, viewing geometry or observing conditions change. Neither the cache nor the background illumination lookup includes transient light.
2. [Flash upload](../src/renderer/illumination.ts) uses a separate RGBA16F texture with signed linear RGB in the first three channels and independent luminance in cd/m² in the fourth. Scale the largest absolute component to 1,024 before conversion. Undo this common factor after sampling so faint light retains precision without automatic exposure. Reading a half-float texture with bilinear filtering works in WebGL 2 even when floating-point render targets are unavailable.

Column zero faces north, with azimuth increasing toward the east and wrapping continuously. Row fraction is √(elevation / 90°), with both endpoints represented. The [shared shader](../src/renderer/shaders/illumination.glsl) addresses the centers of the texels. The physical direction for each pixel comes from the current camera, including the inspector's off-center view. A paused pan reuses the field. A new field object triggers an upload even when its backing array was reused.

When the field is absent or zero, the renderer copies the ordinary backdrop unchanged. An active flash replaces that copy with a [full-screen shader](../src/renderer/shaders/flash.frag.glsl) reading the same backdrop. Direct heads, wakes and any train then draw against the changed sky. Terrain draws last. **Sky only** retains its existing shading. Other [landscape modes](landscape-rendering.md) add direct or scattered illumination to the foreground. A tree can hide the luminous head while the sky beside the tree still brightens. The foreground mask supplies no surface depth, normals or shadow geometry.

## Display response

For background brightness S in V mag/arcsec² and scattered luminance F, the shader uses the following relations. The zero point is the one used by the [optical model](optics.md), rounded to the nearest cd/m². The diagnostic gain G is one in Physical mode.

```text
L        = 108065 × 10^(−0.4 S)
stops    = log₂(1 + G F / L)
S_total  = S − 2.5 log₁₀(2) × stops
```

The sum uses linear luminance. Only then does the renderer apply an approximate display response. The meteor and train vertex shaders use the existing contrast function with S_total at each source's original sky direction. Direct-beam extinction is already included in the flight samples, and scattering includes transmission along both optical paths. Neither receives a second extinction correction. Enhanced controls the displayed meteor and train only. Inspect amplification changes the image, including its contrast, while all reported measurements keep G = 1.

To preserve the cached image, the shader decodes each backdrop pixel to linear display RGB, raises the sky floor and encodes the result again. For a channel with linear display value c and unit-luminance tint t, the response is

```text
c_out = 1 − (1 − c) × 2^(−0.021 × stops × t)
```

This compresses bright flashes, reduces the local contrast of cached stars and preserves saturated highlights. A neutral doubling of sky luminance uses about 1.45% of the remaining linear display range. The shader mixes at most 65% of the spectral color into neutral and further reduces saturation for signed out-of-gamut colors. These coefficients are presentation choices. The output is an illustration of broadband light, without physiological adaptation or a calibrated monitor response. Faint increases can fall below one display code.

## Isolated timing check

On Apple M5, headless Chromium with ANGLE Metal reported the following median GPU times in milliseconds for a single render. Physical includes a new atmospheric texture upload on every measured frame. The differences use the two medians before rounding.

| Drawing pixels | Fixed, Off | Fixed, Physical | Difference | Panning, Off | Panning, Physical | Difference |
| -------------- | ---------: | --------------: | ---------: | -----------: | ----------------: | ---------: |
| 1280 × 800     |      0.149 |           0.207 |      0.057 |        0.928 |             1.027 |      0.099 |
| 2560 × 1600    |      0.392 |           0.601 |      0.209 |        2.323 |             2.525 |      0.202 |
| 2828 × 1767    |      0.476 |           0.729 |      0.253 |        2.625 |             2.826 |      0.201 |

Use the following procedure to repeat the comparison.

1. Serve Vite locally. In an isolated browser page on that origin, load the renderer, observation, arrivals, solutions, flight observer, appearance, visibility and illumination modules. Use device scale 1 and CSS viewport sizes 1280 × 800, 2560 × 1600 and 2880 × 1800. The existing five-million-pixel cap reduces the last drawing buffer.
2. Set the default Chicago sky to 2026-12-14 08:06:08.100 UTC. Use the seeded entry at 08:06:06.654 UTC with seed 837294, a 150 km region, an intact Thermal solution, default material and default appearance. Sample the shutter at the intrinsic peak and prepare one Physical field of 144 × 73 samples. In the flight frame use the selected solution, an empty background flight list, no train and Enhanced off.
3. Set azimuth to 324°, elevation to 30° and vertical field of view to 72°. Time the renderer with a cached view. Repeat with a call to `setView` inside each timed interval at azimuth 324° + 3° × sin(i / 3), where i counts rounds from zero.
4. Rotate the order of three conditions each round. Supply no field, the same field, or a fresh field object sharing the original values. Draw the condition once before timing it. Use a separate WebGL 2 `EXT_disjoint_timer_query_webgl2` query around one render, with a single-pixel readback before and after the query to drain outstanding commands. Wait for query availability and discard disjoint runs. Skip three warmup rounds and take the median of the next 41 per condition. The table reports Off and fresh-field times. The fixed-camera cached-field medians were 0.203, 0.597 and 0.725 ms.

Packing the texture on the CPU took about 0.12 ms per field in a separate measurement of `setFlash` with new field objects, averaging 100 calls per batch. These measurements exclude atmospheric integration, flight solving, the UI and frame scheduling. Driver timings vary with hardware, load and configuration. Run `npm test -- src/renderer/illumination.test.ts` for precision, reuse and reset checks.
