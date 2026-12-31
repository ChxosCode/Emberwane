# Observing opportunity photographs

The [Unified Guide](observing-opportunities.md) illustrates subjects with an original set of 27 small captures from Emberwane’s local O1.1 study at `ede3a26`. The guide can show these while the current sky stays on screen. Each photograph represents a kind of observation. Weather, framing, the phase of the Moon, planetary positions and other conditions can differ when visiting. Meteor photographs show two crossings during their respective windows. A visit opens at its own calculated time and can begin with a quiet stretch.

The [presentation helpers](../src/components/discovery/presentation.ts) select subject images and calculate labels separately. Each date, time, compass bearing and replay duration describes the visitor’s generated opportunity. For example, the three-planet illustration uses Venus, Jupiter and Mercury even when the visitor is exploring a different trio.

## Lunar eclipses

Six 304 × 190 JPEGs in the [opportunity assets](../src/assets/opportunities) come from Phase B captures in the main application. The mixed guide matches the photograph to the stage at the selected opening. It uses **eclipse-copper** for ordinary totality, **eclipse-deep** for July 2018, **eclipse-brief** for short totality, **eclipse-dawn** for low total eclipses, **eclipse-partial** for partial eclipses and **eclipse-penumbral** for the outer shadow alone. They are representative simulator views. The observer’s time, orientation, lighting and weather can differ.

The [Phase C clock](lunar-eclipses.md#clock-tile) calculates the live detail and [photographic moments](../src/components/eclipse/EclipsePhotos.vue) from local geometry. The equal-sized shortcuts make short stages easy to select. The proportional time bar shows their relative duration. Phase C.1 also uses these calculations at the suggested opening of each dedicated eclipse card. A blocked card substitutes a visibility icon. The disk illustrates the orientation and shadow before local haze, weather or glare. These images use the shared lunar surface with no second sky renderer.

## Capture notes

Use `npm run study:opportunities`, the Wide setting, Open Sky, dark rural conditions and no clouds except where noted. Capture only the rendered sky. The original images use a 304 × 190 CSS pixel canvas at 1× device scale and JPEG quality 84. The images load as individual files when displayed and contain no guide controls, saved observations or observer data. Times below are local at each observing site.

| Subjects                                                          | Captured skies                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Crescent Moon with Venus, evening twilight                        | Chicago, 18 May 2026                                                            |
| Moonless sky, Milky Way before dawn, Summer Triangle, first light | Chicago, 19 May 2026. First light uses the replay near 04:55                    |
| Bright Moon, rising Moon                                          | Chicago, 28 and 31 May 2026                                                     |
| Venus with Jupiter, planetary trio                                | Chicago, 8 and 9 June 2026                                                      |
| Geminids, Perseids                                                | Chicago, 14 December 2026. Kelso Dunes, 13 August 2026                          |
| Great Square, Dipper bowl                                         | Chicago, 14 August 2026 and 28 February 2027                                    |
| Crescent Moon with Jupiter, Orion’s Belt, Winter Triangle         | Chicago, 6, 14 and 23 October 2026                                              |
| Mars with Jupiter, bright Moon with Jupiter                       | Chicago, 16 and 30 November 2026                                                |
| Lingering twilight, midnight Sun, polar night                     | Tromsø, 15 May and 23 June 2026. Longyearbyen, 24 December 2026                 |
| Southern Cross, Galactic center                                   | Christchurch, 13 June 2026. Atacama, 13 July 2026                               |
| Hale-Bopp, McNaught, NEOWISE                                      | Kelso Dunes, 29 March 1997. The Entrance, 19 January 2007. Duluth, 14 July 2020 |

## O2.1 framing review

Compare the same sky at 145 × 112, 88 × 56 and 70 × 53 CSS pixels using the guide's center crop. Thirteen fresh captures use JPEG quality 90 at the same 304 × 190 output size. The other fourteen retain their original bytes. These are direct browser captures with the standard renderer and light response. The table records the framing, observing times and preset choices. No marks, trails or glows were added.

| Subjects                                                   | Capture setup                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geminids and Perseids                                      | Choose Next 12 months for Chicago and Around the world for Kelso Dunes, filtered to Meteors. At 1× playback with default seed 837294, center the capture on the streak at 02:29:14.848 CST in Chicago and 04:39:44.240 PDT at Kelso Dunes. Use a 1,264 pixel wide canvas at 1× device scale. |
| Bright Moon and rising Moon                                | Frame the disk at 00:10 CDT on 28 May on a 1,944 pixel wide canvas. Keep the horizon in view during the 31 May replay near 21:55 CDT on a 1,200 pixel wide canvas.                                                                                                                           |
| NEOWISE and McNaught                                       | Use the historical openings. Position the coma below and left of center to leave room for the tail on 770 and 422 pixel wide canvases, respectively.                                                                                                                                         |
| Great Square, Dipper bowl, Orion’s Belt and Southern Cross | Center a 152 × 95 CSS pixel capture inside a 196 pixel wide canvas at 2× device scale. The Great Square and Dipper use the Rural preset for a quieter field of faint stars.                                                                                                                  |
| Venus with Jupiter, Mars with Jupiter and planetary trio   | Use the complete 152 × 95 CSS pixel canvas at 2× device scale. The luminous points remain distinct in the small visit strip.                                                                                                                                                                 |

All images come from the existing simulator. Dataset credits and licenses remain in the [third-party notices](../THIRD_PARTY_NOTICES.md).
