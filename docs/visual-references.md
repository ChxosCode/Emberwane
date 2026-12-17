# Milestone 7A.2 · Observations and visual references

This is the evidence behind the [visual direction](visual-direction.md). Each comparison identifies a source, the closest Emberwane scene and a limit on what we can infer. No published event here is the particle being replayed in the simulator.

**Reading order.** First watch V02, V04 and V08 at 1× without looking at the times below. Then use the stills and controls from [7A.1](visual-baselines.md). The linked publications supply external observations. The [desktop CSV](visual-7a1.csv) records the simulation. The display measurements use that capture's 1280 × 800 pixels at DPR 1. Use them to explain past behavior. New designs may legitimately change them.

## 1. Motion before shape

**Human view · V01–V05.** The International Meteor Organization’s [visual observation guide](https://www.imo.net/observations/methods/visual-observation/major/observation/) asks observers to remember direction against the stars and estimate peak magnitude by comparison. Its shower association and color sections explain why near-radiant paths can look slow and short and why faint colors deserve little weight. Use a bright star as a reference for the first impression. Equal stellar and meteor magnitude need not produce equal peak pixel values in a moving exposure.

**Fixed and tracked cameras · V02, V04, V09.** [Western’s CAMO instrument page](https://aquarid.physics.uwo.ca/research/highres/camo.html) identifies a two-station example from Elginfield and Tavistock, 2009-09-11 at 04:04:33 UTC. The fixed wide-field system covers 21° at 20 frames/s. The same page describes a separate tracking system. Use the two-station example to think about viewpoint. A 50 ms frame interval tells us the cadence. It does not establish the exposure.

In [Weryk et al., Figures 4–5](https://physics.uwo.ca/~pwiegert/papers/2013Icarus.pdf#page=6), Figure 4 samples 18 separate events. Figure 5 follows the largest fragment of event `20120824_081141`, with 50 ms between illustrated snapshots. The authors report structure unresolved in the wide field. Their illustrative 100 m scale at 130 km spans about 0.044°. At screen center that is only **0.42 px** at the V02 field and **1.94 px** at the V09 field. This calculation projects a transverse scale bar using half the display height divided by the tangent of half the vertical field. The scale bar illustrates the effect of zoom. V09 has its own fragment geometry.

**Geminid photography.** Compare panels a and b of [Henych et al., Figure 1](https://arxiv.org/html/2512.14516v1#S2.F1). The bright all-sky crop of Geminid 5 shows a marked change of brightness along the path. The long, thin line for Geminid 21 combines many narrow-field video frames. Neither line specifies the shape or length of one real-time meteor head.

### What the existing clips show

The following are approximate times within the first 7A.1 WebMs, sampled around the events. A fresh recording can shift by a frame. Use the PNGs and manifest UTCs for exact comparisons.

| Clip              | Visible sequence                                                                                                                      | Question for the next comparison                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| V02 · 2.25–2.52 s | A compact source descends near center. Its glow is most conspicuous around 2.39 s. A slender remnant is easier to separate at 2.45 s. | Can the head lead the streak through maximum light without lengthening the fade?                     |
| V04 · 1.37–1.95 s | The head crosses down and slightly left. A thin upper-right trace remains as the bright center disappears around 1.87 s.              | Is direction still clear without tracking or slow motion?                                            |
| V08 · 1.00–1.83 s | The bright region expands and the surrounding field lifts substantially by 1.33–1.50 s. A small bright trace remains at 1.83 s.       | Can a brighter field carry more of the impression of power while retaining a compact leading source? |

At V02 peak the +10 screen-level footprint is 28 × 32 pixels. At +138 ms it is 4 × 14 pixels, and by +258 ms the entire PNG matches its no-flight control. The physical light ends about 76 ms after the selected peak. A trace still visible at +138 ms belongs to the short presentation history. It supplies no evidence for a persistent train.

V03 and V05 are especially useful controls. Their modeled received peaks are approximately +4.49 and +4.41 mag. Their head speeds at the selected frames are **12.93 and 0.94°/s**. The corresponding +10 footprints cover 77 and 75 pixels. A similar lit area can hide a thirteenfold speed difference. These scenes currently have single stills. A motion comparison needs replay of both, with the same gain and time scale.

## 2. Two real Geminid pulses

The most useful test of a proposed fade is whether it leaves dissimilar light histories distinguishable. From [Henych et al., Table 1](https://arxiv.org/html/2512.14516v1) and the [published observations](https://zenodo.org/records/17868508), these two events have nearly the same incident speed. The second peak is about ten times broader.

| Observed meteor |      Speed | Peak width at half maximum | −32.7 ms | −16.3 ms | Peak | +16.4 ms | +32.7 ms |
| --------------- | ---------: | -------------------------: | -------: | -------: | ---: | -------: | -------: |
| 22 · `22c13127` | 36.63 km/s |                   32.71 ms |    15.8% |    68.5% | 100% |    22.9% |     9.1% |
| 31 · `22c13196` | 36.69 km/s |                  346.13 ms |    83.9% |    95.5% | 100% |    88.7% |    75.2% |

The columns are **relative light within each meteor**. They say nothing about which would appear brighter on a display. The 32.71 ms peak is sampled sparsely. Do not interpret the decimal places as accuracy better than the camera cadence. Neither width describes total visible flight time or an optical wake.

To reproduce, use the [local observation series](../src/simulation/physics/observed-data.ts). Choose the first minimum magnitude of each series, keep the same station (local indices 2 and 0 respectively), then take the two adjacent measurements on either side. Subtract the peak timestamp and evaluate `100 × 10^(−0.4 × (m − m_peak))`. The widths are the supplied `fwhmS` values converted to milliseconds. These are two development cases. The other observing night remains held out.

**Credit.** Tomáš Henych, Jiří Borovička, David Čapek, Vlastimil Vojáček, Pavel Spurný, Pavel Koten and Lukáš Shrbený (2025), [supporting data, version 1](https://zenodo.org/records/17868508), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The table adapts the data by selecting stations, aligning peaks, converting magnitudes to relative light and rounding. See the [import and measurement conventions](observed-thermal.md#attribution-and-reproduction).

**Implication for V09.** The [fragmentation comparison](fragmentation-validation.md) predicts widths of 668.66 ms intact and 7.28 ms for a sudden dust release for event 22. Those are model differences. A long glow could hide one error and compound another. The [appearance study](appearance-validation.md) gives a complementary check. A timed split and a late erosion sample both span about 12.54 arcminutes at 16 ms exposure. Their instantaneous spans are 0 and 3.09 arcminutes. Use tracking to test physical lag before adding any apparent fragment spread.

## 3. Bright events and changing color

**Direct and reflected light · V08 and V15.** [Brown et al., Hamburg fireball, Figures 5–6](https://onlinelibrary.wiley.com/doi/full/10.1111/maps.13368) describes a period when the direct cameras saturated. From 2.5 to 4.2 s the authors recovered relative light from snow-covered roofs, correcting for camera gain with a local light. In Daniel McGhee’s paired frames in Figure 6 the previously dark sky lights up behind the house outlines. A stationary viewer can learn how bright the event was without seeing the head. Avoid transferring snow reflectance, camera gain changes or that event’s flare count to the simulated valley.

[ESA’s Cáceres event, 18 May 2024](https://www.esa.int/media-collection-pro/stunning-meteor-captured-by-esa-s-fireball-camera-in-caceres-spain) offers a useful extreme. Compare the narrow path against the very bright region and illuminated sky in the published lead image. ESA estimates 500–1,000 kg and about 45 km/s. It would be inappropriate to match the color, scale or brightness of this exposure to the hypothetical 1 kg V08.

### How much of the environment changes?

At peak, 452,773 pixels brighten by at least ten levels in V15. That total hides an important distinction. These small patches from the original PNGs respond together but very differently.

| Fixed 32 × 32 patch, top-left pixel | −200 ms |   Peak | +100 ms |
| ----------------------------------- | ------: | -----: | ------: |
| V08 sky (1200, 360)                 |  +19.99 | +27.53 |  +26.32 |
| V15 sky (1200, 360)                 |   +6.79 | +10.80 |  +10.03 |
| V15 exposed ridge (1200, 460)       |  +42.02 | +53.75 |  +51.65 |
| V15 dark foreground (1200, 660)     |   +0.04 |  +0.35 |   +0.21 |

For each image subtract the corresponding `-sky.png` at the same UTC. Average the signed change in `0.2126 R + 0.7152 G + 0.0722 B` over all 1,024 pixels, with coordinates starting at the upper left. These are display levels. Measuring illuminance in lux requires the physical model. V08 and V15 look in different directions at different fields of view. The matching coordinates do not represent a shared patch of sky. The latest V15 frame still precedes the end of physical emission by about 237 ms, so a later pair is needed to assess recovery.

**Spectra · a separate check.** [Abe et al. (2020), Figure 8](https://www.perc.chibatech.ac.jp/DPSC/Journal_Articles/Entries/2020/12/22_Abe_et_al._%282020%29_Planet_Space_Sci_194%2C_105040.html) reports variation in sodium across 149 Geminid spectra. The app’s [SX336 and SX337 examples](emission-validation.md) use path-integrated multiplet energies. Compare those two spectra at unchanged event, exposure, gain and physical power. A measured ratio cannot determine a unique RGB value or the instant an element lights up. All fifteen baseline scenes are Classic, so this set alone cannot validate Spectral color.

## 4. Persistent trains

[Long-lived train sequence, Cordonnier et al., Figure 1 and Movie S3](https://arxiv.org/html/2407.18344v1#S1.F1) is the closest visual comparison to V10. Read the +30 s, +1 min and +2 min panels. A kink becomes a much flatter section as the ends diverge. A bright portion persists toward one side. The train panels share a scale, while the parent meteor uses a different maximum. The camera integrates for five seconds with about 1.5 seconds between integrations and includes near-infrared light. The false colors and apparent intensity cannot set the palette or unaided visibility.

The V10 upper bend shifts right as the lower portion shifts left. At 30, 60 and 120 s the +10 bounding widths are 71, 113 and 201 px while the maximum brightening falls from about 244 to 222 to 165 levels. A wider box can include bending as well as diffusion. Preserve the differing motion along the path and local fading. V10 is a 12° view at 40× with synthetic winds. The real example does not establish the frequency or shape of trains in the simulated Geminids.

## 5. Sky and horizon

| Field reference                                                                                                                                                                           | What to carry into the matching scene                                                                                                                                                                                               | What to leave with the camera                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Juan Carlos Casado, Full Moon Geminids](https://science.nasa.gov/image-article/apod-2019-december-13-full-moon-geminids/) · Tenerife, 2016                                               | V06. The Moon dominates the neighborhood and some bright tracks remain. The same simulated meteor yields 101 pixels at +10 with Moonlight and 385 without it.                                                                       | The photograph aligns multiple short exposures. The number of simultaneous streaks, flare spikes and foreground brightness are unsuitable targets.      |
| [Nicholas Ypelaar, Grasslands National Park](https://parks.canada.ca/pn-np/sk/grasslands/nature/blog/astrophotographie-astrophotography) · opening grass silhouette and Milky Way example | V07 and V11. Uneven clumps, isolated tips and gaps suggest scale. Keep the open prairie’s large empty areas, low rise and lone trees.                                                                                               | The grass is backlit by aurora in a 2 s exposure. The Milky Way example uses 13 s. Both use f/1.8 at ISO 4000. Borrow spatial relationships only.       |
| [Alan Nyiri, Acadia National Park](https://www.nps.gov/articles/000/alan_nyiri.htm) · Lakes & Forest, Eagle Lake and the mountain summit at dawn                                          | V07, V12 and V13. A leaning tree interrupts smooth distant ridge shapes. Near branches show through gaps. In brighter conditions the land separates into overlapping planes. Keep distinctive bearings in a future valley panorama. | The lake, clouds and exposure choices belong to the photographs. Preserve the existing valley setting.                                                  |
| [H. H. Heyer / ESO, Paranal 360° panorama](https://eso.org/public/images/vlt-mw-potw/)                                                                                                    | V01 and V14. Follow the band’s changing width and dark breaks against the star field. Distinguish the brighter center from the quieter winter sky.                                                                                  | The panorama combines 37 frames over about 30 minutes. Its curvature, contrast and saturation cannot be transferred directly to a 72° perspective view. |

V11 and V12 share UTC and view. The same stars should be visible through common gaps even though the terrain occupies very different amounts of the lower field. V13 fixes the time and alternates bearings 0°, 120° and 240°. Its repeating ridge is an asset limitation that changing the twilight gradient cannot solve.

**Scope of review.** The local clips were sampled at the times above. External evidence includes the published image sequences, selected photographs, instrument descriptions and the archived photometry. The CAMO sequence uses the paper and captions, and the ESA comparison uses the lead image and event description. No synchronized raw camera replay or controlled human visibility study was performed. External images remain with their publishers.
