# Lighting panoramic landscapes

The [panorama shader](../src/renderer/shaders/terrain.frag.glsl) uses the [surface model](surface-physics.md) at the same fractional UTC and with the same shutter as the [atmospheric flash](illumination-rendering.md). It estimates how the existing landscape might respond to those lighting conditions. Numerical readings in the surface inspector refer to an explicitly oriented plane at the site. The panorama has no surveyed positions, materials or measured surface inclinations.

## Three distinct inputs

- **Direct.** The [source sampler](illumination-source.md) supplies physical directions, transmitted illuminance and reddened color for all contributing branches. These values already include dilution with range, exposure weights and group multiplicity. With zero extinction this channel still works. The observer-local terrain obstruction flag applies to nearby trees. Distant slopes can receive direct light even if a tree hides the head from the observer. Earth-occluded beams have already been excluded.
- **Scattered.** The full-sky field becomes 18 real spherical harmonic coefficients per channel. The [landscape shader](../src/renderer/shaders/landscape.glsl) evaluates the same east, north, up polynomial basis as the [CPU model](../src/simulation/surfaces/harmonics.ts). The resulting RGB and scalar illuminance vary with the normal and the estimated fraction of open sky. Scattered-only terrain has no flash at zero atmospheric extinction.
- **Ambient.** The original texture, daylight response and haze establish the image before the flash. Horizontal ambient illuminance from the sky and visible disks sets the display scale. Brighter surroundings reduce the contrast of a given flash.

The sky responds identically for all landscape choices. The terrain options select between no additional light, both channels, direct only and scattered only. Off, no emission, and zero added illumination preserve the previous landscape. The fictional demo retains its original rendering path.

## Open Prairie lighting

The [asset guide](prairie-assets.md) describes the registration and two display tiers. The shader uses a filtered estimate of grass cover from the dark panorama. Daylight, twilight, the Moon and sky brightness influence its baseline appearance. Both landscape estimates receive the same physical beams and scattered field. Image quality can affect fine shading detail while the numerical observer and reference-plane readings stay fixed.

## How the original valley is estimated

Each tier of the [full-turn panorama](panorama-production.md) has baked nighttime shading. Its color and alpha mip levels supply procedural companion maps directly in the existing terrain draw. No separate panorama textures, scene pass or per-frame image readback are required.

1. The blue channel separates the nearly black canopy from the hills. The vertical texture coordinate gives progressively more weight to exposed rock toward the upper ridges. Two scales of neighborhood color and alpha distinguish open branches from dense foreground.
2. Differences in filtered green across a 7-texel span estimate the change of aspect and tilt on broad faces. Samples with insufficient coverage or near-black color are suppressed to avoid false steep edges next to a tree or the skyline. The shader builds a normal from this relief in a basis facing the observer and rotated by the **world bearing**. The same patch of the panorama therefore receives different illumination in each of its three repetitions. Offscreen sources remain active.
3. The shader estimates diffuse reflectance using nominal values of 0.05 for canopy, 0.05 for wooded hills and 0.22 for rock, with local texture detail on the slopes. Open ridges receive more sky light than sheltered vegetation. The canopy uses a separate coverage factor to preserve the dark silhouette, including at high diagnostic gain. These masks describe this artwork only. Changing a reference material in the inspector does not repaint the scene.
4. The original alpha channel is retained. The existing texture-gradient seam correction and repeating sampler remain in use. Additional mip samples use fixed texture-space radii. This preserves the original visual horizon and the independent CPU mask used for meteor visibility.

Shading and shape are ambiguous in a single image. There is no per-pixel distance, visibility test from a distant peak to the meteor, cast shadow, ground bounce or specular reflection. Narrow views reveal the finite detail and baked highlights in the source art. Future environments can supply authored albedo, normal, sky-access and material layers or actual geometry, with the same lighting inputs.

## Beam packing and display

For a single flight the [uniform adapter](../src/renderer/landscape.ts) bins shutter samples along the east, north or up component with the largest angular variation. Four intervals and two visibility classes bound the draw to eight beams. Each bin carries the summed RGB and scalar normal illuminance, the illuminance-weighted mean direction, and its obstruction flag. The mean vector retains its length. This preserves the integrated scalar cosine factor on faces with every member in front. A bin straddling grazing incidence can underestimate the result. A rapidly changing color within one bin is averaged. The local quantitative surface calculation retains all individual beams.

For overlapping events, four bins along one axis could put opposite rays in the same bin, suppressing light on steep slopes. Instead, pick up to eight incoming directions. Reserve one for each present obstruction class, then repeatedly choose the ray farthest from its nearest representative in the same class. Squared chord distance works across north and at the zenith. Scheduled event order and shutter order settle ties. Each beam contributes exactly once to its nearest matching representative. The same eight shader slots serve both paths. The [four-direction and dense cases](authored-meteors.md#eight-lighting-scenarios) check the approximation against individual rays.

For a patch with reflectance ρ and flash illuminance E, reflected luminance is proportional to ρE/π. The shader compares it with an exposure reference of max(ambient lux, 0.001)/π. One millilux is a display floor close to the dark Chicago example. The shader then uses the following bounded response.

```text
stops = coverage × log₂(1 + gain × ρ × E / max(ambient lux, 0.001))
outputLinear = 1 − (1 − baseLinear) × 2^(−0.064 × stops × materialTint × flashTint)
```

The coefficient and tints are artistic choices for this panorama. A signed spectral tint is compressed toward neutral before display. The shader decodes the baseline to linear display RGB and encodes the result once. This keeps the unlit image intact and bounds unusually bright diagnostic previews. The illumination gain acts once per channel and never enters the physical surface readings.

## Checks and timing

Run `npm test -- src/renderer/landscape.test.ts` for channel isolation, zero extinction, exposure scaling, zero-light reset, signed color preservation and beam grouping across north.

The following patch values and timing table describe the original 120° valley before 7D. For an isolated visual check, use the three Chicago cases in [illumination validation](illumination-validation.md), a 50 ms tapered shutter, Classic tint and Physical mode. Frame 120° azimuth, 4° altitude, 36° vertical field. In a 1100 × 520 drawing buffer without the inspection deck, compare a 50 × 50 patch at x = 518, y = 165 from the **bottom left** using WebGL pixel coordinates. Both channels together raised the mean RGB code value over sky-only by about 0.02, 2.93 and 40.23 respectively on an 8-bit display scale. The 1 kg case raised the corresponding patch at 0° azimuth by only 5.07. A patch of open sky above the same ridge stayed unchanged. These differences describe the display implementation, not physical measurements. Forced 8-bit fallback produced the same results. Rotating across the tree seams at 60°, 180° and 300° at fields of view from 1° to 72° produced no visible sky bleed in this check.

One isolated Apple M5 run in headless Chromium with ANGLE Metal used the 1 kg example above. The table shows median GPU render times in milliseconds. Each comparison keeps the atmospheric flash active and changes only the landscape channels.

| Drawing pixels | Fixed, sky only | Fixed, both | Moving, sky only | Moving, both |
| -------------- | --------------: | ----------: | ---------------: | -----------: |
| 1280 × 800     |           0.606 |       0.983 |            2.089 |        2.467 |
| 2560 × 1600    |           1.243 |       2.032 |            3.359 |        4.057 |
| 2828 × 1767    |           1.249 |       2.254 |            3.194 |        3.972 |

Use a single-render `EXT_disjoint_timer_query_webgl2` measurement as in the [4E checks](illumination-rendering.md). Warm the scene and cache the sky flash before timing. Alternate the order of sky-only and both channels. For fixed views time only the render call. For moving views include a 0.1° azimuth change and backdrop refresh. Drain outstanding commands before and after each query, discard disjoint results and skip three warmup rounds before taking the median of 31 samples per condition. The numbers exclude atmospheric integration, the surface model, browser scheduling and UI work. Driver figures vary with hardware and load.
