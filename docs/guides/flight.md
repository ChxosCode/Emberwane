# Inspecting a meteor

**Research and earlier studies.** These instructions describe the Flight instruments. To resume an existing study from the ordinary sky, look under **More → Library → Earlier studies**. The technical examples and editing routes below use the local development view with `?research`. The ordinary **Resume previous session** action is separate.

Flight lets you stop a meteor in midair. You can examine its last few milliseconds, compare predictions for the same incoming particle or change its mass and watch a hypothetical flight.

**After editing**, check the private autosave status in **More → Work** or **Save underlying sky**. Autosaving keeps unfinished work in this browser. An explicit save keeps the observation and any applied meteors. In this tab, **Restore last experiment** returns to one previous edited meteor. After a reload, look under **Explore → My scenarios → Private work** and choose **Resume** to reopen your autosave paused. **Open** starts at the saved opening. Choosing a model or moving the time cursor is safe while you explore.

## Compare two predictions in one minute

1. From the sky, choose **Explore → Inspect a Geminid**. The example opens paused on the same particle that streaks across the opening view. This time you are looking at its Thermal prediction.
2. Choose **Models**, turn on **Compare** and select **Emitted optical power** in the graph. The curves use the same clock and vertical scale.
3. In the **Empirical** row, choose **0.929 s** under **Jump to peak**. At 08:01:27.462 UTC the model predicts about 1,049 watts of light. **Chart readings** gives the numbers at the cursor.
4. Select **Thermal** by its name. The time stays fixed. Thermal predicts about 308 watts at this same instant.
5. In the **Thermal** row, choose **1.178 s** under **Jump to peak**. The cursor advances 249 milliseconds to 08:01:27.711 UTC. The prediction is now about 1,480 watts. The Empirical flight has already ended.

These times belong to this example. For another meteor, use the time in the row you want to inspect. **Emission peak** beside playback jumps to the peak of the active model.

The difference is useful. Two models can agree on the incoming particle and disagree about where and when it shines. **Sky** identifies the model that drives the surrounding observation. Your selection controls which prediction you see for this meteor.

For the August crossing through Pegasus, try **Explore → Inspect a Perseid** from the observation screen. To study a streak you just watched, tap it as it passes or choose **Last meteor**. The featured **Inspect** button always selects the featured crossing while that example is available.

## Read the meteor at one instant

Open **Help → Current view**, **More → Current view** on a phone, or press **S** with the sky focused. The first section describes the applied model and the meteor or fragment at the cursor. The second describes detection across the entire flight. The fixed field’s chance goes with its simulated outcome. Watching the best part of the path can give a different chance.

Choose **Reading guide** to check a term and close Help to return to the same capture. Use **Refresh** for a new snapshot. **Chart readings** follows the cursor instead. It explains the current quantity and lists the displayed series with their values. With the time slider focused, use the arrow keys to step through the measurements.

## Choose what stays visible

Open **Tools → Emission → Composition**. The large summary reading shows emitted power at the cursor. Received magnitude and altitude sit beside it. Choose **Altitude**, then **Na · relative** to follow sodium under Thermal. Changing a reading leaves the graph, playback and color settings alone. Choose **Plot line emission** to change the graph separately.

Select a secondary reading and choose **Make primary** to bring it forward. Choosing an existing reading swaps positions. **Default** restores only the readings in this summary. Your trial and graph stay as they are. You can still choose measurements after folding the editor. The arrow beside the readings reopens it.

## Move through a flight

**Watch** opens with the graph hidden. Choose **Graph** or press **G** to show or hide it. **Fold** or **K** sets aside the editor while keeping its draft. Fold and graph visibility work independently. The clock keeps its current play or pause state.

Choose **Visit graph** (outward arrows) beside the curve to use the editor space for the chart. **Mass** shows the current value. Select it to edit a trial or choose **Hide mass** to give the space back. For a first trial, return to **Experiment → Physical** and change a value or choose **Start Thermal trial**. Opening the adjustment leaves the model unchanged.

Use **Editor** or **Folded view** to return with the current cursor, range and edits. Each workspace remembers whether its adjustment was open until you reload the tab. At high magnification, scroll within the panel or finish typing to see the full graph again.

**Pin to playback** keeps the strip above the clock when space permits. Select the pin again to restore its previous placement. **Detach** and **Attach** set a new placement. On desktop **Expand timeline** lifts the graph temporarily. **Keep detached** leaves it floating when you restore the size. To reach the editor with the keyboard, Tab to **Skip to flight tools** and press Enter.

- Drag the graph to pause and seek. The horizontal scale measures seconds from the original atmospheric crossing at 120 km. The UTC clock gives the corresponding instant in the sky.
- Choose **Zoom** by the playback options or the magnifying glass beside **Chart readings** on a phone. Use **+** and **−** to change the time span around the cursor. **Full** restores the whole flight. Choose **Done** to keep the new range, then **Play** when ready. Closing without a change restores the previous play state.
- Choose **Camera** or **More → Camera** to aim by angle or adjust the field of view. The clock holds while Camera is open. Turning stops Follow. Changing only the field of view keeps Follow on.
- Scroll or pinch over the graph to zoom in time. Pinch or scroll over the sky to change the camera view. Drag the sky to look around. **Frame flight** fits the path, **Center meteor** moves to the current head and **Follow** tracks it. Zooming or tapping to reveal controls keeps tracking on. Drag the sky to release it. Lift both fingers after a pinch before starting a new gesture.
- Select **Replay** to start at entry. **Loop** repeats the flight. On a phone, look under **More** for playback options and extra exits. Use the chevron beside **Tools** to fold or reopen the editor. Drag it up or down in portrait or sideways in landscape.
- With the sky focused, Space toggles playback. **J** and **L** step backward and forward by the selected 1, 10 or 100 milliseconds. Hold Alt for 1 ms or Shift for 100 ms. **P** jumps to the emission peak and **C** toggles comparison.
- With the graph focused, Left and Right move 1 ms, or 10 ms with Shift. Page Up and Page Down move 100 ms. Home and End jump to the visible edges. Open **Help → Keyboard shortcuts** for the commands available here.

## What the model can tell you

**Models** explains the assumptions. Empirical uses observed meteor behavior. Classical estimates drag and mass loss. Thermal adds heating and evaporation. The two numerical models are experimental. An **Experiment** is a trial using your settings. All of these are simulated flights.

**Tools → Overview → Entry details** describes the original particle. Geocentric speed describes its approach before Earth’s gravitational acceleration. Earth-centered speed at entry includes that acceleration. Air-relative speed also accounts for the atmosphere turning with Earth. **Flight data** shows how the selected body changes as you move through time.

To answer “How bright was it from here?”, choose **Tools → Overview → Observation → Received peak** and read **Received magnitude**. Lower numbers mean brighter light.

- **Emitted optical power** measures light produced by the meteor in watts. **Emission peak** always jumps to its maximum, whichever graph is open.
- **Absolute magnitude** gives brightness at a standard distance of 100 km. **Geometric magnitude** uses your actual distance from the meteor. **Received magnitude** also accounts for atmospheric loss and obstructions.
- **Best contrast** finds the most detectable instant against the sky. In the Classical Perseid example, emission peaks at 08:18:22.357 UTC, received brightness at 08:18:22.364 and contrast at 08:18:22.363.

When an aurora is active, **Tools → Overview → Observation** shows the estimated share of sky light from the aurora at the cursor. In automatic mode, compare the reference-field chance with and without the aurora. A bright fold can reduce contrast or move the easiest instant to see the meteor while its direct received magnitude stays the same. Estimates use broad bands. Individual rays and custom colors are visual detail.

Detection covers the whole event. **Watching best path** assumes you look at the most detectable part of the flight. **Reference field chance** applies to the simulated observer’s fixed field. That second probability goes with **Seen** or **Missed**. Turning your camera leaves both probabilities unchanged.

## Try a heavier particle

1. In the Geminid example, open **Experiment → Physical**.
2. Choose the **316** mg preset. At the original Thermal peak the trial emits about 3,887 W. The received magnitude at this cursor is −0.67. The brightest received light across the entire flight is −0.77 mag, at +1.246 s. Choose **Peak detail** to compare the curves without moving the clock. If space is tight, choose **Visit graph** first. The new peak reaches about 4,162 W another 61.4 ms later. Select that peak to jump to it.
3. Compare the new light curve with Thermal. Change the graph to remaining mass. At the same time, how much of each body survives?
4. In **Breakup**, try a split. Selecting a fragment changes its graph and measurements. The other fragments still contribute to the event’s light and detection. **Reset breakup** restores the original breakup rule and keeps your edited physical values.

In **Tools**, **Emission** explores color and elemental composition. **Appearance** compares exposure and optics in slots A and B. **Illumination** explores the flash on the sky and ground. Element, illumination and surface graphs describe one solution. For these quantities the model rows compare **Emitted power at cursor**. Use **Chart readings** for the graph’s own units.

**Enhanced** boosts displayed light 40×. Physical measurements and detection stay unchanged. Choose **Tools → Train** or **Tools → Observer recovery**. Open **After flight** for details and **Use Thermal** if needed. In **Experiment → Material**, **Composition · Element mixture** opens the corresponding emission editor. Browsing keeps the graph, color and physical model unchanged.

## Apply a meteor to the sky

From an empty **Scenario → Meteors** list, choose the offered inspection. If there is no eligible local entry, **Meteor activity → Find a meteor** searches beyond the current minute. **Try a temporary example** opens a separate sky. Applying there changes that example only. Leave it to return to the original sky.

1. In **Experiment**, change a physical value or choose **Start Thermal trial**. Correct unfinished values and wait for the calculation. Select **Apply to sky**.
2. Review the entire meteor, even when inspecting one fragment. **Replace original meteor** keeps the original crossing time and location. **Add as a separate meteor** keeps both, five seconds apart by default. Choose the same time for intentional overlap or ten seconds for a longer gap.
3. The active color recipe goes with the meteor. Use the sky appearance or explicitly choose A or B for the meteor’s optics. Exposure, Enhanced, diagnostic lighting, Train and Recovery stay separate.
4. Confirm to change the working sky. Flight stays paused. **Watch in sky** frames the applied meteor and plays at 1× with about three seconds of lead-in. Your saved opening stays unchanged.
5. To keep the working sky in your library, choose **Save underlying sky** or return to observation and save in Explore. To share that saved version, return to observation and choose **Share** beside the saved sky in **Explore → My scenarios**.

After returning to observation, choose **Meteors** on the workspace rail or **Explore → Authored meteors** to watch or inspect a creation, even after its minute passes. A dark or hidden meteor remains available for inspection. Applied events appear alongside generated meteors in Local entries, All sky and searches. Replacements suppress their original throughout the observation. Updates can move a peak to a different reporting minute. The generated shower model and mass cut leave the applied trial unchanged. Use 1× or slower for authored playback.

In Observation, bright applied meteors illuminate the sky and terrain together. Flight isolates the selected event for measurement, including its fragments. Choosing Off or changing gain in Flight leaves ordinary playback unchanged. To hide environmental lighting during observation, turn off **Environmental flashes** under **Sky → Meteors** with flights enabled.

To adjust an applied event, return to the observation and choose **Explore → Authored meteors → Edit**. In **Timing**, choose **Fixed UTC** or **From start** for atmospheric entry. Compare the offsets from the observation start and the opening in **Entry preview**. Expand **Visibility and location** to see when the meteor lights up. Location moves the entry while preserving its heading and descent. The new path can differ from the generated shower radiant. **More → Duplicate** copies the applied version with its own schedule. Your private trial stays with the original event.

**Update meteor** changes the applied version and keeps its schedule and location. **View applied version** checks it without losing a new preview. **Restore original meteor** removes a replacement. If the original’s shower, seed or mass filter changed, that crossing may be absent. **Remove meteor** deletes an independent addition. Undo is available for one meteor change in this visit and expires on reload or replacement of the observation.

## Protect your work

If autosave stops, keep this tab open. Retry when storage is available or use **Review work**. **Keep work** preserves an unavailable autosave. If a separate copy is available, use it to preserve your current edits. Export includes saved meteor names, applied settings and entry locations. Original sources can reveal a previous location. Review the file before sharing it. Private trials and studies stay here.

**Back to observation** restores the original time and view. **Continue from here** keeps the inspected time and direction, paused, with the original sky model. In a guided visit, **View example sky** stays in the example. **Leave example** returns to the observation from before the visit and can discard edits made in the example. Check **Other exits** or **More** for these choices.

When you leave an edited meteor, choose **Restore last experiment** from **Sky → Meteors → Meteor activity** or **Experiment → Physical** to reopen it paused. Check the shower and entry time. Restoring from another edited meteor swaps the two. Leaving a different edited meteor normally asks before replacing the retained one.

**Reset entire experiment** clears the private changes to the trial, breakup, colors, appearance, lighting and studies. On an authored meteor it returns to the applied version. A restart or a change to the simulation seed, mass cutoff or sky model can clear retained work. Review the warning before continuing.

## Troubleshooting

- **Invalid value?** Correct it within the displayed range or choose **Restore value**. In the focused field, Escape restores the applied value. Physical and Breakup drafts follow this meteor across tools, folding, rotation and graph visits. In a visit the next Escape closes the adjustment, then another returns to the editor. If a menu or Zoom is open, Escape closes it first. A successful private autosave can retain compatible drafts for Resume. Finish edits before changing meteor or leaving inspection. A reset or incompatible breakup choice can clear them.
- **Last Thermal result?** Readings belong to the previous calculation. Try **Retry Thermal** after an interruption or choose **Revert settings**.
- **Trial failed?** Retry an interrupted calculation. If it reached a limit, simplify breakup or choose **Restore previous settings**.
- **Nothing visible?** Check the flight time. A model may have ended, the terrain may block it or the particle may emit no light. A dash indicates an unavailable reading.

## Atmospheric experiments

In new skies, the A and B slots under **Illumination → Sky → Atmospheric assumptions** start with the observation’s aerosol settings. An aerosol edit affects that slot’s scattered light. Compare with the other slot or use **Reset atmosphere** to follow the observation again. Exposure and display gain leave inheritance unchanged. Resume work keeps the overrides private. Applying a meteor to the sky leaves the shared atmosphere unchanged.
