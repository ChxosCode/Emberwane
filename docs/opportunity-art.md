# Observing opportunity photographs

The [Unified Guide](observing-opportunities.md) illustrates subjects with 27 small captures from Emberwane’s local O1.1 study at `ede3a26`. The guide can show these while the current sky stays on screen. Each photograph represents a kind of observation. Weather, framing, the phase of the Moon, planetary positions and other conditions can differ when visiting. Meteor photographs show the actual sky at the start of a watch, with no promise of an immediate crossing.

The [presentation helpers](../src/components/discovery/presentation.ts) select subject images and calculate labels separately. Each date, time, compass bearing and replay duration describes the visitor’s generated opportunity. For example, the three-planet illustration uses Venus, Jupiter and Mercury even when the visitor is exploring a different trio.

## Capture notes

Use `npm run study:opportunities`, the Wide setting, Open Sky, dark rural conditions and no clouds. Capture only the rendered canvas at 304 × 190 CSS pixels and 1× device scale. The checked-in JPEGs use quality 84. They load as individual files when displayed. The images contain no guide controls, saved observations or observer data. Times below are local at each observing site.

| Subjects                                                          | Captured skies                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Crescent Moon with Venus, Dipper bowl, evening twilight           | Chicago, 18 May 2026                                                            |
| Moonless sky, Milky Way before dawn, Summer Triangle, first light | Chicago, 19 May 2026. First light uses the replay near 04:55                    |
| Bright Moon, rising Moon                                          | Chicago, 28 and 31 May 2026                                                     |
| Venus with Jupiter, planetary trio                                | Chicago, 8 and 9 June 2026                                                      |
| Perseids, Great Square                                            | Chicago, 13 and 14 August 2026                                                  |
| Crescent Moon with Jupiter, Orion’s Belt, Winter Triangle         | Chicago, 6, 14 and 23 October 2026                                              |
| Mars with Jupiter, bright Moon with Jupiter, Geminids             | Chicago, 16 and 30 November and 14 December 2026                                |
| Lingering twilight, midnight Sun, polar night                     | Tromsø, 15 May and 23 June 2026. Longyearbyen, 24 December 2026                 |
| Southern Cross, Galactic center                                   | Christchurch, 2 July 2026. Atacama, 13 July 2026                                |
| Hale-Bopp, McNaught, NEOWISE                                      | Kelso Dunes, 29 March 1997. The Entrance, 19 January 2007. Duluth, 14 July 2020 |

All images come from the existing simulator. Dataset credits and licenses remain in the [third-party notices](../THIRD_PARTY_NOTICES.md).
