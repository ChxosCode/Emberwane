# Open Prairie assets

Open Prairie is an original, illustrative landscape. The soil, vegetation, relief and lighting response are artistic approximations. Selecting it preserves the astronomical site. Both landscapes use [registered panoramas and independent obstruction masks](panorama-production.md).

## Reproduce the artwork

The [generator](../tools/generate-prairie.mjs) uses a fixed seed (`0x9cbad4ab`) for a single full turn of rolling grassland. Periodic ridge profiles, branching trees, wind-swept stems and individual seed heads are rasterized offline on a transparent canvas. Stems crossing the join are painted on both sides. Stars, sky brightness, twilight and the meteor flash are rendered separately by the application.

In 7G.2 the original 7C foundation returns. The generator extracts the scientific mask before applying the painted terrain. It maps the [approved foreground](../tools/landscapes/prairie.png) into the southern view, with its contribution rising to 82% close to the observer. Outside that view, overlapping samples of grass with seed `0x73ec011` carry the same brushwork around the horizon. The direction of the grasses reverses on the opposite side. The trees and sky in the reference painting never enter the grass texture.

The project includes the baked files, so the application and the production build can use them directly. To verify the bake, run these commands from the project root with the development dependencies and matching Playwright Chromium headless shell installed.

```sh
node tools/generate-prairie.mjs --verify
```

To regenerate the three prairie outputs in [the landscape assets directory](../src/assets/landscapes), run `node tools/generate-prairie.mjs`. This replaces the prairie display textures and mask. The [shared production tool](panorama-production.md) generates the setup thumbnails separately. Review changes to the [landscape revision](../src/landscapes/registry.ts) and the obstruction tests if the silhouette changes. A different Chromium version or platform can change image encoding or rasterization. The bundled PNG determines the scientific obstruction at runtime.

## Files and angular registration

| Asset                    | Pixel dimensions | Purpose                                                     |
| ------------------------ | ---------------: | ----------------------------------------------------------- |
| `open-prairie-8192.webp` |      8192 × 1638 | Desktop display band                                        |
| `open-prairie-4096.webp` |       4096 × 819 | Reduced display band                                        |
| `open-prairie-mask.png`  |       8192 × 364 | Full-detail sky obstruction shared by both display variants |
| `prairie-preview.png`    |        720 × 100 | Illustrative crops for setup                                |

Azimuth increases clockwise from true north. North lies at the horizontal midpoint, south at the wrap. The display image covers +16° at the top through −56° at the bottom. This leaves room below the horizon for the widest downward framing. The [shader](../src/renderer/shaders/terrain.frag.glsl) samples prairie images top-down. Both the browser bitmap and ordinary image paths use that same orientation.

The canonical mask copies the top 364 rows from the uncompressed full-size raster. Those rows cover +16° through 0°. At each sample the CPU tests whether the alpha byte is at least 128. Small gaps between branches remain available even when display filtering softens a leaf. The packed mask occupies 372,736 bytes before column summaries. In revision 1, **97.07%** of the celestial hemisphere is clear and the highest obstruction is **7.12°**. This is a solid-angle measurement. It does not predict the number of meteors an observer will see.

Gold C.5.2 reduced the mask PNG from 155,125 to 52,839 bytes. Each original pixel has identical red, green and blue channels. The offline generator checks that equality and stores one shade and the original alpha in a standard 8-bit grayscale PNG with alpha. Both display bands still use the same mask. Compact and High encode the painted grassland in 415,714 and 1,369,784 bytes respectively.

The new PNG decodes to the same 11,927,552 RGBA bytes as the 7G.2 bake, including color values under fully transparent pixels. Their SHA-256 is `c0a7bafdceb7fbef00bd08b51454d3aa3c757339712de5e1ab2f9c9fea2bc3dd` in top-down row order. The [registry](../src/landscapes/registry.ts) pins the new file digest. The packed obstruction checksum remains `0x9fdbc165` at revision 1. The [registry tests](../src/landscapes/registry.test.ts) check dimensions, packed bits, sky coverage and horizon registration.

## Loading and lighting

At activation the [asset loader](../src/renderer/skyAssets.ts) uses the session quality preference and drawing dimensions. [Auto mode](panorama-production.md) selects a tier once per activation. A texture limit below 8192 forces Compact. Below a limit of 4096 the prairie switch fails safely. Devices that support the large texture use approximately 68 MiB for the RGBA8 display texture including mipmaps, compared with 17 MiB for the reduced version. These estimates exclude decoding and other rendering resources.

The replacement uploads before the renderer changes its active texture. A failed upload leaves the previous view intact. The current image remains available to rebuild graphics after an interruption. The [GPU regression](../e2e/prairie-rendering.spec.ts) checks failed allocation, repeated resource release and exact return to the original view.

The shader estimates sky exposure from the view direction and uses brightness variations in the grass to retain blade detail under illumination. The prairie uses a 1.4 millilux display reference and the valley uses 1 millilux. This difference affects only the response of the baked artwork. Numerical surface readings use the separately configured [reference plane](surface-physics.md).

## Optional foreground motion

[Grass motion](prairie-motion.md) changes how the existing opaque ground is sampled during playback. Both texture tiers use the same angular field and the original alpha. The mask remains byte-identical to 7D. The original [7F still comparison](visual-7f.csv) covers the wrap at south and a wider northern view of a faint Geminid.

## Historical 7D grass detail during a pan

To check the balance of detail, compare the ground in the previous and 7D High textures from row 400 to the bottom. Mean absolute horizontal luma difference between adjacent texels fell from 4.12 to 2.90 display levels. The standard deviation of mean luma across complete 32 × 32 blocks grew from 2.27 to 3.44. Fine contrast decreased while larger patches became more distinct.

A separate Chromium WebGL 2 check used the terrain shader with the flash, Moon and artificial glow disabled and faint gain set to one. For a level camera at 40° vertical field in a 1024 × 526 buffer, render at each of six bearings spaced 60° apart starting from north. Advance each by 0.02° and compare the bottom 187 rows. Average the absolute change in Rec. 709 weighted RGB display values over all paired pixels at each lighting setting.

| Sun vertical component | High, previous → 7D | Compact, previous → 7D |
| ---------------------- | ------------------: | ---------------------: |
| −0.50 · night          |       0.917 → 0.582 |          0.775 → 0.469 |
| −0.08 · twilight       |       1.798 → 1.142 |          1.521 → 0.920 |
| +0.40 · daylight       |       5.848 → 3.720 |          5.029 → 3.033 |

The table measures sensitivity to a small camera rotation. It includes real scene movement and sampling effects. Use a continuous pan to judge visible shimmer.
