# Milky Way and unresolved starlight

## Observe the same sky twice

Choose **Explore → View the Milky Way** and pause. The visit opens at 00:00 UTC on 14 July 2026 at a simulated northern Chile site (30° S, 70° W, 1,800 m). The illustrative Open Prairie landscape is independent of location. With the camera at azimuth 100°, elevation 51° and vertical field 72°, the Galactic origin is close to the middle of the view. The Sun is 26° below the horizon and the Moon is 33° below it. Both meteor layers start off. **Reset view** restores this framing.

Open **Sky → Stars & planets → Sky display**. During inspection use **Observing conditions**.

- Switch **Milky Way** off and back on. Individual stars, time, sky readings and the simulated observer's sighting criteria stay the same.
- Choose **Detailed** under **Sky appearance** for stronger structure and color in both stellar layers. **Natural** is the default. Only individual stars twinkle.
- In **Sky → Atmosphere → Sky conditions**, compare Dark rural, Suburban and Urban. Background contrast falls as the local sky brightens. Press **H** for an unobstructed view.
- **Leave example** restores the parked observation and experiment. The Chile visit temporarily enables the Milky Way. Leaving or switching examples restores its earlier visibility. Sky appearance and twinkling remain session preferences.

The Chicago opening stays in December, when the Galactic origin is about 63.3° below the horizon. Its quieter winter band crosses the left side of the wide view. For an intermediate comparison, choose Chicago on 14 July 2026 at 05:00 UTC. Turn off the Geminids, face 192° and look 18° up. Expect stronger extinction and possible terrain obstruction.

## Source and limitations

Emberwane adapts the **Galactic Milky Way background** from [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/) by Ernie Wright (STC), NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2 data from ESA/Gaia/DPAC. The Galactic projection is the one corrected in January 2021. The display conversion, filtering and artistic contrast are Emberwane's. See the [NASA SVS usage guidance](https://svs.gsfc.nasa.gov/help/) and [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/). The processed map ships locally with the application. The NASA link in Help is for attribution.

The source omits the Hipparcos and Tycho bright foreground. This lets the [8,870 resolved stars](catalog.md) keep their individual attenuation, movement, colors, twinkling and Recovery weights. It also leaves a gap between the catalog cutoff at V +6.5 and the faint population in the source, whose Tycho foreground extends to roughly V +11.5. The distribution is useful for visual structure. It is incomplete as a light budget. The map retains concentrations such as the Magellanic Clouds, as well as dust lanes where fewer distant stars contribute. It does not model emission nebulae, zodiacal light or independent dust scattering.

The [physical model](optics.md) already includes a natural sky background. Adding the map directly into that model would require an absolute calibration, complete passband coverage and a new baseline. This display layer never enters the numerical sky grid, meteor generators, threshold calculations, flash histories or observer physiology.

## Reproduce the asset

Ordinary builds use the checked-in binary. To regenerate it with Node 26, the project's locked dependencies and an offline copy of the NASA source, run these commands from the project root.

```sh
curl -fL https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_gal.exr -o /tmp/milkyway_2020_4k_gal.exr
npm run bake:galaxy -- /tmp/milkyway_2020_4k_gal.exr
npm run check:galaxy
npm run check:galaxy-shader
npm test -- src/renderer/galaxy.test.ts src/observer/examples.test.ts
npm run test:e2e -- e2e/galaxy-*.spec.ts
```

The [converter](../tools/milky-way.mjs) checks source SHA-256 `fad63b36aa632c691d521cd9d8b828de9d29b4c2784276eec44e54c6cb159a49` before parsing the linear half-float EXR with Three.js. The distinct `starmap` files include foreground stars and would duplicate bright sources. Changes to the compressed output require checking the new integrity digest against the [loader](../src/renderer/galaxy.ts). The test suite verifies that they agree.

1. Compute linear relative luminance. Limit isolated positive spikes against the four nearest neighbors before smoothing. Compute color from the same filtered contributions.
2. Blend narrow and wider binomial averages, favoring the wider one in sparse regions. The filter wraps at the anticenter and widens horizontally toward the poles. Subtract a visual pedestal of 0.009 in source units, floor at zero, then encode `log2(1 + 32 × excess) / 5` into an R8 plane. These coefficients belong to this asset only.
3. Average color in 4 × 4 blocks, smooth and encode two regularized log ratios, red/green and blue/green, into RG8. Store both planes south-first in one deflated file. This preserves the orientation of Three's decoded pixels without an image color conversion.
4. Check known sky regions and the brightness excess at each resolved star's position over four nearby samples 0.18° away. The mean signed excess is about 0.085 of an 8-bit level, with the largest positive difference 30 levels. This is a check for systematic residuals. It cannot identify the contributors to a particular pixel.

The 4,096 × 2,048 light plane and 1,024 × 512 color plane require 9 MiB of retained bytes, about 12 MiB of GPU texture storage including mipmaps, and a 1,937,691-byte download. In a comparison over the central 16° square, averaging light into 2 × 2 cells and reconstructing at 4K by bilinear interpolation changed the encoded levels by 1.80 RMS and up to 13.17. The 4K version preserves those variations inside the memory and download targets. Near a 1° field, the source spans only about 11 texels across the center. The diffuse light stays soft at that scale.

## Rendering and recovery

The [Galactic axes](../src/astronomy/ephemeris.ts) use [Gaia's ICRS rotation, equation 4.62](https://gea.esac.esa.int/archive/documentation/GDR3/Data_processing/chap_cu3ast/sec_cu3ast_intro/ssec_cu3ast_intro_tansforms.html). The [motion sampler](../src/renderer/celestialMotion.ts) carries them along with the stars and the existing cached sky orientation. For Galactic longitude l and latitude b in degrees, the [shader](../src/renderer/shaders/sky.frag.glsl) uses `u = 0.5 − l/360` and `v = 0.5 + b/180`. It chooses mip levels from the angular ray footprint so the longitude wrap does not blur a stripe across the sky.

Natural and Detailed share the same structure and use separate display gains, 0.245 and 0.36. The shader desaturates faint structure, applies atmospheric loss and reddening, then reduces contrast with the existing directional brightness and a smooth fade from 20.4 to 16.9 mag/arcsec². The Moon occults the field even at its unlit limb. The existing cache, flash compositor, Recovery response and terrain operate on the resulting sky. The fictional demo keeps its original procedural band.

The [survey controller](../src/observer/useGalaxy.ts) starts a download after the first astronomical frame with the layer enabled. The fictional demo uses only its procedural band. The automatic download allows 30 seconds. Switching off the layer cancels an unfinished request.

The shader blends from illustration to survey over 600 ms of visible time, even when playback is paused. Reduced motion switches directly at a safe frame. The opening sky and the three Watch visits defer this change around the featured crossing through the prompt wake. The observer checks the remaining blend duration against the current playback rate. A camera move, a new landscape or a completed download cannot move the simulation clock.

The canvas reports `data-milky-way` as `off`, `loading`, `ready` or `fallback`. Visual references wait for a settled presentation before sampling. Horizontal pointing, site, UTC and sighting thresholds are independent of these states.

Corrupt data, unsupported decoding or a failed texture upload leave the sky usable with a labeled illustrative fallback. **Retry** in the live conditions panel allows up to 60 seconds for a new download and preserves the current UTC and camera. A valid CPU copy is reused after a failed GPU upload, a landscape change or graphics recovery.

## Verification

The [WebGL check](../tools/check-galaxy-shader.mjs) compares the actual shader with independent bilinear samples, including the bulge, Great Rift, winter plane, both Magellanic Clouds, both poles and both sides of the seam. In the original 6B renderer, a controlled zenith ray near Galactic (4°, −4°) on the Apple M5 produced a Natural contribution of 54.14 display levels under dark skies with zero extinction. Detailed gave 79.25. A 1.2 mag direct loss gave 30.34, a suburban background gave 7.28, and the urban, daylight and occulted samples gave zero. These isolated 8-bit readings measure the renderer independently of human visibility.

For an application benchmark start a production preview and run `npm run bench:stars -- <preview-url>`. Use `DPR=1` for the standard-density run. The benchmark includes a fixed and moving Chile view and checks paused submission behavior.

### Production playback measurements

On Apple M5 with Chromium 160 and ANGLE Metal at 1280 × 800 CSS pixels, the opening and Chile observations sustained 60 catalog submissions per second at both densities. During 480 fixed-camera opening frames the diffuse pass ran eight times. In the Chile example it ran twice over 120 fixed frames and once per frame over 120 panning frames. Both settled pauses recorded zero catalog and diffuse draws.

| Drawing buffer | Opening p95 | Chile fixed p95 | Chile panning p95 |
| -------------- | ----------: | --------------: | ----------------: |
| 1280 × 800     |     18.4 ms |         17.9 ms |           18.2 ms |
| 2560 × 1600    |     19.0 ms |         17.9 ms |           18.3 ms |

The intervals measure animation callbacks. They are specific to these short local runs and do not measure GPU completion time or physical phone performance.
