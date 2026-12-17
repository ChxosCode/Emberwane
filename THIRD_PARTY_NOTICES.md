# Emberwane — third-party notices

Inventory based on the repository reviewed on 2026-12-17. Third-party material remains subject to its own terms. Nothing in this notice grants rights to Emberwane's independently authored code, branding or artwork. No project-wide license is selected here.

## Software and fonts

Direct runtime dependencies (locked versions): Vue 3.5.47 (MIT), Three.js 0.187.0 (MIT), Astronomy Engine 2.1.19 (MIT), @lucide/vue 1.91.0 (ISC; retain any additional upstream notices), @fontsource-variable/outfit 5.3.1 (OFL-1.1). Development and indirect packages also declare MIT, ISC, Apache-2.0, BSD-2-Clause, BSD-3-Clause and MPL-2.0. These identifiers are metadata, not substitutes for actual copyright notices.

See `public/licenses/npm-dependencies.txt` after running the included generator against the installed lockfile dependencies. Preserve all upstream license and NOTICE files, including font-specific copyright and reserved font names. Review embedded third-party notices in bundled packages separately.

## Astronomical catalogs — CC BY-SA 4.0

- **HYG 4.1 stellar database**, David Nash (Astronexus): https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT . Emberwane filters and transforms the catalog into 8,870 stars and a HIP-indexed identity table (`src/assets/catalog-hyg41.csv`, `src/assets/stellar-identities.csv`). These adaptations retain CC BY-SA 4.0. See https://github.com/ChxosCode/Emberwane/blob/main/docs/catalog.md .
- **Stellarium Modern sky culture**, Stellarium contributors: https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/index.json . Emberwane extracts names, codes and HIP line sequences, adds Latin genitives and two HYG reference positions, and omits other sky culture material. `src/assets/constellation-figures.json` retains CC BY-SA 4.0 as documented. Verify and retain all named contributors and original notices from https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/description.md#license . See https://github.com/ChxosCode/Emberwane/blob/main/docs/sky-catalog.md .

License: https://creativecommons.org/licenses/by-sa/4.0/ (full text in public/licenses/CC-BY-SA-4.0.txt). No additional restrictions are imposed on these adapted datasets.

## Meteor observations — CC BY 4.0

- **Global Meteor Network (GMN)**: https://globalmeteornetwork.org/flux/ and https://globalmeteornetwork.org/data/ . Geminid flux data (2020–2021) resampled, averaged, normalized and tapered; Perseid flux (2020–2025) and trajectory data summarized and fitted by Emberwane. GMN acknowledges NASA Meteoroid Environment Office and Western Meteor Physics Group support under agreement 80NSSC21M0073. References: https://arxiv.org/abs/2107.12335 and https://doi.org/10.1093/mnras/stac1766 . Exact source manifests: https://github.com/ChxosCode/Emberwane/blob/main/tools/perseids/sources/manifest.json and https://github.com/ChxosCode/Emberwane/blob/main/docs/perseids/flight-sources.json .
- **Supporting Data for “Geminids are initially cracked by atmospheric thermal stress”**, version 1 (2025), Tomáš Henych, Jiří Borovička, David Čapek, Vlastimil Vojáček, Pavel Spurný, Pavel Koten and Lukáš Shrbený: https://doi.org/10.5281/zenodo.17868508 . Emberwane selects video events, combines station series, changes units and origins, derives widths and adds input parameters. See https://github.com/ChxosCode/Emberwane/blob/main/docs/observed-thermal.md .

License: https://creativecommons.org/licenses/by/4.0/ (full text in public/licenses/CC-BY-4.0.txt).

## Imagery

- **Deep Star Maps 2020**, Ernie Wright (STC), NASA/Goddard Space Flight Center Scientific Visualization Studio; Gaia DR2 data from ESA/Gaia/DPAC. https://svs.gsfc.nasa.gov/4851/ . Galactic projection corrected January 2021; Emberwane filters, converts and adjusts contrast for `src/assets/milky-way.bin`. See https://github.com/ChxosCode/Emberwane/blob/main/docs/milky-way.md .
- **CGI Moon Kit**, Ernie Wright, NASA Scientific Visualization Studio, based on Lunar Reconnaissance Orbiter camera and laser altimeter team data. https://svs.gsfc.nasa.gov/4720/ . Unmodified 2025 2K color mosaic `src/assets/lunar-surface.jpg`.

NASA media guidance: https://www.nasa.gov/nasa-brand-center/images-and-media/ and https://svs.gsfc.nasa.gov/help/ . Verify asset-specific and ESA/Gaia terms before treating imagery as unrestricted. No endorsement is implied.

## Color science and other references

- Colour 0.4.7: https://github.com/colour-science/colour/tree/v0.4.7 . Existing `public/colour-LICENSE.txt` contains the BSD-3-Clause notice and must be retained. Underlying CIE 018:2019 Table 6 data: https://doi.org/10.25039/CIE.DS.xvudnb9b . Verify the underlying dataset terms separately.
- International Meteor Organization calendar: https://www.imo.net/files/meteor-shower/cal2026.pdf . NIST spectral tables: https://physics.nist.gov/PhysRefData/Handbook/ . JPL Horizons: https://ssd.jpl.nasa.gov/horizons/ . W3C color matrices: https://www.w3.org/TR/css-color-4/#color-conversion-code . These are references; no blanket license is asserted for copied material.

## Scope

This notice is not a certification of compliance. Preserve existing source-level notices and verify upstream terms, original landscape and logo provenance, offline Python dependencies, copied code and production bundle contents. See the installation checklist for outstanding items.
