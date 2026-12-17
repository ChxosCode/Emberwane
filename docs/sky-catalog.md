# Constellation figures, regions and stellar identities

## What the guides represent

The [IAU recognizes 88 constellation regions](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx). A point on the celestial sphere belongs to a region even in a gap between stars. Connections between particular stars are a drawing convention. Emberwane uses the Modern figures from Stellarium. A line can cross a regional boundary.

For example, HIP 30665 lies in Gemini while serving as a guide vertex for Monoceros. Serpens has two separate figure paths under one name. Emberwane preserves their separation. A meteor's apparent position and its shower's radiant can lie in different constellations.

The [region adapter](../src/astronomy/constellations.ts) accepts a J2000 direction or J2000 equatorial angles in degrees. It converts right ascension to hours for [Astronomy Engine's Constellation function](https://github.com/cosinekitty/astronomy/tree/master/source/js#Constellation), which transforms the coordinates to the historical B1875 reference for the boundary lookup. The resulting three-letter code joins to the standard Latin name. The name on a selected star comes from a separate, HIP-indexed record. The stellar region codes agree with this boundary lookup for all 8,870 bundled stars.

## Data and attribution

The checked-in navigation files are adaptations under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Both sources and the license are also identified in the files. Keep the source credits and license with redistributed data.

- [stellar-identities.csv](../src/assets/stellar-identities.csv) adapts [HYG 4.1 by David Nash, Astronexus](https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md). The selected fields are the Hipparcos identifier, constellation code, separate Bayer and Flamsteed values, and proper name. The selection and order follow the existing [visual catalog](catalog.md).
- [constellation-figures.json](../src/assets/constellation-figures.json) adapts [Stellarium's Modern data](https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/index.json), with [credits and license](https://github.com/Stellarium/stellarium/blob/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/description.md#license). Emberwane retains the codes, names and HIP line sequences, adds Latin genitives and two HYG reference positions, and excludes artwork, boundary polygons, asterism lines and sky-culture text.

The figures contain **219 separate polylines and 696 unique segments** between 711 distinct HIP vertices. Two HYG records are just beyond the catalog limit. HIP 30665 (V +6.60) and HIP 33165 (V +6.65) supply coordinates only. They have no stellar buffer slot, point rendering, search entry or Recovery weight. The 709 other vertices use the same star records as the observer. All records use the catalog's J2000 positions, with the same limitations on proper motion, multiplicity and variability.

## Finding an object

[Identity lookup](../src/astronomy/identities.ts) joins records by HIP and records each star's original array index. Display preference is proper name, Bayer designation, Flamsteed number, then HIP. The HYG proper-name field includes 351 values. These follow the pinned HYG edition and can differ from current naming conventions. There are 1,503 Bayer and 2,483 Flamsteed values, with 3,055 records having at least one of the two. Using the separate fields recovers 24 stars whose older combined field is empty.

- Try **Castor**, **α Geminorum**, **Alpha Gem**, **Alp Gem**, **66 Gem**, **HIP 36850** or **36850**. All resolve to the same object.
- **Alpha Centauri** can match two stellar records. Use **α¹ Centauri** or **α² Centauri** to choose a component. A plain digit works in place of a superscript.
- **Big Dipper** and **Little Dipper** lead to Ursa Major and Ursa Minor respectively. **Orion’s Belt** leads to the whole Orion figure. **Southern Cross** finds Crux.
- Matching ignores case, accents, whitespace and punctuation. Exact matches lead prefixes, followed by substring matches of three or more characters. Equally ranked stars sort by visual magnitude and then HIP. No visibility or camera filter removes a stellar identity from search.

Names and connections are local. The alias index is built only on the first query. The two source files total about 48 KiB with ordinary gzip compression. No catalog network service is required during observation.

## Reproduction and validation

The [generator](import-identities.py) verifies both source SHA-256 digests and checks the selected HIP identifiers against the current catalog before writing the two navigation files. It uses Python 3 and the project's installed Prettier. Normal application builds use the checked-in data.

```sh
python3 docs/import-identities.py
npm test -- src/astronomy/identities.test.ts
```

For an offline regeneration pass the [HYG CSV](https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv) and the [pinned Modern JSON](https://raw.githubusercontent.com/Stellarium/stellarium/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern/index.json) in that order.

```sh
python3 docs/import-identities.py /path/to/hygdata_v41.csv /path/to/index.json
```

The [tests](../src/astronomy/identities.test.ts) check catalog order, all region assignments, RA wrap, both celestial poles, positions on either side of a boundary, the two extra vertices, every connection, all 88 names and abbreviations, partial catalogs and ambiguous aliases.
