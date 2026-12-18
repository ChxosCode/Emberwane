# Studying recovery after a meteor

For a standalone walkthrough, open **Help → All guides** or read the [Recovery visitor guide](guides/recovery.md).

**Study recovery** runs a fixed-gaze experiment for one selected Thermal flight or thermal trial. It asks how a temporary loss of sensitivity could affect the visibility of stars. Observer A and B have their own gaze and response settings, independent of the camera and the reference observer used for meteor sightings. The model is illustrative. Its parameters and threshold times cannot predict an individual's vision or the actual brightness of a monitor.

Copying an observer confirms before overwriting distinct edits in the destination. The comparison shares a target. **Reset study** confirms before discarding modified observers or target settings. Browsing tabs, moving the playhead or turning the camera alone does not require confirmation.

## Compact controls and readings

Select **Observer** to open settings. Fold the heading to inspect the graph without losing the comparison. On compact displays choose **More** for time jumps and playback settings. **Back to flight** keeps the study.

Open **Chart readings** to inspect the named series, units, observer and time relative to flight end. For the star margin, check the selected target and whether terrain blocks it. Use **Help → Current view** for a separate snapshot of the camera and study.

## Try a bright Chicago fireball

Choose **Explore → Explore a fireball**, then **After flight → Study recovery**. On compact displays use **Tools** to open **After flight**. This is a hypothetical mass trial. **Leave example** restores your original observation. To build the trial manually, follow these steps.

1. Pause playback, press **M**, select **Geminids** and choose **Use Chicago preset**. Set the start to **08:01:26 UTC** on December 14, 2026. Enable **Show Geminid flights** and choose **Thermal**, **3D reference**, **Breakup → Disabled**, with default seed 837294 and minimum mass 0.2 mg.
2. Choose **Restart observation**. Under **Local entries** choose **Inspect flight**. On a phone, expand **Geminids** first. The 110.734 mg arrival at 08:01:26.533 is a useful low-exposure control.
3. Select **Illumination → Try 1 kg**. This uses the existing temporary [mass experiment](illumination.md). Wait for the trial to finish, then select **After flight → Study recovery**. The camera faces the whole meteor at its intrinsic peak. The observer starts fully adapted and looks in that direction throughout the experiment.
4. Select **Flash** for a close look at emission. **Emission peak** jumps to maximum optical power from the meteor. In **Gaze**, compare **Peak illuminance** at the eye and **Peak sensitivity loss**. All three can occur at different times. **End** marks the physical end of the last branch. Use **+5s** to see the aftermath. Press **B** to switch between A and B at the same UTC.
5. In **Stars**, compare **HIP 760**, **HIP 104756** and **HIP 112519**. Selecting a target plots its visibility margin. A solid ring means the target meets the modeled threshold. A dashed ring means it falls below. **Jump to star recovery** seeks the first post-flight instant at or above threshold. Click **Center star** to move the camera while the observer's gaze stays fixed.
6. In **Gaze**, press **Look away**. The same flight now illuminates an observer who was facing the opposite azimuth all along. Compare the accumulated exposure, peak loss and star margin. **Center gaze**, the toolbar’s **Gaze** button and **R** each point the camera once at the requested direction. During a calculation the reticle and previous readings stay paired until the new result is ready. You can pan elsewhere without the calculation moving the camera back. **Face meteor** restores the direction toward the peak.
7. Use **Back to flight** or **O** to return to the short flight inspector. **I** returns to the current sky. In **Other exits** or **More**, choose **Back to observation** for an ordinary sky, **View example sky** to stay in a visit or **Leave example** to restore your original sky. **Continue from here** leaves inspection at the current UTC and direction, paused. The experiment never changes the underlying all-sky reports.

**O** is also a shortcut to enter recovery from a selected Thermal flight. The **After flight** tool has the same entry point. From other flight models, first choose **Use Thermal**. The sky model outside inspection stays unchanged. Narrow displays start with the panel collapsed. Use **Observer A** or **Observer B** to open it, and **Data** for the detailed readout.

On a phone, use **A** and **B** beside the Observer heading to switch observers. Tap the heading to fold the editor. **Observer response** chooses how the eye responds, while the underlined tool determines which settings you see.

## Resume a study

The pre-flight second can reach before the configured observation start. **Continue from here** keeps that exact earlier instant, paused. For example, continuing at 07:59:59.700 in an 08:00:00 sky keeps Sky Map set to 08:00:00. Once playback reaches the configured start, ordinary rewind and search stop there again. **Back to observation** restores the parked observation.

Return to Flight, then press **O** again. Recovery reopens paused with the same observers, selected slot, fixed gaze, target, markers, camera, graph, panel, time window and playback settings. If you change mass or breakup in Flight, the study recalculates for the new solution. The cursor keeps its offset from flight end, limited to the available interval. For example, **+5s** still means five seconds after the last branch ends.

**Reset** in the observer panel resets only the selected observer. **Reset study** initializes both observers and the target, restores the default view and 60 s window, and pauses at the physical peak at 1×. A different meteor starts a fresh study. To reopen a saved one after navigation, choose [Restore last experiment](inspection.md#restore-last-experiment) and press **O**.

## Which settings affect what?

| Control                 | Role                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reference               | A comparison without delayed loss or eye glare. The selected meteor still brightens the sky. The original renderer draws the catalog while threshold estimates account for the atmospheric flash.                                                                                                |
| Adaptation              | Estimates immediate loss of contrast and a delayed fast and slow response. The preview smoothly attenuates faint stars according to their changing margins.                                                                                                                                      |
| Diagnostic              | Emphasizes the delayed component by 3× in the image. Readings, thresholds, graph values and exposure are unchanged from Adaptation.                                                                                                                                                              |
| A / B                   | The experiment has its own observer slots. A starts in Adaptation and B in Reference. Switching pauses the clock. Each slot has its own direction and response assumptions. **To B** or **To A** copies into the other slot. The physical flight, test star, camera, weather and UTC are shared. |
| Camera                  | Panning, zooming and centering are for inspection only. **Use camera** explicitly sets a new fixed gaze for the entire history. A mint cross marks the axis. **Wide** helps show the 52.5° counting cone, clipped at the horizon and screen edges.                                               |
| Starting state          | Fully adapted, Partial and Recent light assume deficits of 0, 1 and 3 mag at entry. Custom starts at 1.5 mag and can be adjusted from 0 to 5. The value is held through the one-second pre-roll.                                                                                                 |
| Response                | Controls the drive of both loss components. At zero, a prior deficit can still decay. Set initial loss and response to zero to isolate instantaneous contrast.                                                                                                                                   |
| Decay and slow fraction | Decay values are exponential time constants in seconds. The slow fraction partitions the initial loss and response capacity.                                                                                                                                                                     |
| Eye glare               | Adds bounded angular veiling luminance to the contrast calculation. It does not change the physical dose or delayed deficit.                                                                                                                                                                     |
| Observing conditions    | Physical extinction, the ambient sky, and direct lunar and solar light affect exposure. A manual limiting magnitude replaces the automatic baseline. The differential contrast loss is applied to that baseline.                                                                                 |

For complex trials, **Updating observer** holds the study at the last displayed instant. Controls follow the requested value. The previous readings stay labeled while the new history and any Star margin chart are prepared. Releasing the slider applies the last request promptly. A failed update offers **Retry recovery**. Leaving during an update saves the requested settings for that observer. Returning rebuilds the study paused at the same time relative to flight end.

Changing gaze or response recomputes the same event from the chosen starting state. It does not record camera motion or accumulate the effect of repeated loops. At the start of each new study the observer slots return to their defaults. The selected flight's atmospheric assumptions carry over. The recovery experiment uses the unamplified physical flash even if the flight's sky preview was Off or Inspect. The observer receives instantaneous, untracked light. Display options for the meteor, including shutter and Enhanced gain, never enter the exposure calculation.

## Timeline and readings

**Flash** runs from one second before entry to two seconds after flight end. The **60 s** and **10 min** windows extend the end. All ranges include the incoming flight. Click or drag the plot to pause and seek. A jump outside the selected range expands it. Shrinking the range while beyond its end returns to the meteor peak. A brief message beside the time identifies this jump. The transport buttons and **J / L** step 10 ms in Flash, 1 s in the 60 s window and 10 s in the 10 min window. **Alt** selects 10 ms and **Shift** selects 10 s. **P** jumps to intrinsic peak and **R** centers the gaze. The chart's amber vertical rule marks flight end. The white playhead marks the selected UTC.

- **Sensitivity loss** plots the combined, fast and slow deficits in magnitudes. **Within 0.05 mag** is the first post-flight time when their sum is at most 0.05. If that value was never exceeded the readout says Throughout.
- **Gaze limit** compares baseline, instantaneous contrast and effective stellar limits at the fixed gaze. **Star margin** subtracts a star's catalog V from its local limit. A value of zero or higher meets the threshold. A named star rotates with the sky. A custom star stays at gaze. Its guide is a diagnostic overlay.
- **Illuminance at eye** measures instantaneous direct and scattered light in microlux. **Exposure** integrates the added light through the cursor time in microlux-seconds. **At gaze** compares glare with additional sky luminance in microcandelas per square meter.
- **Data** includes an illustrative probability for a hypothetical meteor of a chosen geometric magnitude at gaze. **Fully adapted baseline** excludes the flash and any starting loss. **At current time** uses the effective limit at the cursor. Choose **Recent light** and **Before** to see how a 3 mag starting loss can affect detection even before the flash. The comparison uses the [existing probability curve](sightings.md) without another angular penalty or seeded sighting. It has no effect on meteor counts.

The target can already meet the threshold at flight end, return later or stay below it for the full ten-minute search. The search stops at the first obstruction by the horizon, terrain or an enabled solar or lunar disk. In that case, later visibility is unknown. Sensitivity recovery within 0.05 mag is a separate result.

The star search takes a Hipparcos ID from the local [HYG subset](catalog.md). Counts cover unobstructed catalog stars through V +6.5 within the gaze cone. They compare thresholds for the same sky snapshot. They exclude the custom target and decorative stars. An unobstructed star outside the cone still has a directional margin. The study displays the selected event against a rotating sky, suppressing unrelated meteors. If enabled for this event, a [persistent train](trains.md) can remain visible but contributes no absolute light to the observer.

## Example results and limits

At 5 s after the Chicago trial ends, HIP 760 should have a positive margin while HIP 104756 remains just below threshold. In the default comparison their estimated return times are about 2 and 13 seconds respectively. The combined sensitivity deficit reaches 0.05 mag around 17 seconds. These are outcomes of the chosen settings. A different environment, direction, trial or response can change all three.

The [math](perception-model.md) uses a global deficit, instantaneous directional contrast and a bounded glare approximation. It omits retinal afterimages, changing pupil diameter, color adaptation and recorded gaze history. The [renderer](perception-rendering.md) uses a smooth display response. It cannot guarantee a particular human perception on a real screen. See [numerical validation](perception-validation.md) and run `npm run bench:perception` offline. Run `npm run test:e2e -- e2e/perception.spec.ts --workers=1` for catalog pixel comparisons and the dedicated browser flows.
