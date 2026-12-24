# Atmospheric illumination

A fireball can change the sky even if you are looking in the other direction. During observation, Emberwane automatically combines [light from applied meteors](authored-meteors.md#environmental-flashes-in-9d). Use **Sky → Meteors → Environmental flashes** with flights enabled to disable the effect in this tab. Generated shower meteors keep their usual direct images.

During Flight, **Illumination** lets you examine that effect for one Thermal flight or one temporary thermal experiment. This study starts **Off**. The [Landscape and Surface views](landscape.md) add optional terrain lighting and reference measurements. This guide uses the Sky view. The seeded meteor population, reference observer and all-sky reports are unchanged.

## See a flash behind you

Choose **Explore → Explore a fireball** to begin at peak light with the sky and terrain illuminated. From the flight card select **Look away** to see the landscape. **Flash** switches between illumination on and off at the same shutter and time. **Restore view** returns to the saved camera. **Leave example** restores your previous observation. See the [matched lighting comparison](environmental-contrast.md).

For the opposite sky at the meteor's elevation, open **Illumination → Sky** from the original framing and start at step 5. To compare with the smaller original meteor, begin at step 1.

1. Pause playback, press **M** and select **Geminids → Use Chicago preset**. Keep December 14, 2026, enter **08:01:26 UTC**, enable **Show Geminid flights** and choose **Thermal**, **3D reference**, **Breakup → Disabled**. Use seed 837294 and the default 0.2 mg cutoff.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight**. The next arrival is 110.734 mg at 08:01:26.533 UTC. Open **Illumination** from the tool strip or the **Tools** menu. If you started from a different sky model, **Use Thermal** switches just the selected entry.
3. Compare **Off** with **Physical**. This small meteor should barely change the surrounding sky. **Inspect** amplifies the display for a closer look at faint changes.
4. Choose **Physical → Try 1 kg**. This creates a temporary experiment with the selected entry's speed, reference material settings for its profile and current sky breakup rule. The mass changes to 1 kg. The view pauses at the trial's emission peak at 08:01:28.297 UTC, hides path annotations and opens to 72°. This is a stress test of an extrapolated entry model. An existing experiment is preserved and the button becomes **Edit trial**. To discard it, open that editor and press **Reset entire experiment**.
5. Choose **Look away**, then **Pin probe**. The camera turns to about 170° azimuth, 33.8° elevation. The meteor is out of frame, yet it raises the modeled luminance here by about 59% at the intrinsic peak. The short-exposure reading is slightly different. Switch between **Off** and **Physical**, keeping the UTC fixed.
6. Choose **Face meteor**. The probe stays in the opposite part of the sky. **Center** returns to that direction. **Probe peak** jumps to the maximum of the pinned signal, about 10 ms later than maximum emission in this trial. Close the panel to see the graph on a phone. Scrub the curve or use **J / L** with the displayed step set to 10 ms. Play at 1× to see the duration or slow down to watch the rise and fall.

For a comparison with a naturally generated fireball in the same simulated sky, start at **08:06:06 UTC** and select the 18.998 g entry at 08:06:06.654. At its Thermal peak it has a received magnitude of approximately −5.23. Keep the sky dark for this example. The Chicago location uses hypothetical observing conditions.

## Study recovery

Select **After flight → Study recovery** or press **O** for the [fixed-gaze observer](recovery.md). It uses the physical atmosphere at natural gain, including when the preceding display was Off or amplified. Its instantaneous incident light is independent of the virtual shutter. **Flight** returns to your previous appearance settings.

In [Phase B skies](clear-sky.md), A and B follow the local atmosphere independently. Changing aerosol fraction, height or directionality creates a private override for the selected slot. **Reset atmosphere** restores the current profile. Editing the shutter, V offset or gain alone preserves inheritance. The original model retains the fixed mixture.

## What the controls change

| Control                 | Effect                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Off                     | Bypasses the transient rendering pass. The tab can still report what the physical model predicts.                                                                                                                                                            |
| Physical                | Renders the atmospheric contribution with a sky gain of one. The display still compresses the physical range.                                                                                                                                                |
| Inspect                 | Amplifies the scattered sky contribution and any enabled landscape lighting for display from 10× to 10,000×. A badge on Appearance identifies an amplified view. Contrast responds to this displayed sky. The graph and measurements retain physical values. |
| Natural / Enhanced      | Enhanced applies 40× display gain to the meteor and any train. Emitted power, scattering, ground measurements and detection stay unchanged.                                                                                                                  |
| Exposure                | The sky uses the selected shutter length and taper. Camera motion compensation and the synthetic wake belong to the head image.                                                                                                                              |
| Face meteor / Look away | Use the full event's direction, falling back to its peak during dark portions. Both release Follow. Look away changes azimuth by 180° and caps elevation at 40°. Angular separation in 3D therefore depends on elevation. Neither changes the UTC.           |
| Pin probe / Unpin       | Fix the current center in local azimuth and elevation and graph the scattered light there. A dashed ring marks the position while the panel is open. Unpin to measure the moving view center again.                                                          |
| A / B                   | Each slot keeps its own mode, atmospheric assumptions, shutter and display gain. The time, probe and camera are shared. Copy A to B before changing a single setting to isolate its effect.                                                                  |

**Atmospheric assumptions** divides the observer's extinction between aerosols and molecules. The total remains under **Observing conditions**. Increasing aerosol directionality concentrates light near the incoming direction. Aerosol height sets the exponential scale height in km. V offset adds magnitudes to the assumed camera-to-visual conversion. Positive offsets reduce physical illumination without changing the original meteor solution. **Reset atmosphere** restores these assumptions and preserves the active display mode and gain.

Illumination follows the selected entry between Thermal and its trial. A switch to Empirical or Classical suspends it. A new arrival starts with lighting off. [Restore last experiment](inspection.md#restore-last-experiment) recovers the probe and both lighting configurations for the previous edited meteor. Returning to a flight that has a train enabled can show both phenomena. The train has relative brightness and does not illuminate the atmosphere.

## Read the measurements

The **view center** or **pinned sky probe** measures background sky surface brightness and the addition from the whole flight. The head, optical glare and train are excluded. The percentage is the instantaneous added luminance divided by the original local luminance. A positive increase lowers the numerical magnitude per square arcsecond. The **Shutter** row samples the interpolated rendering grid before display gain, so even the Instant exposure can differ slightly from the higher-resolution probe.

The **whole flight** section reports instantaneous optical power, estimated received V magnitude, direct normal illuminance and horizontal illuminance. One µlx is one millionth of a lux. The horizontal calculation includes the incidence angle for each component. It excludes diffuse light, reflection and landscape shading. A ridge can block direct light but leave part of the sky illuminated. Terrain in the probe direction hides that measurement.

The Sky view supplies three **Illumination** graph quantities for the selected whole Thermal solution. Choosing **Scattered light at probe** fixes the current direction if necessary. This automatic graph choice alone leaves your saved experiment untouched. Deliberately choosing **Pin probe** counts as an edit. **Direct illuminance** and **Horizontal illuminance** measure the incident beam at the observer. The graph always uses instantaneous physical values, even during shutter averaging or diagnostic amplification. Its peak search includes the transfer boundaries and component peaks and refines the strongest sampled interval. It is independent of the graph's zoom and playback rate. Narrower features than the samples can still be missed.

When graphing light at a probe or reference surface, **Chart readings** reports the selected quantity and its unit. The model cards compare **Emitted power at cursor** in watts. **Emission peak** always jumps to the source maximum, which can occur at a different time from maximum illuminance at the observer or surface.

See the [physical source and shutter](illumination-source.md), [scattering equations](illumination-physics.md), [WebGL display model](illumination-rendering.md) and [validation study](illumination-validation.md).
