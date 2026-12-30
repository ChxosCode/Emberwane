# Emberwane — third-party notices

All rights reserved in Emberwane’s original code, artwork and branding. This reservation applies only to rights held by Emberwane’s authors. Third-party works and adaptations covered by the licenses below retain their own terms. No endorsement by any contributor or institution is implied.

In Emberwane, open **Help → How the model works → Credits and licenses** for the full texts. File paths below are relative to the app’s home URL.

## Software and fonts

[Software licenses](https://github.com/ChxosCode/Emberwane/blob/main/public/licenses/npm-dependencies.txt) (`licenses/npm-dependencies.txt`) contains package versions, copyright notices and license texts for the application’s dependency tree and selected build helpers.

- Vue, Three.js and Astronomy Engine use the MIT license.
- Lucide Vue uses the ISC license and includes MIT notices for icons derived from Feather by Cole Bemis.
- Outfit is copyright 2021 [The Outfit Project Authors](https://github.com/Outfitio/Outfit-Fonts). Fontsource distributes the variable font under the SIL Open Font License 1.1 (`licenses/OFL-1.1.txt`).

## Places

Emberwane adapts the [GeoNames geographic database](https://download.geonames.org/export/dump/readme.txt) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (`licenses/CC-BY-4.0.txt`). The offline city index combines `cities5000` and `admin1CodesASCII`, selects names and aliases, groups regions and time zones, normalizes search terms and compresses records. Coordinates and elevations are representative. Missing elevations use terrain estimates or zero.

## Stars and constellations

The following source data and Emberwane adaptations are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (`licenses/CC-BY-SA-4.0.txt`).

- **Stars** — David Nash (Astronexus) compiled the [HYG 4.1 stellar database](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT). Emberwane selected 8,870 stars, retained positions, brightness and color information, and created an identity table keyed by Hipparcos number. See the [catalog selection](https://github.com/ChxosCode/Emberwane/blob/main/docs/catalog.md).
- **Constellation figures** — [Stellarium’s team](https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/description.md#authors) created the [Modern sky culture](https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/index.json). Emberwane extracted constellation codes, names and line sequences, added Latin genitives and two HYG reference positions, and excluded the separately licensed illustrations. See the [navigation data notes](https://github.com/ChxosCode/Emberwane/blob/main/docs/sky-catalog.md).

## Historical comets

- J. D. Giorgini and the JPL Solar System Dynamics Group, [NASA/JPL Horizons On-Line Ephemeris System](https://ssd.jpl.nasa.gov/horizons/), data retrieved 2026-12-28. Emberwane samples and interpolates apparent geocentric positions and geometric heliocentric states for C/1995 O1 (Hale-Bopp), C/2006 P1 (McNaught) and C/2020 F3 (NEOWISE). All calculations run offline.
- Brightness estimates adapt published fits by the German Comet Section (VdS/FGK) for [Hale-Bopp](https://fg-kometen.vdsastro.de/koj_1997/c1995o1/95o1_aus.htm), [McNaught](https://fg-kometen.vdsastro.de/koj_2006/c2006p1/06p1eaus.htm) and [NEOWISE](https://fg-kometen.vdsastro.de/koj_2020/c2020f3/20f3eaus.htm). Date ranges with nearby reports derive from the April 1997 International Comet Quarterly and the [Comet Observations archive](https://www.shopplaza.nl/astro/cometobs/). Individual records remain outside the app.
- Tail appearance draws on [Price et al. (2019)](https://doi.org/10.1016/j.icarus.2018.09.013) and [Afghan et al. (2024)](https://doi.org/10.3847/PSJ/ad856b). The coma contrast model adapts [Crumey (2014)](https://doi.org/10.1093/mnras/stu992). Emberwane’s visualizations and visibility estimates are illustrative.

## Meteor observations

The observational datasets below and Emberwane’s adapted data series are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (`licenses/CC-BY-4.0.txt`).

### Global Meteor Network

Emberwane uses the Global Meteor Network’s [annual flux tables](https://globalmeteornetwork.org/flux/) and [trajectory summaries](https://globalmeteornetwork.org/data/).

- **Geminids** — Emberwane resampled, averaged, normalized and tapered the 2020 and 2021 flux profiles. December trajectories from those years supplied the [flight calibration medians](https://github.com/ChxosCode/Emberwane/blob/main/docs/flight-model.md). The 2022 data provided a comparison.
- **Perseids** — The published 2020 peak sets the flux scale. The 2021 outburst provides a comparison. Emberwane combined and smoothed 2022–2024 observations to derive the annual shape and fitted the flight model to August trajectories from those years. The 2025 data provide an independent check. See the [flux sources](https://github.com/ChxosCode/Emberwane/blob/main/tools/perseids/sources/manifest.json) and [flight sources](https://github.com/ChxosCode/Emberwane/blob/main/docs/perseids/flight-sources.json).

GMN acknowledges support for data collection from NASA’s Meteoroid Environment Office through cooperative agreement 80NSSC21M0073 with the Western Meteor Physics Group. The methodology is described by Vida et al. in the [2021 network paper](https://arxiv.org/abs/2107.12335) and [2022 optical flux paper](https://doi.org/10.1093/mnras/stac1766).

### Geminid light curves

Tomáš Henych, Jiří Borovička, David Čapek, Vlastimil Vojáček, Pavel Spurný, Pavel Koten and Lukáš Shrbený, [Supporting Data for “Geminids are initially cracked by atmospheric thermal stress”](https://doi.org/10.5281/zenodo.17868508), version 1. Copyright (C) 2025 The Authors.

For the [offline thermal comparison](https://github.com/ChxosCode/Emberwane/blob/main/docs/observed-thermal.md), Emberwane selected 14 video events, combined station measurements, changed units and reference origins, calculated widths and added model inputs.

## Imagery

- **Milky Way** — Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization Studio, [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851/). The background uses Gaia Data Release 2 from ESA/Gaia/DPAC. Emberwane filtered the January 2021 corrected Galactic projection, converted it to a [local display map](https://github.com/ChxosCode/Emberwane/blob/main/docs/milky-way.md) and adjusted its contrast.
- **Moon** — [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), NASA Scientific Visualization Studio, Ernie Wright and Noah Petro (NASA/GSFC). The kit draws on Lunar Reconnaissance Orbiter camera and laser altimeter data. Emberwane uses NASA’s unmodified 2025 2K color mosaic, based on the LROC wide-angle camera mosaic from Arizona State University.

See [NASA’s media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) for NASA content and third-party material it incorporates.

## Color science

The International Commission on Illumination (CIE), Vienna, published the [1931 standard observer color-matching functions](https://doi.org/10.25039/CIE.DS.xvudnb9b) in 2019 (CIE 018:2019, Table 6). Emberwane extracted the 401 XYZ triples from 380 through 780 nm in 1 nm steps, without interpolation, from [Colour 0.4.7](https://github.com/colour-science/colour/blob/v0.4.7/colour/colorimetry/datasets/cmfs.py). The [CIE dataset](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv_metadata.json) and this subset are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Colour is copyright 2013 Colour Developers. The [BSD 3-Clause notice](https://github.com/ChxosCode/Emberwane/blob/main/public/colour-LICENSE.txt) is included separately as `colour-LICENSE.txt`.

Additional references include the [International Meteor Organization calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf), [NIST spectral tables](https://physics.nist.gov/PhysRefData/Handbook/), [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and [W3C color conversion matrices](https://www.w3.org/TR/css-color-4/#color-conversion-code).
