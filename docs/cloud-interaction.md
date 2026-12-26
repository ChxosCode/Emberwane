# Phase D.2 · Environmental interaction and observer visibility

Run `npm run study:clouds` and open [the D.2 viewer](http://127.0.0.1:5196/?phase=d2). The server builds a snapshot. Restart it after edits. For another port, run `npm run study:clouds -- --port 0` and append `?phase=d2` to the printed address.

**Passing moonlight** opens paused eight seconds into CL44 on Open Prairie. Choose **Replay passage** to watch the cloud bank cross the Moon. Press **M** to revisit the key moment. The study uses [Evolved with Balanced 448](cloud-art.md). Weather stays in the local viewer. The main observation interface and saved scenario format are unchanged.

## Compare treatments

| Key | Treatment  | Meaning                                                                                                                                                                                              |
| --- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Clear      | Park the weather and local edits. Use the clear sky and observer baseline.                                                                                                                           |
| 2   | Direct     | Keep the D.1.5 rendering, including its approximate environmental response. Individual sources lose light through clouds. The scientific background and ground estimates retain the clear reference. |
| 3   | Integrated | Combine direct loss with directional sky brightness, disk and diffuse illumination, cloud scattering and observer response.                                                                          |

Switch during playback to preserve the framing and clock. **S** pauses and compares two complete sky renders. Drag the divider or use arrow keys on its handle. Swap sides to change the active treatment. Press Play to keep the left sky. **H** hides the controls.

**Adjust → Weather** and **Regions** retain the single layer controls and placement rules. Changing scenes restores the new example's defaults. **Adjust → Lab** can compare two rendering qualities live with one weather field. Linear 384, Balanced 448, Detail 512 and High 640 affect the display alone.

**Adjust → Readings** follows the left treatment. **Read environment** captures the background at the camera center and the illumination of a horizontal reference surface. Camera direction selects the probe. It does not change the weather, fixed observer field or gaze. The stellar limit at center includes the differential atmospheric column and cloud attenuation. The steady background and ground totals exclude transient flashes. Flash readings separately report direct normal and scattered horizontal light. **Read direct light** resolves an individual source or illuminated disk.

## Review route

| Scene                                                | Exercise                                                     | What to look for                                                                                                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CL44 · Passing moonlight                             | Replay the passage, then compare Clear and Integrated.       | The near-full Moon passes behind the edge of a seeded bank. In the open-horizon calculation its direct fraction falls from almost 100% at the start to 56.2% at eight seconds and 0.6% at eighteen seconds. |
| CL45 · Broken sunlight                               | Compare the light near the solar rim and across the prairie. | Disk transmission is about 26% at the key instant. The shaded ground still receives diffuse sky light.                                                                                                      |
| CL46 · Hidden fireball                               | Choose **Replay flash**, then return with **M**.             | Two applied meteors behind a dense test layer illuminate the cloud and the ground. Under 5% direct light is a diagnostic flag, not a sighting decision.                                                     |
| CL47 · City beneath clouds and CL48 · Rural darkness | Read the environment at the same instant in both scenes.     | Matching weather returns artificial light to the city and suppresses part of the rural sky.                                                                                                                 |
| CL49 · Aurora through gaps                           | Turn toward the curtain, then inspect the foreground.        | The bank interrupts the ribbons. The extended source still contributes diffuse illumination.                                                                                                                |
| CL50 · Moving detection window                       | **Assess sighting**, then visit Received and Best contrast.  | The same Geminid crosses a moving opening. The best contrast and maximum received light occur at different instants.                                                                                        |
| CL51 · Recovery under clouds                         | **Measure recovery**, then **+20 s** and **+60 s**.          | A cloud passes over HIP 98583 during recovery from the twin flash. The two observers have different response times.                                                                                         |
| CL52 · Generated Thermal flash                       | **Replay flash** and inspect the light at the key moment.    | A generated Geminid lights the cloud and prairie without a placed meteor.                                                                                                                                   |

CL46 and CL50 intentionally use the overcast diagnostic field. Ordinary generated weather still stops at Heavy broken. No fixture edits the weather in response to a target or camera turn.

## What is calculated

**Optics.** The [weather environment](../src/simulation/clouds/environment.ts) wraps the clear environment at a simulation UTC. It derives sky luminance from natural, artificial, solar, lunar and auroral components. It accounts for light in front of the cloud, an altitude-dependent artificial return, diffuse disk light and a bounded contribution from auroral emission. The [stellar shader](../src/renderer/clouds/environment.glsl) uses the same component relationships before deciding which stars and planets to draw. Moving heads, streaks and train packets keep their own direct losses and use the weather background for display contrast. Presentation gain never enters the scientific estimate.

**Ground.** Disk means use projected area and the sunlit lunar face. The renderer samples 37 directions with 32 steps on ordinary paths. Below about 4.6° it uses 129 directions and 160 steps for the long slant path. On-demand disk estimates use 129 directions and 320 steps. Diffuse ground lighting interpolates 96 cosine-weighted directions at half-second UTC intervals. The sky contrast calculation uses a separate 250 ms interval for broad disk effects and traces each target at its requested instant. The terrain shader uses existing material normals and sky access, with separate illumination from the aurora. The panorama has no depth for geographically exact moving shadows.

**Flashes.** [Thermal illumination](../tools/visual/clouds/d2Flash.ts) uses complete applied Thermal experiments and generated whole Thermal events whose peak reaches about −2.5 mag at 100 km. The ordinary playback list has already removed replaced entries. Other models participate in direct visibility and background contrast without generating environmental flashes. The threshold limits work on faint sources and has no effect on the meteor population.

The [cloud scatter approximation](../src/simulation/illumination/cloudFlash.ts) traces the path from a representative point in the bank to each contributing source independently of the observer beam. It estimates incoming loss with four intermediate samples and combines a forward scattering lobe with a broader residual. The 32 × 17 cloud map is a contribution per unit opacity. The volume weights it by the outgoing opacity once. Incident light at the ground includes transmitted atmospheric scatter and the emergent cloud contribution. The flash response on screen uses an exposure approximation.

**Detection.** The [whole-flight assessment](../src/simulation/visibility/sightings.ts) attenuates each luminous component before grouping nearby heads. It searches received light, best contrast and fixed-field contrast separately. Weather adds a finer time grid and targeted refinement where transmission changes quickly. A manual observer limit fixes the threshold and retains direct loss. All treatments reuse one observer draw for the same entry and observer seed. Very short openings can still fall between finite samples.

**Recovery.** The [worker study](../tools/visual/clouds/d2Observer.ts) compiles two flash response histories against pre-flash ambient light. Both observers face HIP 98583 at the flash and keep that gaze. B has twice A’s response times. At the requested cursor the star moves with the sky, its direct transmission and no-flash contrast are recalculated, and immediate glare and remaining sensitivity loss are reported separately. The exposure stimulus uses a plane facing the gaze. A negative weather margin can persist after recovery.

## Local findings and limits

These are comparisons of a deterministic model with denser numerical estimates, not a photometric calibration against measured clouds. The examples use synthetic weather. The study does not simulate full multiple scattering or add a separate light-shaft effect.

- In the open-horizon checks the maximum disk discrepancy was 0.23 percentage points for the principal Sun and Moon crossings and 1.45 points including a grazing daylight Moon. The largest difference in total horizontal illumination from the denser surface projection was 5.07%.
- Diffuse illumination was 1.78 times the clear estimate in CL47 and 0.87 times in CL48. CL49 retained about 57% of the diffuse auroral contribution. These factors depend on the specific simulated sky.
- In CL46 the shutter-weighted direct normal flash fell from about 22.84 mlx to 0.052 µlx. Cloud scatter still supplied about 607 µlx on a horizontal surface.
- In CL50 the fixed-field chances were 34.54% Clear, 24.18% Direct and 28.01% Integrated. Direct and Integrated both received +2.102 mag. Their backgrounds differed. The seeded draw of 54.49% produced Missed throughout.
- In CL51, A crossed the 0.05 mag recovery threshold about 12.69 seconds after the flash, B after 25.39 seconds. At +20 seconds the star transmitted about 0.05% through the bank. At +60 seconds it was visible to both.
- Short Chromium windows on Apple M5 through ANGLE Metal at 1280 × 800 and 2560 × 1600 measured about 60 frame submissions/s on CL44, CL46 and CL50. The highest Integrated p95 interval was 17.0 ms. The highest Integrated whole-draw median GPU time was 12.44 ms. Half-second timing windows do not qualify sustained performance or phones.

## Reproduce

With the server running, use a fresh evidence directory. Pass `--url http://127.0.0.1:<port>/` to the browser commands if needed. Run the timing sweep separately from captures.

```sh
root=release-evidence/cloud-d2
npm run verify:interaction -- --out "$root/science"
npm run check:interaction -- --engine chromium --out "$root/chromium"
npm run check:interaction -- --engine webkit --out "$root/webkit"
npm run review:interaction -- --mode capture --out "$root/capture"
npm run review:interaction -- --mode motion --out "$root/motion"
npm run review:interaction -- --mode timing --out "$root/timing"
```

Open either gallery’s `index.html` alongside its image files. The three recordings share exact UTC bookmarks across treatments. The passage runs at 10×, the hidden flash and crossing at 1×. The crossing includes the D.1.5 received peak and clear peak for comparison. The observer’s refined search can land at a slightly different time.

Phase E covers production controls and weather persistence. The [D.1.5 study](cloud-art.md) remains available for generator comparisons.
