# C.5.3 · Cloud illumination and atmospheric depth

**Available in the local research viewer.** This study asks whether we can make a connected cloud feel deeper without changing its shape. The two views share one moving density field. Switching the light or the air in front of the cloud leaves the meteor and its direct transmission unchanged. No lighting method has been selected for production.

## Start here

Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c53`. To choose a free port, use `npm run study:clouds -- --port 0` and append `?phase=c53` to the printed address. Restart the server after editing the viewer. The server builds a snapshot. Closing the tab discards the study.

1. **Daylight** opens in Combined with Specialized at Standard quality. Press **M** to pause at the key instant. Compare Existing with Layer base air on the left against Hybrid with Phase B air on the right. Drag the divider or focus it and use the arrow keys. Swap sides to see the same formation under both treatments.
2. Choose **CL24 · Side-lit towers**. Select **Illumination** above the sky, then **Adjust → Light → Shared atmosphere → Phase B**. Compare Analytical with Spatial and Hybrid. Follow the illuminated flank of the right tower. Change **Directional scattering**, **Indirect fill**, **Shadow softness** or **Light penetration**. Reset the adjustments before comparing defaults. Existing keeps its original settings.
3. In **CL03 · Wind shear**, use **Adjust → Shape → Generator → Sculpted**. Judge the continuous underside against the gaps between Specialized cells. Each generator change affects both sides. Use [C.5.2](cloud-morphology.md) to compare generators directly.
4. In **CL26 · Layered distance**, pause and choose **Atmosphere**. Set **Shared illumination** to Hybrid. Compare Layer base, Distance and Phase B. Under **Light**, view **Foreground air**. Under **Shape**, switch between Both layers and High only. Look through the central opening. Hiding low clouds outside that line of sight should leave the new foreground estimates unchanged there.
5. In **CL22 · Passing window**, use **Adjust → Readings → Measure meteor**. Click **Emission peak**, **Clear peak** or **Cloudy peak**. Each action cancels replay and pauses both views at the measured instant. Pick 1, 10 or 100 ms and use the step buttons or **[** and **]** outside fields. Close the panel or press **H** to watch the streak. Repeat in **CL06 · Moonlit Geminids**.

**S** toggles split, **R** replays up to 15 seconds, **Space** plays or pauses and **0** restores the camera. **B** shows the selected quality, **C** increases sampling, **T** isolates the direct beam and **O** shows the clear sky. Lighting and air selections preserve the clock. The sampling reference uses the current lighting assumptions. It cannot establish absolute realism.

## What the comparisons mean

**Illumination** holds the air treatment fixed. **Atmosphere** holds lighting fixed. **Combined** lets each side choose both. The [comparison state](../tools/visual/clouds/lighting.ts) keeps the unused right setting for a return to Combined. The viewer shares weather, structure, layer isolation, edits, camera, time, sky sources and sampling quality.

| Lighting       | What changes                                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Existing       | C.5.2 shading with a short shadow trace and empirical fill.                                                                                                                                                  |
| A · Analytical | Trace toward the Sun and Moon with closer samples near the receiver. Estimate sky exposure from nearby density. Separate directional light from a broader approximation of light scattered inside the cloud. |
| B · Spatial    | Use a shared grid of optical depths to estimate broad shadows across low clouds. Look for continuity across neighboring formations and loss of detail at thin edges.                                         |
| C · Hybrid     | Blend the spatial estimate with local light paths and contact shading to restore small features. This trial pays for both calculations.                                                                      |

The [advanced shader](../src/renderer/clouds/advanced.glsl) uses curved shell boundaries. Local paths search up to 12 km, the [spatial paths](../src/renderer/clouds/shadow.glsl) up to 16 km. The low layer uses four analytical light samples at Standard, eight at Reference. High ice still uses a sheet. All three advanced methods include its effect on incident light. Twilight, skyglow, lunar brightness and multiple scattering include approximations. The direct worker never uses a display adjustment.

The [shadow grid](../src/renderer/clouds/shadow.ts) holds 12 slices of 96 × 96 samples in a 28 km square centered on the observer. The two channels record separate Sun and Moon depths. Each lookup interpolates within a slice, then between heights. The grid fades to local estimates near its boundary. A moving sky rebuilds from effective weather, source directions and UTC. Turning the camera, zooming or dragging the divider while paused reuses the same grid. Both sides share it. There is no history from earlier frames.

The RG16F texture uses 432 KiB. The RGBA8 fallback uses the same space with reduced precision and a visible notice. Failure of both attachments displays an Analytical fallback and prevents reporting the result as a spatial timing. Clear views release cloud targets. A night without active sources or a high layer alone needs no shadow grid.

### Air on a finite path

Layer base estimates the foreground from the lowest enabled cloud base. Distance uses the actual distance of each group of occupied cloud samples, weighted by the amount of light they remove. Phase B integrates [a finite segment](../src/renderer/clouds/segment.glsl) to that distance using the optical profile, curved geometry, incident light and indirect table. Standard uses seven steps and Reference uses eighteen.

Each group contributes air in front of it and light from the cloud transmitted through that air. The group weights sum to the lost cloud transmission, apart from the integration cutoff. The clear sky visible through the remaining gaps already includes air. Sharp sources keep their separate beam path. The advanced methods accumulate cloud lighting before compressing its brightness. The finite integral sets the fraction of the diffuse dome in front of each group. The viewer preserves Phase B's empirical twilight and lunar response and the existing display processing of the celestial background. This is an approximation to a shared exposure, with no recovery of clipped radiance.

**Diagnostic views.** Direct and Indirect light isolate illumination at the cloud before foreground attenuation. Shadow shows stronger blocking as brighter values. Foreground air isolates the added veil. Cloud distance shows the opacity weighted mean distance on a logarithmic scale up to 200 km. Transmission uses the separate unjittered direct ray. These views undergo display filtering. Use Readings for quantitative direct measurements.

## What to look for

| Scene                      | Review cue                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| CL23 · Backlit cumulus     | The Sun grazes the moving cloud. Check the illuminated rim and the shaded core.                                      |
| CL24 · Side-lit towers     | Follow the lit and recessed surfaces on the right. The shared base should still read as one formation.               |
| CL25 · Cloud interior      | Compare shading continuity overhead with the definition retained in the smaller lobes.                               |
| CL26 · Layered distance    | Isolate the high ice through the clearing. Check foreground air at the center.                                       |
| CL27 · Lunar passage       | Follow the Moon through the edge at +8 s, behind dense cloud at +13 s and back into view by +18 s.                   |
| CL28 · Vanishing sunlight  | Watch a stationary sky from 22:10 to 22:40 UTC. Follow the changing light on the low and high layers.                |
| CL29 · Moonless overcast   | Preserve darkness, including after switching from daylight. Compare with CL09 Rural night and CL10 City glow.        |
| CL30 · Neighboring shadows | The right cloud obstructs an incoming light path to the left formation. Look for shadow bands and changes in relief. |

**Visual assessment.** On the review Mac, the new side lighting separates the two towers in CL24. Spatial softens the stepped shading visible on the left formation in CL30. Hybrid preserves more local variation. CL03 Sculpted retains a broad continuous base with a softer gradient. In CL04 the lower silhouette keeps more contrast against the fading horizon. CL23 can still wash out near the Sun. Shallow rays still show bands and speckling, particularly in CL24. Keep CL07 and CL08 as checks on the existing aurora and flash contributions. The [photographic comparisons](cloud-references.md) are qualitative references.

### Direct light and atmospheric checks

In Chicago on 14 December 2024 the same Geminid and weather seed 126 give a clear received peak of +1.715695 mag. The Specialized field gives +1.722768 mag in CL06 (−3.25 ms) and +2.103059 mag in CL22 (−78.15625 ms). The tests compare the underlying values with the C.5.2 measurements. Switching a display technique keeps those readings. A change in structure or terrain invalidates them. Missing peaks show a reason. A calculation failure offers Retry.

The worker retains 0.20 mag per air mass. The image may show a different background contrast. The present study makes no new claim about detection probability. The separate full resolution path for visible disks and narrow sources still relies on a local contrast estimate.

At 44 finite test paths and sample settings, maximum absolute RGB errors against the CPU single scattering probe were as follows. The two profiles used 0.20 and 0.45 mag per air mass. The probe disables the indirect contribution and uses unit incident irradiance.

| Samples | Transmission | Added light per steradian |
| ------: | -----------: | ------------------------: |
|       7 |     0.007903 |                  0.000921 |
|      18 |     0.001186 |                  0.000549 |

On Chromium, four split comparisons and a 1.25× reduced precision comparison matched solo renders. CL26 retained its central air estimate with the low layer hidden. CL04 included a readback of the shadow texture and cloud buffer to check finite values at the upper boundary. Returning to CL29 from daylight and returning to dusk after changing sources reproduced the paused frames. Of 23 control PNGs compared with C.5.2, 16 were identical. Each remaining image differed by one code in at most three color channels across the entire frame.

## GPU costs and next decision

Apple M5, Chromium 160.0.8195.19, WebGL 2 on ANGLE Metal. Values are means of the three scene medians for CL02, CL04 and CL06 at Standard quality, 1280 × 800 CSS pixels. Each cell gives 1× / 2× pixel ratio. Existing uses Layer base. The three prototypes use Phase B air. The differences include both changes.

| Lighting   | Cloud pass ms | Live whole frame GPU ms | Solo cloud textures MiB |
| ---------- | ------------: | ----------------------: | ----------------------: |
| Existing   |   1.69 / 3.15 |             4.08 / 5.95 |            7.66 / 19.38 |
| Analytical |   3.93 / 4.00 |             5.72 / 7.25 |            7.66 / 19.38 |
| Spatial    |   4.54 / 5.08 |             8.44 / 9.92 |            8.08 / 19.80 |
| Hybrid     |   4.84 / 4.53 |             9.13 / 9.72 |            8.08 / 19.80 |

**Timing update.** The live GPU samples above began about 1.34 seconds after each key moment. CL06 therefore describes playback after the meteor peak. Use [C.5.4.1](cloud-reconstruction.md) for paired clear and cloudy intervals that include the crossing. The paused C.5.3 timings and captured peaks are separate measurements.

**All three advanced combinations exceeded the provisional cloud pass targets** of +15% for Analytical and +25% for Spatial and Hybrid. Keep the visual candidates available. The grid met the preferred 1 MiB limit on added texture storage. A split including Hybrid used 9.33 / 21.05 MiB. Counts include the captured sky, density textures, cloud targets and shadow grid. They exclude shared Phase B tables, shader programs and driver overhead.

Use **Adjust → Lab** on one paused view to compare cached and rebuilt passes. The recorded study used six interleaved queries of three draws each. Each measured Spatial and Hybrid cloud pass above includes a fresh grid on every draw. A separate grid query took 1.67–2.98 ms across the six scene and resolution combinations. Independent GPU measurements can overlap in cost. Never sum the medians. The live column samples whole rendering frames during two seconds of playback. This is a short desktop study. It cannot establish sustained performance on phones.

The timing tool also records direct seeks, changes between zero, one and eight regions in Daylight, and estimates of split memory. An additional 1× sweep held Hybrid fixed and changed the air treatment. The ordering changed by scene, so the data do not establish a consistent winner for air cost.

**C.5.4 recommendation.** Start with Analytical as the lower cost contender. Keep Hybrid for the visual comparison and use Spatial to isolate the benefit of broad shadows. Test reducing repeated light paths and reusing work across air segments. Measure the grid cost when the weather moves. Preserve deterministic jumps and the CL22 crossing. Address shallow ray sampling separately. C.5.5 remains the selection point.

## Reproduce the evidence

Use a fresh output folder, start the study first and run captures serially. Add `--url http://127.0.0.1:<port>/` for an alternate study port. Keep the large files outside Git.

```sh
npm run study:clouds
# In another terminal
npm run check:lighting -- --out release-evidence/c53/check
npm run review:lighting -- --out release-evidence/c53/stills
npm run review:lighting -- --mode motion --out release-evidence/c53/motion
npm run review:lighting -- --mode timing --dpr 1 --out release-evidence/c53/gpu1
npm run review:lighting -- --mode timing --dpr 2 --out release-evidence/c53/gpu2
npm run review:lighting -- --mode timing --atmosphere --dpr 1 --out release-evidence/c53/air1
npm run review:lighting -- --mode index --out release-evidence/c53
```

Open `index.html` in the output folder. The offline review includes 217 stills across 31 comparisons and seven motion clips across four renderings. It displays both sides at the same instant. The crossing clips insert the measured peaks into the regular sequence. Frame spacing there varies, and replay speed is independent of rendering performance. The JSON reports contain precise timestamps and raw timings. Use `--scenes CL03,CL24` for a smaller still review.
