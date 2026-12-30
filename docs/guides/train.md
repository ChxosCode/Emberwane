# Following a persistent train

**Research and earlier studies.** These instructions describe the Train instruments. To resume an existing study from the ordinary sky, look under **More → Library → Earlier studies**. The technical examples and editing routes below use the local development view with `?research`. The ordinary **Resume previous session** action is separate.

A meteor’s bright head may vanish in a fraction of a second. Gas released along its path can keep glowing and drift with the wind. In Emberwane you can pause that glow, change the wind at one height and see which part of the train moves.

## Bend a train with the wind

1. From the observing sky choose **Explore → Follow a persistent train**. This Chicago Geminid releases grains as it flies. The study opens paused one minute after the flight ends. The time reads **+1:00**.
2. Choose **+2m**, then **Fit**. If you see a camera selector, switch from **Centroid** to **Fixed**. This holds your view steady while the gas moves. On small screens look in **More** for time jumps and camera controls.
3. Choose **Wind** below the readings. If folded, use the arrow beside the readings to reopen **Train settings**. Choose **Still**, then **East**, then **Shear** without changing the time. Fold the panel between changes if you need more sky.
4. Select **Path** to draw the meteor’s original route. Compare the gap between the route and the glow near each end. With East, all three wind layers move toward the east. With Shear, the wind changes with height and the train bends.
5. Open **Data** and compare **Mean drift** for Still and Shear. Choose **Fit** again if the brightest patch has drifted off screen.

This example starts with **Enhanced** on. Switch it off and back on while watching the readings. At 40× display gain the train is easier to see, while the calculated light and the observer’s meteor counts stay the same.

## Follow a train from your own meteor

Tap a passing meteor or use **Inspect** beside a featured meteor. In Flight, choose **Tools → Train**. If it is unavailable, open **After flight** for details. Choose **Use Thermal** if prompted, wait for the calculation and select **Simulate persistent train**.

The train needs the vapor released by a Thermal flight or a modified Thermal trial. You can inspect a Thermal prediction while the surrounding observation keeps its original sky model. Selecting a single fragment in Flight still leaves every branch contributing to the train.

## Read the train at one instant

**Light** and **Data** show the observation’s cloud setting. To try a different sky, set clouds in **Sky → Atmosphere → Edit clouds** before inspecting a meteor. The wind here moves glowing gas independently of the clouds. In observation, search “speed” in **Find** for playback speed or cloud wind. Neither changes the Train wind profile.

The summary starts with received light, source light and mean drift. Select **Mean drift → Make primary** to follow the effect of wind. Other choices include length, width and the vapor deposited over the whole flight. Choose **Default** in the reading picker to restore the Train summary. This leaves wind and timing alone. The graph keeps showing the two sources of emitted light.

Use the arrow beside the tabs or **K** to fold the controls. The summary and graph remain usable. **Graph** or **G** hides and restores the plot. Choose **Visit graph** beside the curve, then **Wind** to use Still, East or Shear. Custom means the current wind differs from those presets. Opening Wind leaves it unchanged. A preset affects glowing gas only. Use **Editor** or **Folded view** to return. **Pin to playback** keeps the strip by the clock when space permits. The Wind adjustment remembers its own open or closed state until the tab reloads.

Choose **Help → Current view** or **More → Current view** on a phone. With the sky focused, **S** opens the same snapshot. It gives the dominant source of light, separate source and received measurements, and mean drift. The snapshot stays fixed until **Refresh**. Choose **Reading guide** to visit Help and return to the same reading. The graph shows relative light at the source. Distance, extinction, terrain and clouds can change how much reaches the observer.

A train can produce light while the modeled signal at the site is zero. This can happen with a blocked view or extremely faint light. When the model cannot locate a luminous patch, drift is unavailable. A measured drift of zero means the luminous material has stayed in place.

## Read the clock and the curves

Time is measured from the end of the last physical branch. **Flight end** takes you to zero. Negative times fall during the incoming flight. **Emission peak** jumps to the meteor’s maximum emitted power. Each part of the train starts aging as its own material is released.

Drag across the graph to pause and seek. Choose **First 30 s** to examine the two curves just after the flight. From +2 minutes this returns the cursor to zero and a brief message identifies the jump. **All 15 min** shows the full study. Choose **Chart readings** to read both values at the cursor.

- **Afterglow** is the fast channel. It follows energy lost by the meteor.
- **Persistent** is the slower channel. It depends on the metals released and the assumed availability of ozone.
- **Source light · relative** shows how much light the train produces. The curves share a scale that adjusts to the larger peak in the visible interval. Compare numerical readings when changing the window.
- **Received light · relative** in Data also accounts for distance, atmospheric loss and terrain. To see the difference, pause, note the source values, increase **Extinction** in **Observing conditions** and check again. Less light reaches the site from the same source.

For a closer look, scroll or pinch over the sky, or choose **Camera** in the toolbar or **More**. Reduce the field of view to zoom in. Adjusting the direction switches tracking to Fixed. **Centroid** follows the center of received light. **Brightest** follows the brightest estimated patch. Zooming keeps tracking on. Dragging the sky releases it.

## Change one setting at a time

**Wind.** Edit the east or north component at 85, 90 or 95 km. Use whole numbers from −100 to 100 meters per second. Negative east moves material west. Negative north moves it south. Try changing only the 95 km layer while the camera stays fixed.

**Diffusion.** In Wind, **Initial σ** sets the starting width. **Diffusivity** controls how quickly the gas spreads. Compare 0 and 500 m²/s at the same age. A broader train can look fainter at its brightest point even when it produces the same total light.

**Deposits.** Each bar represents vapor released in a 2 km altitude interval over the whole flight. The highlighted band spans 85 to 95 km. Moving the response curve changes how strongly different heights contribute to the glow. The amount of vapor stays the same.

**Light.** Try reducing Afterglow to zero to isolate delayed emission. Adjust **Rise time** and **Slow decay** to change when that glow builds and fades. Restore Afterglow before comparing the two channels again.

## Playback and shortcuts

Use **Play** and the step buttons. The short window steps one second at a time. The full window steps ten seconds. In accelerated playback unrelated meteors pause while the train evolves against the turning sky. Pause or return to 1× to request the surrounding flights.

With the sky focused, **J** steps back and **L** steps forward. Hold Alt for a one-second step or Shift for a minute. **R** fits the train, **P** jumps to emission peak and **D** returns to Flight. Press **?** for Help. Use **More** for additional actions on small screens.

## Protect your work

If autosave stops, keep this tab open. Retry when storage is available or use **Review work**. **Keep work** preserves an unavailable autosave. If a separate copy is available, use it to preserve your current edits. Exporting the underlying sky excludes this train study.

**Back to flight** keeps this study. Zero on the Train graph is flight end. Returning keeps the current instant if it falls inside the Flight timeline. Otherwise it restores the previous Flight cursor. Choose **Tools → Train** to return paused at the saved offset with your camera, speed and path settings. **Reset** in Wind, Deposits or Light restores the default train settings. **End experiment** discards train edits and returns to Flight with your physical trial intact.

The current observation can retain one previous edited meteor in this tab. After a reload, choose **Explore → My scenarios → Resume** beside a Train autosave. It reopens paused at the recorded offset from the end of flight. Use **Restore last experiment** in **Sky → Meteors → Meteor activity** to recover an edited flight, then resume its train. Check the entry time before replacing a stored experiment.

During a visit, **View example sky** stays in the example. **Leave example** returns to the sky from before your visit and can discard example edits. Look under **Other exits** or **More** for these options.

## Troubleshooting

- **No train light?** Jump to **+10s**. Check that at least one light channel is enabled and that the flight released vapor. Try the guided example for a known bright train.
- **Visible source curve but no glow?** Check the received light in Data. Terrain can block the path. Try a different age or a wider view.
- **Invalid wind?** Correct the value and press Enter or leave the field. Choose **Restore value** or press Escape to discard the draft.

## What the model can tell you

The train illustrates how wind, spreading gas and delayed emission could shape a meteor’s aftermath. The winds are synthetic and the light values use a relative scale. The 15-minute window sets the length of this experiment. Real trains have a range of lifetimes, and the simulation cannot predict whether a particular observed meteor will leave one.
