# Sky Map stars

The [local catalog](../src/assets/catalog-hyg41.csv) is an adaptation of the [HYG 4.1 stellar database](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT), compiled by [David Nash (Astronexus)](https://github.com/astronexus). The source and this filtered CSV are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit and license links also appear in the CSV header.

## Runtime integrity

The [production loader](../src/renderer/catalog.ts) requires the pinned SHA-256 digest, all 8,870 records and unique HIP identifiers. Retry bypasses a failed cached copy. Keep the source CSV at LF line endings. A deliberate catalog revision requires a reviewed update to the digest, count, identification joins and Recovery references. The standalone parser still accepts smaller scientific fixtures.

## Selection

Emberwane keeps the 8,870 records that have Hipparcos identifiers and apparent visual magnitude V ≤ +6.5. It retains the Hipparcos identifier, right ascension in hours, declination in degrees, apparent V magnitude and B−V color index. This excludes the Sun and avoids drawing additional non-Hipparcos entries at the positions of unresolved multiple stars. The selection is a brightness reference, with no guarantee of catalog completeness, angular resolution or dark-sky detectability.

The [HYG field definitions](https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md) specify equinox and epoch J2000. The loader multiplies right ascension by 15 to obtain degrees. The sky renderer rotates each resulting equatorial unit vector into the observer's local frame. It ignores stellar proper motion, parallax and variability. Castor, Pollux and Polaris now come from the same selection as the other stars.

## Display

A catalog magnitude V corresponds to relative intensities proportional to `10^(-0.4 V)`. The [stellar renderer](stellar-rendering.md) uses its own compressed display profile and B−V palette. The original [meteor response](../src/renderer/catalog.ts) is unchanged. This is an approximate visual comparison across two different photometric passbands.

Both Natural and Detailed draw the same catalog in HIP order. No additional synthetic point sources appear in astronomical observations. Three stars without a measured color index receive a neutral tint. The separate fictional demo keeps its original hemisphere, halos and diffraction spikes.

See [stellar identities and constellation figures](sky-catalog.md) for the separate names, designations, guide-only vertices and sky-region lookup used in navigation.

## Reproducing the subset

Normal development and production use the checked-in CSV. To regenerate it, run `python3 docs/import-catalog.py` from the repository root. The [import script](import-catalog.py) retrieves the archived CSV, verifies its SHA-256 checksum and filters it in memory using the Python standard library. Run `npm test -- src/renderer/catalog.test.ts` to check unique positions and identifiers, selected reference stars and the display response.
