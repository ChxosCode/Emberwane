# Studying observer recovery

**Research and earlier studies.** These instructions describe the Recovery instruments. To resume an existing study from the ordinary sky, look under **More → Library → Earlier studies**. The technical examples and editing routes below use the local development view with `?research`. The ordinary **Resume previous session** action is separate.

How soon after a bright meteor could you see a faint star again? In Emberwane you can hold time still, compare two simulated observers and find out why one star might return several seconds before another.

Recovery illustrates one possible response to light. Its numbers describe the simulated observers. Your own eyes and the brightness of your screen can behave differently.

## Try the Chicago fireball

1. From the sky choose **Explore → Explore a fireball**. This example changes the mass of a Geminid to 1 kg for a hypothetical trial. Wait for the flight to open.
2. Select **Tools → Observer recovery**. Recovery begins paused at the meteor’s emission peak. If the controls are folded, use the arrow beside the readings to reopen them.
3. Leave A in **Adaptation** mode. Choose **+5s** to examine the sky five seconds after the flight ends. Look under **More** for time jumps on a small screen.
4. Open **Target** and select **HIP 760**. Read **Margin at cursor**. Switch to **HIP 104756** without moving time. In this example the first star should already meet the model’s visibility threshold. The second should still fall just below it.
5. Use **Jump to star recovery** for each star. Expect about two seconds for HIP 760 and thirteen seconds for HIP 104756 under the example settings. The jump moves time. Choose **+5s** again before making another comparison at five seconds.
6. Switch to **Observer B**, then back to A. Watch how the result changes for the same target and time. **B** on the keyboard switches slots and pauses playback.

For your own meteor, tap a passing streak or choose a featured **Inspect** action. In Flight open **Tools → After flight** and select **Use Thermal** if prompted. Wait for a successful Thermal flight or trial before starting Recovery. A faint meteor may cause very little change.

## Keep the comparison in view

The summary pairs **Star margin** with **Sensitivity loss**. The status above them describes your target for the selected observer. Select either reading to replace it with **Exposure** or **First return**. **Default** in the picker restores only the summary readings. First return measures time from flight end. It can differ from the current threshold status as the sky changes.

Use the arrow beside the tabs or **K** to fold the controls. You can still switch between **A** and **B** and change either reading. Use **Graph** or **G** to hide or show the timeline. Changing a summary reading leaves the graph quantity alone. Choose **Visit graph** beside the curve, then **Observer** to switch A and B. **Editor** or **Folded view** returns to the previous layout. **Pin to playback** keeps the strip by the clock when space permits. The Observer control remembers its own open or closed state until you reload the tab.

## Separate the camera from the observer

The **camera** determines the part of the sky you see on screen. Use **Camera** or **More → Camera** to enter a direction in degrees. You can also drag with your finger or mouse to turn. Pinch or scroll to zoom. Choose **Center star** in Target to point the camera at your target. Use **Target marker** to show or hide the marker. In a compact toolbar, look under **More**. None of these actions moves the observer’s gaze.

The **gaze** is the direction the simulated observer looks throughout the flight. Open **Gaze** and try the following comparison.

- Choose **Face meteor**. At **+5s**, note **Accumulated exposure**.
- Choose **Look away**. Emberwane recalculates as if the observer had faced the opposite azimuth all along. Compare the new exposure at the same time.
- **Center gaze** points the camera at the direction shown on the sliders. During an update, the reticle and previous readings reflect the last completed calculation. **Use camera** does the reverse and changes the entire study for this observer.

The **reference observer** used in the all-sky meteor report has a separate fixed field. Editing gaze in Recovery leaves those sightings unchanged.

## Read the timeline

The time display measures from the physical end of the last branch of the flight. **Flight end** is zero. **Before** takes you to the second before entry. Negative times are earlier than flight end.

Choose **Flash** for the incoming flight and the first two seconds afterward. Choose **60 s** or **10 min** for a longer view. If you shorten the range and the cursor is beyond its end, it returns to the emission peak. Drag the graph to pause and seek. **Chart readings** explains the selected quantity and lists the series, units and observer at the cursor.

Choose **Help → Current view**, **More → Current view** on a phone, or press **S** with the sky focused. The snapshot identifies the selected observer and target. A positive effective margin places the star above the modeled threshold. A negative margin puts it below. This describes the star at that instant. It does not prove a sighting or full sensitivity recovery.

For a comparison, pause the study and capture A. Switch to B and wait for the update to finish. The snapshot still describes A until you choose **Refresh**. On a small screen you can close the reading before switching and reopen it at the same cursor time.

With the sky focused, Space plays or pauses. **J** and **L** step backward and forward by 10 milliseconds in Flash, one second in the 60-second view and ten seconds in the longest view. Hold Alt for 10 milliseconds or Shift for ten seconds. **R** centers the gaze and **P** jumps to emission peak. On a phone, fold the panel by its heading to reveal the timeline.

Three different instants are worth comparing.

- **Emission peak** marks maximum optical power from the meteor.
- **Peak illuminance** in Gaze marks the strongest instantaneous light reaching the observer. Exposure adds up the light received over time.
- **Peak sensitivity loss** in Gaze marks the greatest delayed loss of sensitivity. In **Response**, **Within 0.05 mag** indicates how soon sensitivity returns close to baseline. **Throughout** means it stayed within that tolerance.

## What the model can tell you

A **magnitude** is a brightness measure. A fainter star has a larger magnitude. If the observer’s effective limit is +6.2 and a star is +6.0, its margin is +0.2. Zero or a positive margin meets the modeled threshold. The marker becomes dashed below threshold.

Choose **Response** for the selected observer. A starts in **Adaptation**, which includes reduced contrast during the flash and a delayed loss of sensitivity. B starts in **Reference**, which models changing sky contrast without delayed loss or eye glare. **Diagnostic** triples the displayed loss to make subtle differences easier to see. Readings keep the modeled values.

Try **Response → Starting state → Recent light**, then choose **Before**. In **Data**, find **What if another meteor appeared?** The fully adapted baseline excludes the starting loss. **At current time** includes it, so the two chances can differ even before the flash. The test uses a hypothetical meteor at gaze and adds no meteor to the sky.

The study uses the selected flight’s physical flash. A visible persistent train contributes no light to this calculation. Replaying the same event repeats its history without building up extra exposure.

## Protect your work

If autosave stops, keep this tab open. Retry when storage is available or use **Review work**. **Keep work** preserves an unavailable autosave. If a separate copy is available, use it to preserve your current edits. Exporting the underlying sky excludes this observer comparison.

**Back to flight** or **O** keeps the study. Returning keeps the current instant if it falls inside the Flight timeline. Otherwise it restores the previous Flight cursor. Choose **Tools → Observer recovery** to resume paused. If you change mass or breakup, Emberwane recalculates the study and keeps the same offset from the new flight end where possible.

Open **Response**. **Reset observer A** or **Reset observer B** resets the selected observer’s gaze and response. It keeps the target and the other observer. **Copy A to B** or **Copy B to A** copies that observer into the other slot. Both share one target. **Reset study** resets both observers, the target, camera and timeline. It returns to the emission peak, paused.

Your current observation can retain one previous edited meteor in this tab. Choose **Restore last experiment** in **Sky → Meteors → Meteor activity**, then reopen Recovery. After a reload, use **Explore → My scenarios → Resume** beside a Recovery autosave to reopen both observers and the selected target, paused. During an example, **View example sky** stays in the visit. **Leave example** restores your earlier sky and can discard edits made during the example. Look in **Other exits** or **More** for additional choices.

## Troubleshooting

- **No star recovery time?** Read the search message. The star may already meet the threshold, remain below it for ten minutes or become obscured. If an obstruction stops the search, later visibility is unknown.
- **Target hard to find?** Try a suggested HIP number in Target, turn on **Mark star** and choose **Center star**. **Custom at gaze** lets you test a chosen magnitude without changing the catalog count.
- **Previous readings shown?** Release the slider and let the update finish. If it fails, choose **Retry recovery**. Keep this tab open to retain the experiment.
