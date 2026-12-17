# Landscape source art

These are offline inputs to [the valley bake](../generate-valley.mjs) and [the prairie bake](../generate-prairie.mjs). Neither the PNGs nor the prompts enter the production web bundle. The paintings were made using the built-in image generation tool with the project's earlier imagery as reference. [Exact prompt set](prompts.txt).

| File                       | Role                                                                                                                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [valley.png](valley.png)   | 7G.1 southeast material reference. The original [ridgeline](../../src/landscapes/fixtures/ridgeline-v1.png) supplies its angular registration and silhouette. Only cool ridge detail and shaded ground enter the scene. |
| [prairie.png](prairie.png) | 7G.1 foreground grass reference. The deterministic generator still supplies the oak, folds and full-resolution coverage.                                                                                                |
| [west.png](west.png)       | Western slopes with a long descending crest and mist in the foothills.                                                                                                                                                  |
| [north.png](north.png)     | The northern saddle and its twin shoulders.                                                                                                                                                                             |
| [firs.png](firs.png)       | Three separate transparent groups of evergreens across the joins. Their source coordinates are part of the bake.                                                                                                        |

Keep the source dimensions and registration stable. Rerunning generation from the prompts alone will not reproduce the same silhouettes. Use the [production guide](../../docs/panorama-production.md) to verify a bake, review a change or update a mask.
