# Watch a fireball light the landscape

Two views under **Illumination** use the same selected Thermal flight. **Landscape** shows how the selected panorama might respond. Change it in [Observing conditions](landscapes.md). **Surface** measures light on a local matte plane with a known orientation and reflectance. Turning the camera never rotates the reference plane.

## Chicago, looking away from the fireball

For the [guided comparison](environmental-contrast.md), choose **Explore → Explore a fireball → Look away**. The flight card shares one camera bookmark with **Frame landscape**. Either **Restore view** control restores the original direction, zoom, paths and tracking. The manual workflow below changes only the active appearance.

1. Pause Emberwane, press **M** and select **Geminids → Use Chicago preset**. Keep December 14, 2026, set **08:01:26 UTC**, and enable **Show Geminid flights**. Choose **Thermal**, **3D reference** and **Breakup → Disabled**. Use seed 837294 and the default 0.2 mg cutoff.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight**. This selects the 110.734 mg arrival at 08:01:26.533 UTC. Choose **Illumination → Landscape**. On compact screens, open **Tools** first.
3. Press **Try 1 kg**. This creates a temporary, extrapolated mass trial using the selected profile and sky breakup rule. On the Landscape tab it enables both lighting channels and frames the landscape with the source behind you. The clock pauses at **08:01:28.297 UTC**. If a trial already exists, **Edit trial** opens it. Choose **Reset entire experiment** there to return to the original solution.
4. Alternate between **Sky only** and **Sky + landscape**. Across the two images the sky, shutter, time and camera stay fixed. Try **Direct only** and **Scattered only** to see each contribution to the terrain separately.
5. Choose **Loop** or play at **1×**. The flash follows the meteor's physical light curve. Slower playback helps distinguish multiple brightenings. **H** hides the controls. **Restore view** returns the previous camera, zoom, path guides and follow setting without changing the time. **Sky → Face meteor** centers the emitter.
6. Repeat with **Breakup → Sudden dust** or **Combined**. For a less extreme example, start at **08:06:06 UTC** with breakup disabled and inspect the 18.998 g arrival at 08:06:06.654. Choose **Sky + landscape → Frame landscape** without changing the mass.

With Mountain Valley, the camera faces directly away from the source at 4° elevation and 36° vertical field of view. The Chicago trial at peak faces roughly 170° azimuth. The diagram shows camera bearing in mint and the instantaneous meteor bearing in orange, with north up. This view can be adjusted by dragging and zooming. In portrait layouts the camera centers above the open drawer. Close it to see the flight graph.

Open Prairie frames the azimuth opposite the source at 3° elevation and 40° vertical field of view. Changing landscapes by itself leaves the current framing intact. Both lighting slots share the same landscape.

## Comparison controls

| Setting                      | What changes                                                                                                                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Off                          | Both sky and landscape flashes are disabled. Physical readings remain available.                                                                                                                               |
| Physical                     | The display uses the physical estimates at a gain of one. Exposure mapping compresses the brightness range.                                                                                                    |
| Inspect                      | Additional gain applies to the sky flash and to any enabled landscape channels. No gain enters the measurements.                                                                                               |
| Sky only                     | Keeps the original terrain shading with atmospheric illumination. This is the initial landscape setting.                                                                                                       |
| Sky + landscape              | The panorama receives direct light from the meteor and diffuse light scattered in the sky.                                                                                                                     |
| Direct only / Scattered only | Isolate a contribution to the **landscape**. The sky flash is unchanged.                                                                                                                                       |
| A / B                        | Copy the active slot to the other, then change one parameter. The two slots store independent shutters, lighting modes, atmospheric assumptions and reference surfaces. Both use the same camera and playhead. |

Selecting a landscape lighting option from Off enables Physical. The meteor's **Enhanced** display gain is separate. **Emission → Spectral** tints the reflected flash using the selected spectrum. Exposure controls use the same trailing shutter for the meteor, sky flash and landscape. The immediate wake, camera tracking, optical blur and [relative persistent train](trains.md) do not add energy to the surface.

Lighting edits stay local to the selected meteor. [Restore last experiment](inspection.md#restore-last-experiment) recovers them after switching entries or exiting inspection. Selecting a different fragment for diagnosis keeps all branches in the light calculation. The fictional demo, unrelated meteors, all-sky ranking and reference sightings remain unchanged.

## Measuring a local surface

Choose **Surface**, then select a material. The seven presets set illustrative tint and reflectance values. Change **Reflectance** to override the preset percentage. **Slope** measures tilt from horizontal. **Facing** points the outward normal clockwise from north. **Sky exposure** controls how much diffuse sky light reaches the sample. It does not attenuate an unobstructed direct beam.

- **Level** sets the tilt to zero. The instantaneous direct term then matches the **Horizontal** reading under Sky.
- **Toward** and **Away** fix the azimuth at the current source bearing or its opposite, rounded to a degree. They use a 45° slope when starting level. During a dark interval the controls refer to the peak bearing. The chosen plane stays fixed as the meteor moves.
- Compare the two orientations at the 1 kg peak. The away-facing plane receives no direct beam and still receives scattered light. Reducing sky exposure to zero removes this diffuse term. Raising reflectance increases the reflected luminance while leaving incident light unchanged.
- Choose any of the five measurement buttons to plot the instantaneous signal. The graph supports zoom, scrubbing, hover and log scale. The peak button jumps to the maximum of that quantity. A flat background with no meteor contribution has no flash peak.

The baseline uses sky, Sun and Moon conditions at the whole flight's intrinsic peak. The inspector holds this background fixed along the graph. Added light is the direct beam plus the scattered flash. Total light includes the baseline. One µlx is one microlux. Added reflection is the increase in outgoing luminance in µcd/m². Expand **Contrast and reflection** for the fractional increase above baseline and total reflected luminance including the background. A zero baseline has no defined percentage. The color chip shows the reflected tint at normalized brightness. These measurements use the complete event before shutter averaging, even when comparing display modes.

This sample is independent of the image. Choosing snow changes the sample without recoloring the mountains. The [terrain shader](landscape-rendering.md) estimates relative slope, material and sky exposure from the existing nighttime image. It cannot infer real distances, specular reflections, occlusion between distant objects or cast shadows.

See the [surface equations](surface-physics.md), [atmospheric source](illumination-source.md), [rendering details](landscape-rendering.md) and [validation study](surface-validation.md).
