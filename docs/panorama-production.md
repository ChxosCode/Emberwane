# Landscape previews and asset checks

Emberwane ships [Mountain Valley](../tools/generate-valley.mjs) and [Open Prairie](prairie-assets.md). Both use local panoramas. **Explore → Compare landscapes** shows the same meteor through their different silhouettes. The [landscape guide](landscapes.md) covers live switching and visibility.

## Display quality

| Landscape                 | Display image |       Mask | Estimated texture with mipmaps |
| ------------------------- | ------------: | ---------: | -----------------------------: |
| Mountain Valley · Compact |   4096 × 1020 | 8192 × 816 |                      21.25 MiB |
| Mountain Valley · High    |   8192 × 2040 | 8192 × 816 |                       85.0 MiB |
| Open Prairie · Compact    |    4096 × 819 | 8192 × 364 |                       17.1 MiB |
| Open Prairie · High       |   8192 × 1638 | 8192 × 364 |                       68.3 MiB |

Both equirectangular bands cover one full turn with true north at the center and the texture join at south. **Landscape details → Landscape quality** offers Auto, Compact and High for both sites. At activation Auto counts viewport pixels, multiplying by device pixel ratio squared with the ratio capped at 2. The Compact threshold is 700,000 pixels on a fine pointer or two million on a coarse pointer. Rotating a device does not start a transfer.

High needs an 8192-pixel texture limit. Devices supporting textures from 4,096 to 8,191 pixels use Compact. A failed High allocation can also fall back once to Compact. The canonical mask stays fixed at either quality. Loading or validation errors preserve the previous scene. The [controller](../src/observer/useLandscape.ts) keeps the selected quality in memory for the session.

## Horizon integrity

The [horizon loader](../src/observer/horizon.ts) verifies the PNG digest and dimensions from the [landscape registry](../src/landscapes/registry.ts). After the canvas reads the alpha channel in strips, an FNV-1a checksum of the packed binary obstruction catches incomplete readback. The [independent PNG fixture](../src/landscapes/maskFixture.ts) verifies the packed reference in tests. Update both values when changing a silhouette and review the obstruction revision.

The [shared mask writer](../tools/landscapes/mask-png.mjs) checks that the color channels agree and writes the original grayscale and alpha values. In Gold C.5.3 this reduced the Mountain Valley PNG from 589,994 to 328,518 bytes. All 26,738,688 decoded RGBA bytes matched the previous mask, including color under transparent pixels. Its decoded SHA-256 is `3be5e836078de1994156afbf7f639c40fc9f241154220ec20e7d30c85dba4a7d`. The packed checksum remains `0xd0c23628`. Both display images are unchanged.

[Canvas readback](../src/observer/terrain.ts) writes obstruction bits directly from each strip. A sample is blocked at alpha 128 or higher. The [summary](../src/landscapes/obstruction.ts) scans eight neighboring columns together when rows align to whole bytes. A repeated byte cannot start or end a blocked interval. The scan visits the first row, each change and the closing boundary, then integrates each column in its original order. Raw and unaligned masks still use every row. The [independent reference](../src/landscapes/obstruction.test.ts) checks every interval against a full scan.

A read exception retains one verified image for Retry. Invalid images and damaged silhouettes require a fresh request. Cancel releases the candidate. The committed bitmap remains available for graphics recovery. The direct fictional demo prepares its first horizon on entry to astronomical settings or an astronomical example.

## Mountain Valley · 7G.2

The [offline bake](../tools/generate-valley.mjs) maps the approved southeast view into world angles. The [original ridgeline](../src/landscapes/fixtures/ridgeline-v1.png) supplies the opening and the interior tree line. The generator removes the old vertical projection and maps the painted ridge detail through the V13 camera. It compensates for the reference dawn exposure so the live sky can still light the terrain. The northern and western ranges use their own [painted sources](../tools/landscapes/README.md).

Each range drops behind its neighbor along the joins. The generator combines the two coverages and adds three separate stands of firs. A large pine near 180.28° spans the texture wrap and preserves the southern Geminid demonstration. Color samples of the lower meadow overlap below the camera's original view. The simulator continues to compute the sky, illumination and meteor activity at runtime. It loads only the active WebP tier and canonical mask for a scene.

The valley now uses appearance revision 5 and obstruction revision 4. The bake straightens two hooked treetops in the fir painting and smooths the change in scale across the southern trunk. Inspect the three groups at 66°, 180° and 299° azimuth, 12° elevation and 38° vertical field. Both display tiers and the scientific mask use the same corrected silhouette. The camera still gives vertical lines their natural perspective when looking up.

The 8K valley band spans +36° to −54°. Its first 816 rows supply the alpha mask above the horizon. The original 120° silhouette remains a regression fixture. The [prairie](prairie-assets.md) retains appearance revision 4 and obstruction revision 1. The masks contain 1,411 and 1,043 columns respectively with an opening below a higher obstruction. In the closest pair of 120° sectors, the mean absolute difference between one-degree skyline bins is 3.50° for the valley and 0.88° for the prairie.

## Compare the live render with the approved paintings

Run the following with the original 7G.1 gallery at `visual-baselines/7g1/`. Use fresh output directories. The comparison also accepts `--source <path>` for an unpacked 7G.1 gallery. If source coverage masks are absent, it reports differences below the geometric horizon and identifies that area in the measurements.

```sh
npm run baseline -- --landscapes --stills --out visual-baselines/painted
npm run review:landscapes -- --baseline visual-baselines/painted --out visual-baselines/art-review
```

Open `visual-baselines/art-review/index.html`. The [comparison](../tools/visual/landscapeReview.mjs) verifies the time, camera, appearance, sky settings, dimensions and source hashes. It includes the original, previous, approved and live images. The [art direction guide](landscape-art-direction.md) explains the measurements.

## Reproduce the setup previews

The [preview tool](../tools/panoramas.mjs) uses the registered projection and heading for each panorama. The setup thumbnails show the same north-facing 158.4° × 22° crop. Chromium samples at four times the output resolution on each axis and downsamples in linear light weighted by coverage. The output is a pair of transparent 720 × 100 PNGs.

```sh
npm run check:panoramas
npm run check:panoramas -- --verify
node tools/generate-valley.mjs --verify
node tools/generate-prairie.mjs --verify
```

The first command checks the shipped images, dimensions, mask digests, upper edges, ground coverage, texture budgets and seam scores. Each alpha must agree exactly with its mask at High and within one code of the 2 × 2 average at Compact. Both bands share the same seam test. The join must stay within 1.25 times the 99th percentile of neighboring-column differences for both color and coverage. The second command regenerates both thumbnails in memory and compares their encoded bytes. The last two verify the baked panoramas and masks. Encoding can vary across platforms and browser versions.

To replace the two thumbnails after a deliberate artwork change, run `npm run bake:panoramas`. The command writes only the previews. Run either generator without `--verify` to replace its display bands and mask. Review the [registry](../src/landscapes/registry.ts) before accepting any change to the image, projection or silhouette.

## Review the full turn

Run `npm run study:visual -- --scenes V13,V11,V12,V07` and open the resulting `index.html`. On V13, **Pan → Play both** turns the camera from 120° around to 120° over nine seconds. The sky clock holds at 08:03:48.871 and 12:54:00 UTC in the two recordings. For exact camera registration select stills at 0°, 120°, 240° or 179.75°, 180° and 180.25° across the southern join. The viewer uses equal camera angles and independent video timestamps.

V11 and V12 compare both landscapes with identical stars. V07 keeps the same observer and Geminid at 180.28° and 12.44° altitude. The [7G.2 baseline](visual-7g2.csv) preserves the 7B.2 prairie counts of 632 pixels at +10 and 122 at +50 in the central crop. The new valley completely hides this event. The full frame matches the no-flight background. The original obstruction mask is still exercised by the direct-light and gap tests.

## Fireball and motion checks

In the [7E study](environmental-contrast.md), use the registered V15 sky at 185.8° azimuth and 15° altitude. The new exposed rock lies at 186.75° and 7°, and the valley foreground stays at 185.8° and −8°. Both meadow samples use 185.8° with elevations of −2.5° and −5.5°. The new desktop peak increases in display luma are 13.63 in the sky, 56.64 on rock and 0.01 in the shaded foreground. The two prairie samples rise by 47.28 and 45.37. Both landscapes match their flash-off controls when the shutter clears.

The new [grass comparison](prairie-motion.md) changed zero desktop pixels at or above −8° in every scene. With motion enabled the mean absolute change in the lower field is 0.54 display levels at night and 2.95 by day. V07 and Mountain Valley remained identical over the full frame.

## Validation and performance

The earlier 7D production preview on Apple M5, Chromium 160 and ANGLE Metal at 1280 × 800 CSS pixels and DPR 2 sustained 60 catalog draws per second through the 72-frame turns. The 1× fireball replays also advanced at 60 frames per second over 240 callbacks each.

| Landscape and tier        | Illuminated turn p95 | Replay p95 | Active display mip allocation |
| ------------------------- | -------------------: | ---------: | ----------------------------: |
| Mountain Valley · High    |              18.2 ms |    17.3 ms |                     85.00 MiB |
| Mountain Valley · Compact |              17.4 ms |    17.6 ms |                     21.25 MiB |
| Open Prairie · High       |              17.4 ms |    17.2 ms |                     68.24 MiB |
| Open Prairie · Compact    |              17.3 ms |    17.4 ms |                     17.05 MiB |

Switching between the two High images briefly requested **153.24 MiB** of RGBA8 mip storage. Each completed swap left one panorama texture. These figures exclude driver overhead, decoded sources, masks and other WebGL resources. Compact uses much less memory. Timings describe short desktop runs. Phone-sized browser tests cover layout and tier selection only.

- Run `npm test -- src/landscapes` and `npm run bench:landscapes` for the projection, solid-angle and meteor obstruction comparisons.
- Run `npm run test:e2e -- e2e/panorama-quality.spec.ts e2e/landscape-controls.spec.ts e2e/landscape-replay.spec.ts e2e/prairie-rendering.spec.ts` for setup, tier changes, failure recovery, mobile interaction and replay.
- Build with `npm run build` and start `npm run preview`. In a second terminal, run `npm run bench:panoramas` with `-- <preview-url>` if the preview uses a different address. The [probe](../tools/bench-panoramas.mjs) measures loading, texture allocation, panning and an advancing fireball replay at both resolutions of both landscapes. Use `DPR=1` for standard display density.
