# Sky Map illumination

The [optical model](optics.md) supplies atmospheric transmission and directional sky brightness. The renderer uses those values to show contrast on an ordinary display. Human sightings belong to the reference observer. A low probability or a missed sighting never deletes a rendered meteor. Changes to the reference observer's sensitivity, limiting magnitude, seed or direction leave pixels unchanged.

[9G directional aurora light](aurora-controls.md#rendering-and-landscape-response) adds a separate 180 × 61 RG16F texture only when configured. Each channel carries a fixed UTC sample. Shaders interpolate linear luminance to update contrast. The clear background below remains cached independently.

New skies add [Phase B directional radiance](clear-sky.md#rendering) before the disk and Galactic layers. The original optical revision keeps the gradients and colors used by the archived visual references. Both share the calibrated V-band readings and direct-light exposure integrator.

## From observing conditions to the GPU

[Illumination](../src/renderer/illumination.ts) samples the optical model at 90 azimuths and 31 elevations when the directional background changes. A half-float texture stores sky magnitude per square arcsecond and the fractions of the total radiance due to moonlight, sunlight and artificial light. The physical model adds these terms in linear units before converting the total to magnitudes. The shader interpolates the resulting display inputs across the sky, wrapping at true north. The CPU inspector samples the model directly at the requested angle.

A second half-float texture stores atmospheric loss in magnitudes. It has 256 elevations, spaced quadratically for more samples close to the horizon. It updates only when the extinction coefficient changes. The catalog also uses a 90 × 31 half-float table of directional stellar thresholds with fixed observer sensitivity. All three textures support linear filtering in WebGL 2, including the [8-bit fallback for flight accumulation](flight-rendering.md). Panning, follow mode and zooming reuse the tables while the environment is unchanged.

When both the old and new snapshots have no scattered sunlight or moonlight, sky brightness depends only on elevation, zenith sky magnitude and extinction. If the two settings are unchanged, the renderer reuses both the brightness and stellar threshold textures. It still updates the positions, sizes and phase of the celestial disks. The [renderer tests](../src/renderer/illumination.test.ts) compare both tables with a fresh evaluation through changes of UTC, twilight, moonlight and observing conditions.

The [optional fireball flash](illumination-rendering.md) adds a separate transient texture. While a flash is active, the renderer places the catalog into the background before compositing the flash at the fractional flight time. Panning a paused view reuses the transient field. The physical measurements remain independent of both meteor and atmospheric display gain.

## Stars and meteors

1. The star catalog supplies magnitudes above the atmosphere. The [stellar renderer](stellar-rendering.md) adds the loss from the altitude table to V magnitude before integrating its display profile. Stars under the horizon or behind either visible disk are hidden.
2. The [flight exposure integrator](../src/simulation/flights/exposure.ts) applies transmission directly to the range-corrected intensity at every sample, before integrating the head and wake. Its optional fifth argument is extinction in magnitudes per air mass. Omit it to reproduce the transparent 2C reference. The renderer passes the current coefficient.
3. [Shared GLSL](../src/renderer/shaders/illumination.glsl) gives distant stars and Classic meteors a warmer tint. The display factors for red, green and blue are 1, 2^(−0.105 A) and 2^(−0.25 A) for atmospheric loss A in magnitudes. [Spectral meteors](emission-rendering.md) apply these factors to each sample on the CPU with luminance normalization, bypassing shader reddening. The half-float buffer carries the scalar intensity in alpha and the signed color sum in RGB. The composite shader divides RGB by the independent scalar and applies a single response curve. Wavelength-resolved atmospheric scattering remains future work.
4. With sky surface brightness S, display contrast uses a deficit D = max(0, 21.6 − S) and an exposure factor of approximately 10^(−0.4 a D). The coefficient a rises smoothly from 0.64 to 0.83 between deficits of 5 and 15. This compresses the range from dark night to daylight. The [Milky Way](milky-way.md) fades with directional sky brightness and reddens with extinction. Its appearance has no effect on the numerical grid. The [five planets](planets.md) use a separate point-source layer. **Enhanced** multiplies meteor light by 40 before display response. Visual magnitudes, probabilities and counts retain their original values.

## Lunar and solar disks

The [sky shader](../src/renderer/shaders/sky.frag.glsl) resolves both disks independently of the coarse sky texture. It uses the topocentric Moon direction and angular radius to intersect a sphere, then projects its outward normal onto the Moon-to-Sun direction. This orients the bright limb naturally as the camera moves. A [Moon-fixed color map](moon-and-atmosphere.md) follows the rotating lunar axes. The Sun uses the local direction and a radius angle based on geocentric distance and the [IAU nominal solar radius of 695,700 km](https://www.iau.org/common/Uploaded%20files/IAUGA2015-Resolution-B3-recommended-nominal-conversion.pdf#page=2).

[Sun and Moon scale](apparent-scale.md#integration) defaults to Enhanced unless the browser has an explicit choice. Enhanced changes the displayed disk radii and solar glare independently of meteor brightness. The lunar shader maps a ray inside the enlarged disk back to the physical sphere before sampling its surface and phase. The [cloud composite](../src/renderer/clouds/highlights.glsl) applies the direct beam once at each displayed ray. The landscape, cloud lighting and visibility estimates use the physical sources throughout.

The narrow halos, night palette, deep twilight blend and mountain haze include artistic approximations. The [lunar eclipse model](lunar-eclipses.md#what-the-model-calculates) shades the mapped Moon at its physical scale and reduces ambient and direct moonlight. Crater relief remains outside this model. The optional [landscape response](landscape-rendering.md) can illuminate the terrain during an inspected flight. The [active panorama](landscapes.md) draws with filtered alpha while scientific obstruction uses its canonical mask. The fictional demo keeps its original sky, stars and terrain colors.

## Reproducible visual checks

Use the Chicago site and UTC times below. Choose a narrow field of view to examine the Moon. Angles are rounded.

| UTC              | Azimuth | Elevation | What to look for                                                         |
| ---------------- | ------: | --------: | ------------------------------------------------------------------------ |
| 2026-12-14 00:30 |    225° |       18° | Waxing crescent, about 20% illuminated                                   |
| 2024-12-14 08:00 |    265° |       46° | Near-full Moon with a cool scattering halo                               |
| 2026-12-14 08:00 |    180° |       24° | Dark sky. Change the zenith brightness from 21.7 to 17 to see stars fade |
| 2026-12-14 13:15 |    120° |       23° | Sunrise glow behind the mountain ridge                                   |
| 2026-12-14 17:00 |    169° |       24° | Daylight and bright southern sky                                         |

The [illumination tests](../src/renderer/illumination.test.ts) cover disk coordinates, phase, directional texture values, interpolation, overrides and cache invalidation. [Exposure tests](../src/simulation/flights/exposure.test.ts) compare attenuated head and wake with finer quadrature and verify the instantaneous sample used by the fallback.
