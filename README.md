# Emberwane

Emberwane is an immersive astronomical exploration simulator that runs in your browser. Watch a meteor shower, follow a historical comet into twilight or spend a quiet evening beneath the stars. Choose an observing site and time, adjust the conditions and save a sky worth revisiting.

[Observation guide](docs/guides/observation.md) · [Run locally](#run-locally) · [Architecture](docs/architecture.md)

**Current experience.** [R1](docs/exploration-foundation.md) and [R2 · Natural observation and discovery](docs/natural-observation.md) are implemented locally. Open **Sky → Replay** after the Geminid crossing, or try **Explore → Watch Perseids** and identify Markab. For live adjustments, open **Sky → Meteors**. Local research tools are available through `/?research` on the development server. Earlier milestone notes below include controls now reserved for research. See the [approved scope](docs/product-realignment.md), [vision](docs/product-vision.md) and [roadmap](docs/roadmap.md) for the remaining work on saved observations and integration.

The simulation runs entirely on the client using strict TypeScript, Vue 3, Vite, Three.js, WebGL 2 and GLSL.

[Try the public testing build](https://chxoscode.github.io/Emberwane/). It may lag behind this repository. The [Gold MVP release plan and progress tracker](docs/gold/README.md) covers the first production release. [Gold D](docs/gold/gold-d.md) is deferred until production release preparation begins. The [newcomer study and remaining physical device tests](docs/gold/README.md#deferred-checks) also remain deferred.

**[Milestone 14 retrospective](docs/milestone-14-retrospective.md).** Historical comets are implemented on the local comets branch. Read what the three apparitions taught us about visibility, discovery, replay and performance, and which questions remain open.

**[Comets · Phase F](docs/comet-qualification.md).** Run `npm run qualify:comets` for the local comparison book, historical checks, browser journeys, temporal comparisons and performance report. The [historical comparison](docs/comet-historical-comparison.md) flags a local direction discrepancy at the extreme polar site. The 4 Mbps cold desktop opening also exceeded the startup target. These accepted limitations remain visible in the automated review (exit 3). The testing site remains unchanged.

**[Comets · Phase E.1](docs/comet-observation.md).** In the main app, run `npm run dev` and choose **Explore → Watch NEOWISE**. Try **Find → comets** for Hale-Bopp, McNaught and NEOWISE. Choose **Observe from here…** to compare the suggested clear-sky contrast with the preview at the selected UTC. Brief opportunities are flagged. Click a visible head or bright tail to identify it.

**[Comets · Phase D](docs/comet-visibility.md).** Run `npm run study:comets:live` and open `http://127.0.0.1:5197/`. Choose **Replay twilight** for 45 minutes of NEOWISE at dusk over Duluth in 15 seconds. **Split** compares Integrated with Refined Hybrid II. In **Sky**, use **Read visibility** or **Save reference** before changing clarity, light pollution, landscape or weather. This study runs separately from the application.

**[Comets · Phase C.2.2](docs/comet-dust.md).** Open `http://127.0.0.1:5197/?phase=c22r`. The viewer opens on McNaught at The Entrance on January 19, 2007. Press **Split** to compare Refined Hybrid II with the original Refined Hybrid. Try **Compare → Dust diagnostic → Primary dust only** to isolate the continuous fan. **2**, **V** and **E** select the candidate, the original and C.2.1 Evolving respectively. The study uses [local orbital data](docs/comet-orbits.md) for all three comets. It remains separate from the main app.

**[Comets · Phase C.2.1](docs/comet-activity.md).** Open `http://127.0.0.1:5197/?phase=c2` for Evolving. Choose **Activity** to scrub through the evolving coma. Switch between **Compact** and **Expand** without changing the camera. Choose **Records** to inspect the historical checks, or **Compare → Hold sky** to keep the stars and camera still. **Split** compares Evolving with Fixed Hybrid. The study uses observation-based brightness estimates and illustrated tail scales. The main application remains separate.

**[Comets · Phase C.1](docs/comet-catalog.md).** Choose **Compare → Fixed Hybrid** or open `http://127.0.0.1:5197/?phase=c1` for the original fixed model. Select the UTC clock to change the date and use **Location** to observe from your own coordinates. **Follow** tracks the head.

**[Comets · Phase B](docs/comet-prototypes.md).** Use **Phase B** in the historical viewer or open `http://127.0.0.1:5197/?phase=b`. Start with Hale-Bopp at 32°, switch **A / B / C** or drag the **Split** divider. Try **M3** at 600× to watch McNaught set. This local research viewer runs separately from the application.

**[Comets · Phase A](docs/comets.md).** Run `npm run study:comets` and open `release-evidence/comet-study/Comets.html`. Compare 16 original offline sky plates for NEOWISE, Hale-Bopp and McNaught at matched scales. The study uses dated positions and illustrative light.

**[Milestone 9 retrospective](docs/milestone-9-retrospective.md).** See what changed across Scenarios and Aurora, atmosphere and clouds, and Carbon Neutral. The review covers the local M9 branch through P5. Tester deployment remains a separate decision.

**[Phase E · Clouds in the working sky](docs/cloud-integration.md#creative-controls).** Run `npm run dev`, choose **Sky → Atmosphere → Edit clouds** and select a preset. Tune the weather, regenerate the pattern or preview a drifting cloud or pinned gap in **Placements**. Open **Conditions** to measure light transmission. After turning the camera, choose **Refresh conditions** to sample the new direction. Save and share the result with the sky. **Cloud quality** stays local to this device.

**[Phase D.2.5 · Environmental lighting refinement](docs/cloud-interaction.md).** Run `npm run study:clouds` and open Passing moonlight at `http://127.0.0.1:5196/?phase=d2`. Press **1–3** for Clear, Direct and Integrated, or **S** to compare paused frames. Replay CL46 to see a hidden fireball light the cloud base. Use **Adjust → Readings** in CL51 for a small drifting cloud and CL53–54 for Mountain Valley. This is an isolated study.

**[Phase D.1.5 · Volumetric cloud artistic redevelopment](docs/cloud-art.md).** Run `npm run study:clouds` and open the four cloud candidates at `http://127.0.0.1:5196/?phase=d15`. CL02 opens on Evolved at Balanced 448. Choose **Adjust → Lab → Rendering → High 640** for a finer cloud buffer. Press **1–4** to switch, **S** to pause and compare, or **H** to hide controls. Try CL39 for the underside and CL43 for a moonlit bank. The three modern candidates use one low layer. The main application and saved skies stay unchanged.

**[Phase D.1 · Celestial visibility and direct light](docs/cloud-direct.md).** Start `npm run study:clouds` and open the D.1 viewer at `http://127.0.0.1:5196/?phase=d1`. Select **Replay crossing** to follow the Geminid through CL22. Switch between **D.1 direct**, **C.5.5** and **Clear** at the same moment. Try **Adjust → Readings** on CL36–38 to inspect a stellar veil, separate fragments and a drifting train.

**[Phase C.5.5 · Cloud renderer qualification](docs/cloud-qualification.md).** Start `npm run study:clouds` and open the qualification viewer at `http://127.0.0.1:5196/?phase=c55`. Balanced 448 opens first. Press **S** to compare Linear 384. The short desktop assessment supports continuing into Phase D with limitations. Full-duration and physical phone testing remain pending.

**[Phase C.5.4.5 · Integrated cloud renderer and quality profiles](docs/cloud-profiles.md).** Start `npm run study:clouds` and open the profile viewer at `http://127.0.0.1:5196/?phase=c545`. Press **S** for a split view. In **Adjust → Compare**, pin a profile or start a blind comparison. Both views share the same sky. Votes last until reload. The main app uses the selected generator through E.1.

**[Phase C.5.4.4b · Temporal reconstruction and motion compensation](docs/cloud-temporal.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c544b`. Select **CL24 · Side-lit towers**, then **Adjust → Compare → Play camera pan**. Compare Linear with Camera, then try Detail or Smooth. Pause or seek to return to an independent frame. This experiment is confined to the research viewer.

**[Phase C.5.4.4a · Deterministic sampling and spatial reconstruction](docs/cloud-spatial.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c544a`. Choose **CL24 · Side-lit towers**, press **M** and use **Adjust → Compare → Camera motion**. Compare Configuration B with a smaller cloud buffer, then try **Solar glow** in CL23. This is a local research viewer.

**[Phase C.5.4.3 · Illumination and atmospheric optimization](docs/cloud-optimization.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c543`. Choose **CL23 · Backlit cumulus**, pause with **M** and drag the divider. Use **Adjust → Compare** to revisit the open, edge and covered Sun. The study does not change production skies or saved observations.

**[Phase C.5.4.2 · Adaptive volumetric sampling](docs/cloud-sampling.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c542`. Choose **CL24 · Side-lit towers**, press **M** and compare Fixed with Combined along the horizon. Try **Adjust → Sampling → Transmission error**. This study is separate from the production sky.

**[Phase C.5.4.1 · Rendering diagnostics and reconstruction](docs/cloud-reconstruction.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c541`. Pause with **M**, then drag the divider across the bank in **Daylight**. Try **8-bit** and compare the same edges. **Adjust → Lab** reports the texture format and memory. Linear is the selected reconstruction baseline.

**[Phase C.5.3 · Cloud lighting and atmospheric depth](docs/cloud-lighting.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c53`. Choose **CL24 · Side-lit towers**, press **M** and drag the divider. Try **Illumination** or **Atmosphere** to isolate a change. In **CL22 · Passing window**, use **Adjust → Readings → Measure meteor → Cloudy peak**. This is a local research viewer.

**[Phase C.5.2 · Cloud morphology and evolution](docs/cloud-morphology.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c52`. In **Daylight**, press **M**, then **S** to compare generators. Try **Adjust → Shape → Compare settings** from a single experimental view. Use **Readings** in **Moonlit Geminids** to measure both sides together. This study leaves the app and saved skies unchanged.

**[Phase C.5.1 · Cloud diagnostics](docs/cloud-diagnostics.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c5`. Choose **Daylight**, press **M** and compare **Adjust → Lab → Steps** with Standard. Try **Shadows** at the Moonlit Geminids crossing. The [field photograph guide](docs/cloud-references.md) covers five cloud families.

**[Phase C · Procedural clouds](docs/procedural-clouds.md).** Run `npm run study:clouds` and open `http://127.0.0.1:5196/?phase=c`. Choose **Moonlit Geminids**, press **M**, then use **Adjust → Readings → Measure meteor**. Shape the sky in **Weather** and place clouds and clearings in **Regions**. This local study keeps its settings separate from the app and saved scenarios.

**[Phase B · Clear skies](docs/clear-sky.md).** New observations and astronomical examples use the new atmosphere. Older scenarios keep their own optics. To try the new model without changing the original, choose **Save a copy → Use new atmosphere**. Run `npm run study:clouds` and open `http://127.0.0.1:5196/?air` to compare the original sky, Phase A and Phase B.

**[Atmosphere and cloud study](docs/cloud-study.md).** Run `npm run study:clouds` to open a separate local viewer at `http://127.0.0.1:5196/`. Compare A, B and C in the same sky with **S**. Choose **Adjust** to shape the layers or place a clearing. This research viewer leaves saved skies and the public testing build unchanged.

**Carbon Neutral on the M9 branch.** Use **Sky** for live controls, **Find** for objects and tools, and **Scenario** for the opening and its preview. The observation title opens **Observation settings**. [Browse the live sky](docs/guides/observation.md#browse-the-live-sky) for a quick tour.

**[Carbon polish P5 · Targeted corrective polish](docs/carbon-polish.md#p5--targeted-corrective-polish).** With larger text, the observation form and Flight graph give the active field and its correction more room. Train and Recovery keep the study name and return action visible. The measurement picker follows changes to the screen’s safe area.

**[Carbon polish P4 · Integrated review](docs/carbon-polish.md#p4--integrated-verification-and-review).** The combined application completed 23 scripted audit journeys. The review identified four layout problems addressed in P5.

**[Carbon polish P3 · Observation, discovery and creation](docs/carbon-polish.md).** Search “Perseids” in **Find**. Visit the August example or review a start at your own site. To create a meteor, open **Scenario → Meteors** and follow the inspection offered there.

**[Carbon polish P2 · Scientific workspaces](docs/carbon-polish.md#p2--scientific-workspaces).** Try **Explore → Inspect a Geminid → Experiment → 316**. Choose **Visit graph** beside the curve and open **Mass**. Use **Editor** to return with the trial and cursor. Try **Wind** in Train or **Observer** in Recovery. Each remembers its own choice until reload.

**[Carbon polish P1 · Interaction correctness, trust and recovery](docs/carbon-polish.md).** Set a lead in **Edit opening → Meteor**, choose **Frame for opening** and compare **Preview peak**. When sharing a saved sky, use **Review** to check the locations included in the file.

**[Carbon II.E · Shared controls](docs/carbon-utilities.md).** Press **S** over the sky for a frozen reading. Open **Reading guide**, switch to **Camera** and return to **Current view**. Choose **Refresh** to measure the new direction. On a phone, start in **More**.

**[Carbon II.D · Observation and scenario dialogs](docs/carbon-dialogs.md).** Open **Explore → Winter’s Last Light → Scenario → Edit opening**. Select a thumbnail to preview its brightest received instant. **A** attaches or detaches the strip, **T** toggles it and **K** folds or reopens the editor.

**[Carbon II.C · Scientific workspaces](docs/carbon-studies.md).** Try **Explore → Follow a persistent train**. Select **Mean drift → Make primary**, then press **K** to fold the editor. **G** toggles the graph independently. Flight, Train and Recovery each keep their arrangement while you study the same meteor.

**[Compose and share a night](docs/scenario-composition.md).** On the M9 branch, run `npm run dev` and choose **Explore → Winter’s Last Light**. Watch three Geminids of increasing brightness under an aurora, then choose **Explore → Scenario** to frame a meteor, preview phone and desktop views and save a personal variation.

**[Try Aurora](docs/aurora-controls.md).** On the M9 branch, run `npm run dev` and choose **Explore → Aurora**. Select **Creative storm** for an immediate display or try the simulated oval. Edit live, compare detection in Flight and save the sky from Explore. The default opening keeps auroras off. The [9F comparison viewer](docs/aurora.md) remains available separately.

[Milestone 9 — Scenarios and Aurora](docs/milestone-9.md) reached [local qualification at 9I](docs/scenario-qualification.md#local-qualification-results) before the [later changes on the feature branch](docs/milestone-9-retrospective.md#which-evidence-travels-forward). The [scenario library](docs/scenario-storage.md) saves skies in this browser. [Personal workspaces](docs/scenario-storage.md#resume-work-in-9b3e) keep unfinished studies separate. [9B.3f](docs/milestone-9.md#9b3f-verification) verified all four workspaces through Chromium restarts. [9B.4](docs/milestone-9.md#9b4-verification) adds local file exchange. [9B.5](docs/milestone-9.md#9b5-verification) protects work when storage or an autosave is unavailable. [9B.6](docs/milestone-9.md#9b6-verification) completes the library with verified transfers, restarts and upgrades. [9C.1](docs/authored-meteors.md) adds the internal authored meteor model. [9C.2](docs/authored-meteors.md#apply-to-sky-in-9c2) lets you apply experiments to the observation, replay them and save the resulting sky locally. [9C.3](docs/authored-meteors.md#scheduling-and-placement-in-9c3) adds timing, independent copies and geographical placement. [9C.4](docs/authored-meteors.md#combined-observation-in-9c4) brings applied meteors into the timelines, searches and detection reports. [9C.5](docs/authored-meteors.md#manage-and-share-in-9c5) adds public meteor names and complete authored file exchange. [9C.6](docs/authored-meteors.md#determinism-and-verification-in-9c6) completes 9C with reproducible authored skies, browser replay and the 9C.4 upgrade check. [9D](docs/authored-meteors.md#environmental-flashes-in-9d) brings overlapping fireball light to the atmosphere and both landscapes. The [earlier roadmap](docs/history/roadmap.md#9-scenarios-and-aurora) records the original scope. [Further shower catalog work](docs/milestone-8.md) remains deferred.

Emberwane opens on a **simulated Geminid shower** at 1× over Chicago on December 14, 2026. Keep looking near the center for about seven seconds. The observer starts in **Open Sky** with illustrative dark rural conditions, independent of actual Chicago sky brightness. Press **H** for an unobstructed view. Choose the location to move, or press **T** to scrub through twilight. **More → Settings** or **M** opens the detailed restart form.

After the streak fades, **Watch again** restores the original framing and plays at 1× from three seconds before the meteor lights up. **Inspect** pauses the featured meteor at its Empirical peak. Missed the prompt? Both actions stay in **Sky → Meteors → Meteor activity**, even after the minute changes. **Rewind 10 seconds** keeps your current direction. **Last meteor** or **I** can select a fainter meteor that passed through the view more recently.

For a summer sky, choose **Explore → Watch Perseids**. Look high in the south for a bright streak across Pegasus about seven seconds in. **Explore → Inspect a Perseid** opens the same meteor at maximum light. See the [Perseid observing guide](docs/perseids/observing.md) for the exact event and settings.

Choose **Sky → Stars & planets → Sky display** for **Sky appearance**, **Planets**, **Milky Way** and **Twinkling**. Natural and Detailed use the same 8,870 catalog stars. For a quiet sky choose **Explore → Explore the night sky**. For the original camera demo choose **Explore → Fictional demo** or open the app with `?demo` in its URL. See the [stellar rendering and validation guide](docs/stellar-rendering.md).

Choose **Explore → View the Milky Way** for a dark July night in northern Chile. The Galactic center is near the middle of the screen. Pause and switch between **Natural** and **Detailed** to compare the same sky. **Leave visit** restores your observation. The [Milky Way guide](docs/milky-way.md) explains the source data and display limits.

Choose **Explore → Moonlit Geminids** to see a meteor pass beneath a nearly full Moon and Jupiter. Turn **Moonlight** off in **Sky → Atmosphere → Sky conditions** and choose **Watch again** to compare. Expand **Astronomical details** under **Sky → Observation** for planet bearings. The [Moon and atmosphere guide](docs/moon-and-atmosphere.md) and [planet guide](docs/planets.md) cover the calculations, controls and reference observations.

Choose **Find** or press **N**. Try `Castor`, `α Gem`, `66 Gem`, `HIP 36850` or `Gemini`. **Sky → Stars & planets → Sky guides → Show shower guide → Frame shower guide** shows the Geminid radiant relative to Castor and Pollux. For a flight comparison choose **Explore → Inspect a Geminid → Overview → Show radiant relationship**. See [navigation and meteor geometry](docs/sky-navigation.md) and the [catalog sources](docs/sky-catalog.md).

## Apply a meteor to your sky

Choose **Explore → Inspect a Geminid → Experiment → Physical**. Choose **316** in the mass presets. Compare the light at the cursor with the new peak and choose **Apply to sky** when ready. Replace the original or keep it and add a second meteor. Confirm and choose **Watch in sky**.

**Sky → View all** opens the working sky. Select a meteor to see its details without moving the camera or clock. **Explore → Authored meteors** lists your creations, including dark or hidden events. Inspect one to try more edits. **Update meteor** changes the working sky. Reset returns to the applied version. **Restore original meteor** removes a replacement. **Remove meteor** deletes an independent addition. One-step undo is available in this visit.

Choose **Edit timing & location** in View all or **Edit** on an authored meteor card. Use fixed UTC or signed seconds from the configured scenario start. **More → Duplicate** creates a separate copy five seconds later by default. Try **Location → Bearing and ground distance**, enter 315° and 75 km, and choose **Preview**. Confirm, then **Watch** the copy. Moving the observer leaves the entry at those coordinates.

Bright authored meteors illuminate the sky and landscape together, even behind you. For a comparison at the same instant, pause and switch **Sky → Meteors → Environmental flashes** off and on with flights enabled. This local choice lasts until reload. See the [eight lighting scenarios](docs/authored-meteors.md#eight-lighting-scenarios).

Play at 1× or slower to see authored flights. Squares mark authored meteors on the Local entries and All sky timelines. **All sky → Detection breakdown** separates generated and authored contributions to the current minute. The shower seed and minimum mass affect only generated meteors. [Authored meteor details and limits](docs/authored-meteors.md#preparing-and-presenting-the-working-sky) explain the playback, private editing and reporting rules.

## Save a sky

1. Choose the view and time your sky should open on. To catch a meteor you just saw, rewind a few seconds first.
2. Choose **Explore → Save current sky**. Check the opening UTC and name, then select **Save**. Explore holds the displayed instant and camera. Closing it lets your original observation continue.
3. Choose **Explore → My scenarios → Open** in the same browser. A new sky defaults to paused at the recorded time, direction and zoom. **Scenario → Edit opening** lets you choose an opening, speed and autoplay. **Reset view** restores the camera alone. **Reopen** returns to the saved sky and its opening.

**Save changes** updates the committed sky and keeps the original opening unless you applied a new one. **Replay opening** plays the working version from its opening. **Save a copy** makes your current variation active under a new name. Check **Use current time and view** to start the copy at a different moment. The row menu can rename, duplicate the saved version or delete it. Deleting the current scenario leaves the sky on screen.

During Flight, Train or Recovery, choose **Save underlying sky** in the toolbar or **More**. This saves the observation you would return to. Applied meteors are included. Unapplied trials and studies stay private. A saved example opens later as an ordinary observation. The elapsed-time fictional demo requires switching to an astronomical observation before saving or opening.

**Resume your work.** Before closing the browser, wait for **Autosaved**. An edit that is still pending can be lost. Restarting Emberwane opens a fresh sky. Choose **Explore → Resume work** for recent work or **Explore → My scenarios → Resume** beside an autosave. An observation, Flight, Train or Recovery study opens paused. Look under **Unnamed sky** if you never saved a named scenario. Reopen Observation settings to finish a staged form.

An autosave can include observation coordinates, experiments and unfinished fields. There is one slot per named sky and one for unnamed work. A saved sky and a private autosave can differ. **Save a copy** keeps both versions. In a row’s menu, **Discard work** removes the autosave and keeps the saved sky. If another tab has competing edits, review them before resuming or replacing anything. [Recovery and privacy](docs/scenario-storage.md#resume-work-in-9b3e) explains how the local records work.

The library uses this browser profile and site. Clearing site data or ending a private browsing session can remove local scenarios. A different browser, hostname or port has a separate library. There is no account or automatic synchronization.

### If autosave stops

Keep the tab open. **Retry autosave** or **Retry storage** can help after a temporary interruption. If storage is full, free space without clearing this site’s data. If two tabs edited the same work, **Review work** lets you save a separate copy.

In **Explore → My scenarios**, choose **Review work** beside an unavailable autosave. **Keep work** leaves it intact. A compatible saved sky can still be opened or exported. An export excludes private work. Only if you no longer need that autosave, choose **Discard unavailable autosave** and then **Discard autosave**. This permanently frees just its slot. An open investigation stays in the tab. The next edit can begin autosaving again. See [recovery and safeguards](docs/scenario-storage.md#workflow-integration-and-recovery-in-9b5).

## Share a saved sky

In **Explore → Authored meteors**, choose **More → Rename** to give a meteor a public name of up to 48 characters. Clear the name to use the automatic label. **Details** shows the source and applied settings even when the meteor is hidden. Save the working sky before exporting changes.

Use **Scenario → Share saved sky** for a named sky or **My scenarios → Share**. Both open the saved revision. **Choose another location** and **Preview** let you change the file’s observer and framing. Review any retained creative aurora anchor, including while off. You can exclude inactive creative settings from this copy. Check the public title and choose **Review** beside **Exact coordinates** before selecting **Download file**. A `.emberwane.json` file contains the saved sky and its opening, including the exact latitude, longitude and elevation. Changing the public title leaves the local name alone. Anyone with the file can read those coordinates. For an authored sky, expand **Review included meteors** to check public names, applied settings and exact entry locations. Original sources can reveal an earlier location after you move a meteor or change sites. Private studies, drafts, autosaves and unsaved changes stay in your browser.

To try someone’s sky, select **Explore → My scenarios → Open scenario file**. Review the opening and choose **Open sky**. This replaces the observation after the sky is ready. Select **Explore → Save a copy** to keep your own version. The original file is unchanged. [File compatibility](docs/scenario-storage.md#portable-scenario-files-in-9b4) explains the size limits, supported versions and what to do if opening fails.

## Run locally

Use Node 26 and npm. The initial development environment was an Apple silicon MacBook Air running Node 26.13.1 and npm 11.20.0. The browser needs WebGL 2 and support for textures at least 4,096 pixels wide.

For a fresh machine or a release comparison, see [reproducing the pre-Gold baseline](docs/gold/reproducibility.md). It covers the source tag, clean installation, scientific cases and visual checks.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The app loads its font, shaders and landscape locally. No account, API key, database or backend is needed.

## Pauses, errors and recovery

- If the application cannot start, check the connection and choose **Reload**. A slow download can finish while the recovery button is visible.
- Observation starts after the first frame with the verified stellar catalog and horizon. The Milky Way can finish loading while you watch. The fictional demo checks the horizon when you first open astronomical settings or a guided sky.
- If the horizon check fails, choose **Retry** to check it again or **Stay here** to keep watching the demo. A failed landscape change keeps the current panorama and observation.
- If Flight, Train or Recovery cannot open, retry or return to your previous view. A failed guided launch can return directly to the observation you parked. After repeated failures, **Reload and discard work** starts a fresh session and clears unsaved changes and in-tab experiments. Scenarios already saved to the local library remain available.
- Switching tabs or locking the device freezes the sky at the last displayed instant. Returning resumes the previous speed if playback was running. A paused observation stays paused.
- If you see **Illustrative Milky Way**, choose **Sky → Stars & planets → Sky display** and use **Retry** beside the Milky Way setting. The sky remains usable with an approximate band.
- If the sky loses its graphics context, wait for the redraw. **Retry** can rebuild the graphics without replacing your open experiment. Reload only if you accept losing this session.
- For temporary calculation failures, **Retry sky** keeps the requested UTC. A search retry continues from the interrupted minute. After 30 visible seconds without forward progress, a restart option becomes available. There is no automatic timeout.
- If an experiment reaches a solver limit, adjust the inputs or choose **Restore previous settings**. For complex erosion, try fewer mass bins or release batches. These settings affect the result, so Emberwane leaves the choice to you.
- An expensive Recovery edit holds study time and labels the previous readings until the update finishes. The selected observer’s controls show your latest values. Playback resumes if it was running and no other interruption remains.
- When a changed Thermal model is pending, the label identifies the last applied result. Retry or revert the change before using that result for a dependent action. A replacement physical trial follows the stricter rule in [the inspection guide](docs/inspection.md).
- For a numeric edit, press Enter or leave the field to apply a valid value. An invalid draft stays visible with its range and last applied value. Choose **Restore value** or press Escape to return to that value.

## Help and visitor guides

Open **Help** with the question mark, **More → Help** on a phone or the `?` shortcut. **Using this view** starts with tasks for your current workspace. Expand a topic for instructions. Playback continues if the sky is playing. Choose **Current view** from the utility shelf, use **Capture current view** on a wide observation toolbar, or press `S` with the sky focused. The reading stays fixed while the clock runs. **Reading guide** opens Help without losing the snapshot. Switch back or close the tool to return. Choose **Refresh** for a new sample. **Keyboard shortcuts** reflects the active view and available models. **How the model works** includes scientific terms and credits.

Download the current Markdown guide from **Using this view**, or expand **All guides**. Each file includes the essential instructions and can be read offline in a text editor. The simulator itself still needs its normal resources.

| Guide                                     | Use it to                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------ |
| [Observation](docs/guides/observation.md) | Replay a meteor, explore both showers, configure the sky and try the fictional demo. |
| [Flight](docs/guides/flight.md)           | Compare models, interpret brightness and return to an edited meteor.                 |
| [Train](docs/guides/train.md)             | Follow glowing vapor and compare wind settings.                                      |
| [Recovery](docs/guides/recovery.md)       | Compare two observers, set a gaze and follow a target star.                          |

If a guide fails, choose **Retry download**. An old tab may request a file that a site update replaced. Keep that tab open to retain your work. Use **Open current site in a new tab** when offered, then **Help → All guides** there. Each tab has its own session.

## Explore the sky

**Explore** starts with **Watch Geminids**, **Watch Perseids** and **Custom observation**. Under **Explore the sky**, visit a moonlit shower, a quiet winter sky, the Milky Way or the fictional demo. **Investigate meteors** opens a paused scientific study. **Compare** offers landscapes and fragment exposures.

Open **Sky** for highlights and four subjects. These controls follow the current playback state. Use the minus button to fold an editor and the named shortcut to reopen it.

| Choose                    | What you can do                                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sky → Observation**     | Check astronomical details and planet bearings, change landscapes or open settings for a different time or place.                                               |
| **Sky → Meteors**         | Switch flights, markers, paths, color and enhancement. Open **Meteor activity** to inspect the local and all-sky timelines.                                     |
| **Sky → Atmosphere**      | Open Aurora or adjust sky brightness, clarity, sunlight, moonlight and the reference observer in **Sky conditions**.                                            |
| **Sky → Stars & planets** | Set sky appearance, Milky Way, planet visibility and twinkling in **Sky display**, or use **Sky guides** to identify objects and trace constellations.          |
| **Sky → View all**        | Browse the current shower, aurora, authored meteors and environment. Choose an item beside the list on desktop or open its details in the same space on mobile. |

**Find** searches the sky catalog, named meteors in this sky, controls and temporary examples. Search “Geminids” to distinguish the radiant, shower controls, temporary Watch example and local setup. Try “speed” or “seed” to pick a particular control. **Back to results** restores the search. **Find a meteor** in the activity panel runs a separate search for a simulated sighting.

**View all** keeps the sky running or paused as you left it. Select **Overview** on desktop or **Opening details** in a compact layout. Event offsets use the configured opening, or the observation start when no opening is set. Choose **Scenario** to hold the live observation and preview an opening. [Try this sequence](docs/scenario-composition.md#browse-the-working-composition) with Winter’s Last Light.

**Explore** holds the last displayed moment. Closing the menu resumes the same speed or keeps the sky paused. **Help** lets playback continue. **Current view** updates its snapshot when you choose **Refresh**.

The opening sky and the three Watch experiences offer a featured meteor while flights are on, the Empirical model and original seed are selected, and the mass filter includes the event. Changing the camera, landscape, lighting or display keeps the same meteor available. The **Inspect a Geminid** example uses the opening particle's Thermal peak for comparison.

Open **Explore** from the observation view. The Geminid examples use seed 837294 and a 0.2 mg cutoff. The Moonlit visit uses December 14, 2024. The other Geminids use December 14, 2026. The observation, inspection, fireball, split, erosion and train examples share the particle entering at 08:01:26.533 UTC. The landscape comparison follows a different meteor low in the south.

| Choose                    | What you will see                                                                                                                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Watch Geminids            | The Empirical sky at 1× from 08:01:20 UTC. Keep looking north for about seven seconds. The shower continues at its modeled rate.          |
| Watch Perseids            | An August night in Chicago. A Perseid crosses Pegasus seven seconds after the 08:18:15 UTC start.                                         |
| Custom observation        | Open Observation settings to choose a shower, site, time and conditions.                                                                  |
| Moonlit Geminids          | Chicago on December 14, 2024 at 08:06 UTC, with the reference observer facing 265°. Local entry 3 of 19 peaks near +8 s.                  |
| Explore the night sky     | The same north-facing winter sky with both Geminid layers off.                                                                            |
| View the Milky Way        | Northern Chile, July 14, 2026 at 00:00 UTC. The Galactic center is 51° above the eastern horizon. Both meteor layers are off.             |
| Fictional demo            | The original 82,000-point synthetic hemisphere and frequent illustrative meteors.                                                         |
| Inspect a Geminid         | The original 110.734 mg particle at its Thermal peak. Try **Compare** to see other model predictions.                                     |
| Inspect a Perseid         | The same 112.197 mg particle at its Empirical peak. Compare with the later Thermal and Classical peaks.                                   |
| Explore a fireball        | A hypothetical 1 kg trial at peak light. Choose **Look away** to watch the terrain, then switch **Flash** on and off at the same instant. |
| Follow a persistent train | A continuous-erosion experiment with synthetic winds, one minute after the flight. Its relative light is enhanced for display.            |
| Compare landscapes        | Replay one southern Geminid at 08:03:48.871 UTC over Open Prairie and Mountain Valley.                                                    |
| Inspect a split           | Eight coincident fragments. Compare a fixed shutter in A with tracking in B at the same 16 ms exposure.                                   |
| Inspect grain lag         | The same particle undergoing continuous erosion. Slower grains remain visible behind the tracked leader.                                  |

For **Inspect a split** and **Inspect grain lag** under **Compare**, open **Appearance → Measure** if you closed the panel. Switch A and B with the buttons or the **B** key. Watch the sky and the **Exposure** row together. Tracking removes the streak from motion during the shutter. The light spans 0″ in the split and 3.24′ in the erosion case before optical blur. Both examples open paused at 1° with normal brightness.

### Returning to the sky

**Example** marks a temporary visit. Open **Explore** to see which sky is waiting, the time and playback state it will return to and whether it has a saved experiment. Switching examples keeps that same way back. The current example is labeled **Restart**. If you cancel a discard warning, Explore keeps your place and the clock stays held.

| Action              | Where it takes you                                                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Back to observation | Your sky, camera, clock and playback from before inspection.                                                     |
| View example sky    | The temporary sky for the example, even if you started directly in a paused study.                               |
| Leave example       | The observation or demo and saved work from before your first example.                                           |
| Continue from here  | The inspected time, direction, landscape and conditions, paused at observation zoom with the original sky model. |
| Back to flight      | The selected meteor, paused. Train and Recovery settings are retained.                                           |

With three or more destinations, use **Other exits** for secondary actions. On small displays, look at the top of **More**. **I** returns from inspection to the current observation or example sky. Escape dismisses one layer at a time, starting with a draft, menu or panel.

**Custom observation** starts from the visible astronomical example. Cancel to resume it. Applying those settings creates a new custom sky and ends the visit. Emberwane asks before replacing a changed sky or discarding experiments in either observation. Saving a sky leaves experimental edits in the tab.

### Compare landscapes

Choose **Explore → Compare landscapes**. In Flight, switch between **Open Prairie** and **Mountain Valley**. The sky, camera, seeded meteor, UTC and physical light curve stay fixed. Look at the received magnitude and visibility. The south-facing reference observer sees the meteor over the prairie. The valley trees obscure it completely. Choose **Leave example** to return.

To change the landscape in a custom sky, choose **Sky → Observation → Landscape**. During Flight, Train or Recovery, open **Observing conditions**. The **Landscape** selector is independent of coordinates, time and the **Sky brightness preset**. Expand **Landscape details** to see how much sky is open and turn the camera with the horizon profile. The landscapes are illustrative at every site.

Both landscapes cover a full 360° turn. Mountain Valley frames a broad southeastern saddle with dark pines, layered blue ridges and traces of snow. Open Prairie keeps a low skyline, an isolated oak and a field of fine, wind-combed grasses. Use **Landscape details → Landscape quality** to choose **Compact** (4K), **High** (8K) or **Auto**. Both tiers use the same scientific mask for each location.

To try the [prairie breeze](docs/prairie-motion.md), choose **Sky → Observation → Landscape**. Select **Open Prairie**, then expand **Landscape details** and enable **Grass motion**. Point the camera toward the horizon at 1×. Motion starts off, stops during fast-forward at 30× and above, and follows your device’s reduced-motion setting.

Read the [panorama production and performance guide](docs/panorama-production.md), [landscape switching and validation guide](docs/landscapes.md) and the [Open Prairie asset guide](docs/prairie-assets.md).

### Configure a sky

Open **Observation settings** from the title in the upper left, with **M** or through **Explore → Custom observation**. The clock holds while you edit. To adjust the current sky without restarting, use **Sky** or the activity button beside playback.

1. **Choose a shower.** Switching to Perseids in December keeps the December date. Choose **Use peak date** beside the seasonal warning to set the modeled peak date in the selected year. It keeps your UTC time and location. You can keep an inactive date. **Out of season** follows the live clock. Authored events keep their schedules.
2. **Set location and time.** All dates and times are UTC, even if the picker uses AM and PM. Use negative coordinates for south and west. **Use Chicago preset** replaces the coordinates, elevation, date and time with Chicago at 08:00 UTC on December 14, 2026 for Geminids or August 13, 2026 for Perseids. It keeps the other settings. For a specific framed meteor, use the matching **Watch** example in Explore.
3. **Check meteor activity.** Enable flights for visible streaks. **Show entry markers** marks simulated crossings at 120 km. Turn both layers off for a sky without meteors. Empirical is the default model. Classical and Thermal offer experimental material settings. Thermal also supports breakup.
4. **Review the remaining settings.** In **Sky & display**, choose **Landscape** for a preview of the horizon or **Sky conditions** for light pollution, clarity, sunlight, moonlight and the simulated observer. **Meteors → Advanced shower settings** holds the simulation seed and minimum mass (initially 0.2 mg for Geminids or 0.022 mg for Perseids). **Display** controls gain, color, optics and paths. Each shower remembers its own mass, model, material and breakup choices during this visit.

**Read the preview.** Activity compares the incoming stream with its modeled peak. Local visibility also depends on the radiant’s height, sky brightness and terrain. Near-peak activity can coincide with daylight. Try a different UTC time or location, or proceed to study these conditions. If flights are off, choose **Enable flights** to turn on the meteor layer and keep your other choices. Use the preview chevron for the readings and additional warnings.

**Check the start time.** Choosing **Restart observation** returns to the configured UTC even if you leave every field unchanged. It clears featured replay and selections. Speed resets to 1×. Zoom and your play or pause choice carry over. The camera centers on the radiant if it is at or above the horizon and otherwise keeps its direction.

From a guided example, **Start custom observation** ends the visit. From the direct demo, choose **Start observation**. Review any saved-work warning before continuing. Canceling that warning leaves your draft intact. Closing settings returns you to the original sky at the held instant.

### Find and inspect a meteor

In **Sky → Meteors → Meteor activity**, choose **Local entries → Find a meteor** for the next sighting by the simulated observer. The search includes the entire sky, even behind the camera. It opens a flight at its reference detection instant. **Last meteor** instead recalls a recent visible meteor in your own view. Select **All sky** for candidate rankings or **Activity details** for local flux and speed.

Flight opens in **Watch** with the graph tucked away. Choose **Models** to compare predictions or **Experiment** for physical settings, material and breakup. Open **Tools → Overview** for visibility and measurements. **Emission**, **Appearance** and **Illumination** share the flight timeline. Choose **Tools → Train** or **Tools → Observer recovery**. **After flight** explains eligibility and Thermal setup. See the [flight workspace guide](docs/inspection.md). Open **?** for instructions, keyboard shortcuts and model explanations for the current view.

### Small screens and accessible controls

- In Flight, use **Fold** or **K** to set the editor aside without losing its draft. Toggle **Graph** with **G**. **Visit graph** borrows the editor space. **Pin to playback** keeps the strip by the clock when it fits. In Train and Recovery, tap the editor heading to fold or reopen the panel. In portrait, drag the handle up or down or use the expand button. Short landscape displays have a collapsible side panel.
- Use **More** for additional navigation, replay, looping and time jumps. On the shortest, narrowest landscape layouts it also holds playback speed. **Tools** opens the scientific editors. Reselect a folded tool to return to its section, draft and scroll position. Escape folds an expanded editor, then closes the folded panel on a second press. **Back to flight** leaves Train or Recovery.
- Choose an individual entry or candidate by UTC below the minute chart and select **Inspect**. Use **Chart readings** beside a scientific graph to read the values at the cursor. The table icon opens it on narrow screens.
- **Current view** keeps the capture time beside Refresh. Expand **Observation details** for more measurements. In Observation, check the camera direction, shower and selected object. In Flight, compare the selected body at the cursor with the visibility of the whole meteor. Train separates source light from received light and reports mean drift. Recovery describes the selected observer at the target star.
- **Chart readings** follows the cursor as you step. The focused slider gives the precise time, names, values and units without repeating the interpretation. In **Keyboard shortcuts**, turn off **Single-key shortcuts** for this session if they interfere with assistive software.
- During inspection, hiding controls keeps the current framing. Rotating the screen updates the visible area while preserving your camera direction and zoom. If a focused command moves into **More**, open **More** to resume at that command.
- For a larger interface, use the browser’s page zoom. On short screens, close the Sky or activity panel or the object card to reveal the direction and FOV controls. Use **Models** for the comparison table at any width.
- To read a plot without relying on color, match its line patterns with **Chart readings**. Diamonds on the All sky timeline mark simulated detections. With system colors active the plots follow your palette. The sky and material color samples retain their simulated colors.
- Pinch on the sky or Flight graph to adjust its zoom. Pinch elsewhere for page magnification. Ctrl or Command plus the mouse wheel is reserved for the browser. With single-key shortcuts enabled, use `+` or `-` on a focused Flight timeline to zoom the graph.

### Camera and playback

Choose **Camera** beside the zoom controls, **More → Camera** on a small screen, or the four-arrow button in the Radiant relationship view. Use the buttons to nudge the view or enter azimuth, altitude and field of view in degrees. Enter or leaving a field applies a valid value. Escape restores an unfinished edit first. Closing Camera resumes the previous playback state and speed. Turning releases Follow. Zooming preserves it. Camera edits leave the reference field and Recovery gaze unchanged.

On either observation timeline, Enter or Space inspects the tick closest to the displayed cursor. Local entries use atmospheric crossing times. All sky uses emission peaks and opens the chosen candidate at best contrast. For a specific meteor, choose its UTC from the list.

In Flight, choose **Zoom** beside the playback options or the magnifying glass beside **Chart readings** on small screens. The graph stays visible. Use **−** or **+** for repeated adjustments and **Full** to show the entire flight. **Done** or Escape keeps your range. The clock stays paused after an adjustment. Closing without changes restores playback.

| Action                        | Control                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Find a celestial object       | Press `N` on an astronomical observation. Use ↑ / ↓ to browse, Enter for details and Tab to reach the camera action.                                         |
| Identify a star or planet     | Tap a visible point. If a meteor overlaps, open **Sky → Stars & planets → Sky guides → Identify** first.                                                     |
| Frame the shower              | Turn on **Show shower guide** under **Sky → Stars & planets → Sky guides**. Select **Frame shower guide** to move the camera.                                |
| Turn or look up               | Drag with a mouse or finger, or use the arrow keys. Shift increases the keyboard step from 5° to 15°.                                                        |
| Change vertical field of view | Use the FOV slider, pinch, scroll or press `+` / `-`. The astronomical sky spans 2°–108°, the demo 30°–108° and inspection 1°–108°.                          |
| Study observer recovery       | Press `O` during a Thermal flight inspection. Use `B` to switch observer slots at the same UTC.                                                              |
| Inspect a persistent train    | Choose **Tools → Train** on a Thermal flight, or press `D` to open the train controls.                                                                       |
| Inspect appearance            | Press `A` during flight inspection. Use `B` to pause and switch between two shutter and optics settings.                                                     |
| Reset direction and zoom      | The crosshair or `R` restores the default framing. Custom skies reset to north at 24° altitude and 72° FOV. Time stays unchanged.                            |
| Play or pause                 | Click the center button or press Space.                                                                                                                      |
| Step backward or forward      | Press `J` / `L` for 10 s in observation. In Flight, Train and Recovery these keys use the step shown beside Play.                                            |
| Change playback rate          | Choose 0.25× to 10× in the demo, 0.01× to 3600× in the sky map, 0.01× to 1× during Flight, 1× to 120× in Train, or 0.01× to 120× in Recovery.                |
| Observation settings          | Choose **Custom observation** in Explore or press `M`. Enter a start date and time in UTC, latitude, east-positive longitude and WGS 84 elevation in meters. |
| Hide or restore controls      | Click the eye or press `H`. Tap the sky, press Escape or use Tab and activate **Show controls**.                                                             |
| Toggle fullscreen             | Click the corners icon or press `F` in a supporting browser.                                                                                                 |
| View shortcuts                | Click the question mark or press `?`. Escape closes help.                                                                                                    |

Press Tab to leave a field or menu before using sky shortcuts. In the Experiment editor and both seed fields, Enter or leaving the field applies a valid number. Invalid drafts show the range and last applied value. In Observation settings, Enter in a coordinate, elevation or seed field accepts the number without starting the observation. Escape reverts a pending field edit. An invalid field also offers **Restore value**.

### Watch the numerical sky

The following Chicago walkthroughs start from the opening Geminids observation. If you changed showers, first select **Geminids** in Observation settings.

Press **M**, choose **Use Chicago preset**, enable **Show Geminid flights** and pick **Thermal** under **Sky model**. Choose **Restart observation**. Open the activity panel beside playback or through **Sky → Meteors → Meteor activity** to switch models at the current UTC without changing your site, camera or seeded arrivals. The × closes this panel and cancels a pending search. The sky layers stay active. Use **V** to toggle flights and **G** to toggle entry markers.

- **Empirical** is the default calibrated light profile. **Classical** uses effective mass loss. **Thermal** calculates heating and evaporation with optional fragmentation. Both are experimental. Both calculate deceleration and luminosity.
- Watch at **1×** or slower for fully simulated numerical flights. Faster speeds navigate through time with the meteor layer suspended. Pause or slow down to calculate the sky there. Playback holds UTC when the required interval is unavailable.
- Select **All sky** and wait for the chosen model's report, then **Sighting**. With the default seed and Thermal, the first Chicago reference sighting opens at 08:01:27.715 UTC. Select **Emission peak** beside Thermal to jump to 08:01:27.711. The Sky label marks the model in use outside inspection.

See [numerical sky operation and performance](docs/numerical-sky.md), [trajectory discovery](docs/numerical-region.md), [motion storage](docs/numerical-motion.md) and [paired population comparisons](docs/population.md).

### Compare visibility before and after a fireball

1. Pause playback, press **M** and pick **Use Chicago preset** for December 14, 2026. Set **08:01:26 UTC**, enable Geminid flights, select **Thermal** and keep **3D reference** and **Breakup → Disabled**.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight → Illumination → Try 1 kg → Study recovery**. For the original small meteor, skip the 1 kg trial or press **O** directly during inspection.
3. At **+5s**, switch between **Observer A** (Adaptation) and **B** (Reference). In **Stars**, compare HIP 760 and HIP 104756. Choose **Look away** in **Gaze** to test a different fixed observer direction. Pan to inspect the sky without changing that gaze.

Press **O** to return to Flight and again to resume the same study, paused. Changing mass or breakup recalculates recovery at the same offset from flight end. **Reset study** starts over at the new peak. This selected-flight experiment uses adjustable sensitivity assumptions. It leaves all-sky reference sightings unchanged. See the [recovery guide](docs/recovery.md), [response model](docs/perception-model.md), [display](docs/perception-rendering.md) and [benchmark results](docs/perception-validation.md).

### Light the landscape

For a quick comparison, choose **Explore → Explore a fireball → Look away**. Press **B** or tap **Flash** to pause and switch between the lit landscape and the same exposure without the flash. Choose **Restore view** to face the meteor again. Both slots use the same 50 ms shutter. After independent edits, **Lighting** opens the full controls instead of switching unmatched settings.

To set up a manual trial, follow these steps.

1. Pause playback, press **M** and choose **Use Chicago preset**. Set **08:01:26 UTC** on December 14, 2026. Enable Geminid flights, select **Thermal**, and keep **3D reference** with **Breakup → Disabled**.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight → Illumination → Landscape → Try 1 kg**. The temporary trial pauses at peak with the landscape in view and the meteor behind the camera.
3. Compare **Sky only** with **Sky + landscape**. The two single-channel buttons isolate direct and scattered light on the terrain at the same UTC. Choose **Restore view** to return to your earlier camera.
4. Switch to **Surface**. Compare **Toward** with **Away** and select a reading to graph it. Change the material or tilt to study the local sample independently of the panorama.

Mountain Valley uses approximate orientation and material maps derived in the shader. Numerical readings refer to a separate matte surface at the observing site. See the [experiment guide](docs/landscape.md), [surface physics](docs/surface-physics.md), [panorama rendering](docs/landscape-rendering.md) and [validation](docs/surface-validation.md).

### Watch a fireball light up the sky

1. Pause, press **M** and choose **Use Chicago preset**. Set **08:01:26 UTC**, enable Geminid flights, choose **Thermal**, and leave **3D reference** and **Breakup → Disabled** in place.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight → Illumination**. Compare **Off** and **Physical** for the original entry.
3. Choose **Try 1 kg** for a temporary mass experiment. At peak, select **Look away → Pin probe**. Compare the opposite sky at the same UTC with illumination on and off. Use **Face meteor** to see the source while the graph continues measuring the pinned direction. **Inspect** boosts the displayed sky and any enabled terrain lighting.

During this study, only the selected Thermal event illuminates the sky. Landscape lighting is optional. Returning to Observation restores any combined lighting from applied meteors. Reference sighting statistics are unchanged. See the [guide](docs/illumination.md), [source and shutter](docs/illumination-source.md), [atmospheric model](docs/illumination-physics.md), [rendering](docs/illumination-rendering.md) and [validation](docs/illumination-validation.md).

### Follow a persistent train

1. Pause, press **M** and select **Use Chicago preset**. Set the start time to **08:01:26 UTC**. Enable Geminid flights and choose **Thermal → 3D reference → Continuous erosion**.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight → Tools → After flight → Simulate persistent train**. Train settings open from the wind icon.
3. Try **+2m → Fit → Enhanced**. Compare **Still**, **East** and **Shear** with **Path** on. Rewind to **End** and select **First 30 s** to see the transition from afterglow to delayed light.
4. Choose **Back to flight** to revisit the same entry or **Back to observation** to restore the observation. This experiment uses synthetic winds and relative light. It adds no automatic trains or sightings to the sky map.

See the [train guide](docs/trains.md), [physics](docs/train-physics.md), [rendering](docs/train-rendering.md) and [observational comparison](docs/train-validation.md).

### Separate motion blur from a fragment wake

1. Pause and press **M**. Choose **Use Chicago preset**, set the UTC start to **08:01:26**, enable flights and select **Thermal**. Keep **3D reference** and set **Breakup** to **Continuous erosion**.
2. Choose **Restart observation**, open the activity panel, then select **Local entries → Inspect flight**. Press **A** or choose the aperture icon for **Appearance**.
3. Choose **Clean preview**, **2°** and **16 ms**. These settings hide the guides, center the target and collect 16 ms of light. Select **Measure**. Press **B** to switch to the instantaneous view at the same UTC. Press it again to restore the 16 ms shutter.
4. In **Exposure**, try **Track motion**. The shutter keeps the leading body aligned while the slower grains retain their own positions. Try **1°** and **Loop**. Use **Back to observation** to restore the original observation.

**Refined** optics allocate 1% of head and short-wake light to broad glare. Persistent trains keep their 3.5% default. In **Appearance → Optics**, changing **Glare** adjusts both layers in the active comparison slot. The original point profile remains available as **Reference**. See the [appearance guide](docs/appearance.md), [exposure model](docs/exposure.md), [optical rendering](docs/appearance-rendering.md) and [validation scenes](docs/appearance-validation.md).

### Try differential ablation

1. Pause playback, press **M**, choose **Use Chicago preset**, set **Start time (UTC)** to **08:01:26** and enable **Show Geminid flights**. Choose **Thermal**, **3D reference** and leave breakup disabled.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight**. For a breakup comparison, choose **Experiment → Breakup → Try 8 fragments at +1.15 s → Inspect trial emission peak**.
3. Choose **Fraction remaining** in the flight graph. Press **E** and open **Composition**. Compare **Uniform** with **Na 4×** on the CI chondrite analogue. Watch the sodium curve fall earlier at the same UTC. Try **Loop flight** while editing the abundances or release preferences.
4. Open **Evolution**. Switch **Time to 50%** between **Vapor** and **Line light**. Click a metal to jump to its half time. In the timed split, select **Fragments × 8** and **Mass balance** to see how much sodium each piece inherited.

Browsing emission tabs leaves the graph and color source unchanged. Editing composition applies material color live to the selected Thermal flight. Choosing an elemental graph independently preserves the current color mode. The physical flight and sighting history stay unchanged. **Spectrum → Source → Spectral profile** restores the fixed-template comparison. See the [experiment guide](docs/composition.md), [elemental mass accounting](docs/composition-physics.md), [emission assumptions](docs/composition-light.md) and [validation](docs/composition-validation.md).

### Explore meteor color

1. Pause, press **M**, choose **Use Chicago preset** and set the UTC start to **08:01:26**. Enable **Show Geminid flights**, select **Thermal** and choose **Restart observation**.
2. In **Sky → Meteors**, **Classic** keeps the original warm wake. Choose **Spectral** to render the whole sky using the survey comparison. **Natural / Enhanced** controls display gain independently. Choose **Meteor activity** to open the minute timeline.
3. Choose **Local entries → Inspect flight → Emission** or press **E** during inspection. Try **Geminid SX336** and **Geminid SX337**. The swatches and the spectrum change at the same 1,480 W peak. Select **Na** to examine 589 nm. The chart also supports dragging, tapping and arrow keys.
4. Adjust the line ratios, change the assumed **Line share** and try **Fade with speed** during **Loop flight**. These edits enable Spectral for this entry only. Select **Classic** for a direct comparison, or **Reset** to discard emission edits and restore the sky setting. Use **Restore last experiment** to revisit the edited meteor after switching entries.

The model uses relative emission measurements. The 50% line share and optional speed dependence are hypotheses. See the [emission experiments](docs/emission.md), [color model](docs/emission-science.md), [rendering](docs/emission-rendering.md) and [validation results](docs/emission-validation.md).

### Break up one Geminid

1. Pause playback, press **M**, choose **Use Chicago preset**, set the UTC start to **08:01:26** and enable **Show Geminid flights**. Choose **Thermal**, **3D reference**, and leave **Breakup** disabled.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight**.
3. Choose **Experiment → Breakup → Try 8 fragments at +1.15 s → Inspect trial emission peak**. Enable **Compare** to see the 2,915 W experimental maximum alongside the 1,480 W intact maximum. Select a release in **History**, inspect a group or loop the trial.
4. For a population experiment, return to the observation and choose **Mixed structures** in the meteor activity panel. Other experimental modes apply one rule to every meteor. One incoming meteoroid still counts as a single event, including all its luminous descendants.

See the [fragmentation guide](docs/fragmentation.md), [physics and conservation](docs/fragmentation-physics.md), [trajectory and light sampling](docs/fragmentation-solutions.md), [observation model](docs/fragmentation-observer.md) and [measured comparison](docs/fragmentation-validation.md). All earlier examples assume **Breakup → Disabled**.

### Compare material profiles

**Material** appears after selecting Classical or Thermal. Leave **3D reference** selected to reproduce the original calculations. **Variable density** varies particle density around the same 2,000 kg/m³ mean. **Experimental mixture** assigns each entry to a porous, intermediate or compact family. The probabilities are illustrative. Neither profile has been fitted to the Geminid stream.

1. Pause, press **M**, choose **Use Chicago preset** and set the UTC start to **08:01:26**. Enable flights, select **Thermal** and **Experimental mixture**, then choose **Restart observation**.
2. Open the activity panel beside playback and choose **Local entries → Inspect flight**. With seed 837294, this opens the 110.734 mg compact particle at its 08:01:27.750 UTC peak.
3. Open **Experiment → Material**. Compare the marked density with the population mean. Expand **Physical and thermal properties** for the grain density, model assumptions and thermal constants.
4. Choose **Experiment with material**. Change the density or ablation heat. **Reset entire experiment** restores this particle’s assigned values. **Back to observation** restores the observation. Change **Material** in the meteor activity panel to compare the same entries without resetting the time or pointing.

See [material profiles](docs/materials.md), [paired sky studies](docs/material-study.md) and [calibration and coverage](docs/calibration.md). The app always uses material draw zero. The offline studies can repeat the same incoming shower with additional draws.

### Inspect a simulated Geminid

The remaining examples assume **3D reference** for numerical comparisons.

1. Pause, press **M**, choose **Use Chicago preset**, enable **Show Geminid flights** and select **Empirical**. Choose **Restart observation**. Open the activity panel beside playback.
2. Choose **All sky** and then **Sighting**. With the original seeds this opens a 110.73 mg Geminid at 08:01:27.462 UTC. Switching flight models in this workspace changes only the selected particle.
3. Enable **Compare** and click **Thermal** to compare at the same UTC, then its **Emission peak** button to jump 249 ms later. Switch the graph from emitted light to remaining mass, temperature or distance lag. Drag the graph to pause and scrub, use the wheel or pinch to zoom, and select **Full flight** to see all solutions together.
4. Choose **Experiment → Physical** to vary mass (0.01 mg to 1 kg), bulk density (100 to 8,000 kg/m³), air-relative speed at entry, heat of ablation or luminous efficiency. **Reset breakup** in the Breakup panel restores the original breakup rule while preserving those edits. **Reset entire experiment** restores this meteor’s original physical and visual settings, including both appearance slots, Train and Recovery. **Back to observation** restores the original observation. **Continue from here** leaves you paused at the inspected time and direction.
5. During ordinary observation, click a passing meteor or press **I** to inspect the last one sampled in your view. Press **I** again to return.

### Revisit an edited meteor

Choose **Restore last experiment** in **Sky → Meteors → Meteor activity** or **Experiment → Physical** in Flight. The flight reopens paused after recalculation. Check the shower and entry time beside the button. Each observation keeps one previous edited meteor in this tab. Reloading ends that session. If leaving another edited meteor would replace that record, a confirmation identifies both meteors. Restoring from another edited meteor swaps the records. With both layers off, check **Help → Current view** and re-enable flights under **Sky → Meteors** to reach the shower’s restoration control.

Restoration tries the latest valid settings once, including any pending or failed change. If that attempt fails, you can retry or go back to the last successful settings. Returning to the sky preserves the configured start even when a fading entry or a Recovery study took you to an earlier instant.

**Reset entire experiment** clears only the selected meteor’s work. A different saved meteor remains available. A new observation, returning to the demo or changing the simulation seed, minimum mass, sky model, material profile or sky breakup policy can clear saved work. You’ll be asked first if anything would be lost. **Reloading the page clears in-memory edits.** Named scenarios remain in **My scenarios**.

See the [inspection guide](docs/inspection.md), [trajectory sampling and performance](docs/solutions.md) and [selected-flight exposure](docs/observer-solutions.md). The timeline and expected counts use the active sky model, independent of inspector comparisons.

### Read the scientific measurements

- **Local entries** groups atmospheric crossings by the time they pass 120 km altitude within the local 150 km radius. **All sky** uses each flight’s emission peak to assign its minute. The two lists cover different regions and can place the same meteor in different minutes.
- **Watching best path** estimates detection if you watch the most detectable part of the path. **Reference field** uses a simulated observer looking in a fixed direction. Its probability goes with the simulated result. The camera controls your view. The simulation seed selects the meteors and the observer seed selects the detection draws.
- **Tools → Overview → Observation** shows both probabilities for the whole flight, even with a fragment selected. The compact readout pairs the reference field probability with its result. For example, choose **Explore → Inspect a Perseid**, jump to the Thermal emission peak and change **Observing conditions → Field azimuth** from south to north. The field chance falls from 100% to 1.81% and the result changes to Missed. Watching the best path still gives 100%.
- **Emission peak** jumps to maximum emitted optical power. **Received peak** finds maximum brightness reaching the site after distance and atmospheric loss. **Best contrast** considers the sky behind the meteor. Lower magnitude is brighter. On the Classical Perseid these instants are 08:18:22.357, 08:18:22.364 and 08:18:22.363 UTC respectively.
- **Compare** uses the selected measurement at the cursor. When graphing illumination, a surface or elements, the comparison cards show **Emitted power at cursor**. The sky continues to use its own model and settings. A private trial leaves the observation unchanged until you choose **Apply to sky**.
- **Train** charts relative light at the source. Data shows the portion received at your site. **Recovery** is an illustrative study with a separate fixed gaze for each simulated observer. Its hypothetical meteor comparison uses a fully adapted baseline, even when the selected observer begins with a sensitivity loss. Use **Help → Current view** for a snapshot of the applied settings.

### Compare the same meteor under different skies

These examples use the default Empirical sky model.

1. Pause, press **M**, choose **Use Chicago preset**, check **Show Geminid flights**, then select **Restart observation**. Open **Sky → Meteors → Meteor activity → All sky**. This tab includes flights from beyond the local 150 km entry sample.
2. Select **Brightest received**. In the first minute, a meteor reaches its brightest received light near **08:00:51.964 UTC** at an altitude of 15.6°. Its geometric magnitude is +1.00. With the default atmosphere, roughly 51% of the light reaches the observer, giving +1.73.
3. Open **Observing conditions** with the sliders button. Change **Environment** from Dark rural to Urban. The sky brightens and detection probability falls. The received magnitude stays the same. Now change **Clarity** to Hazy. The meteor dims to about +2.64. Use **Reset** to restore the original conditions. The simulation seed, flight and playhead are unchanged.
4. Choose **Back to observation** to restore the observation. The bar heights show detection probability if watching each meteor's part of the sky. **Expected detections** and **Simulated detections** apply to the indicated reference field only. Gold ticks mark sightings for one reproducible observer. **Sighting** jumps to the next such event, near 08:01:27 UTC with default settings. **Most detectable** selects the maximum probability in the current minute. The arrows and **Next candidate** step between possible detections. Each search checks the current minute and up to ten adjacent minutes. Pause or use 60× or slower for the live report.
5. To compare moonlight, set the date to **December 14, 2024** at 08:00 UTC. In **Sky → Atmosphere → Sky conditions**, select the altitude next to Moonlight to center the Moon. Toggle Moonlight to compare the same scene. The Sun has equivalent controls. Turning sunlight off forces night. Overrides stay active until reset during this session.

On phones, use the activity button beside playback to reach the timeline. Use the sliders button while inspecting a flight to adjust conditions. Both panels scroll. The default sky is hypothetical even when the site is a real city. Brightness and transparency are manually configurable and independent of geography. A manual stellar limit or a different observer seed changes the statistics only.

Read about [atmospheric optics](docs/optics.md), [reference observer calibration](docs/sightings.md) and [sky rendering](docs/sky-rendering.md). The model approximates daylight, haze and human perception. It has no weather feed, geographic light pollution map or dynamic eye adaptation.

### Watch and replay a local flight

1. Pause, press **M**, select **Use Chicago preset**, enable **Show Geminid flights**, then click **Restart observation**. Open the activity panel beside playback.
2. Select **Brightest geometric peak** to center the brightest modeled peak in the local minute. Toggle **Enhanced** with the sun button to apply or remove a 40× display boost. Physical measurements and detection stay unchanged. Clipping and percent of display white can change.
3. Click **Replay** or **Loop**. Toggle **Follow** to track the head, or drag the light curve to scrub from entry through the fading wake. Use the milestone buttons and the 1, 10 or 100 ms steps for fine timing.
4. **Tools → Overview → Entry details** shows the original particle. **Back to observation** restores the previous time, speed, view and settings. Toggle luminous flights with **V**, entry markers with **G** and projected flight paths with **T**.

The full sky uses [empirical](docs/flight-region.md) or [numerical](docs/numerical-region.md) trajectory bounds. The **Local entries** tab keeps the original 150 km sample. See [flight controls and rendering](docs/flight-rendering.md), [empirical calibration and validation](docs/flight-model.md) and the [8,870-star HYG subset](docs/catalog.md).

### Inspect a Geminid entry

1. Pause, press **M**, choose **Use Chicago preset**, turn off **Show Geminid flights**, enable **Show entry markers** and select **Restart observation**. Press **G** on the map to toggle this layer. The active guide uses the measured GMN radiant. The plain sky map retains its IMO calendar guide.
2. Open **Sky → Meteors → Meteor activity**. Teal rings mark the last 12 seconds of crossings at 120 km altitude. The one-minute timeline counts particles within a 150 km radius of the point above your site, including entries outside the camera. Taller ticks represent larger masses. The cursor marks the current instant.
3. Click a marker, a timeline tick or **Inspect entry**. Playback pauses and the camera centers on the event. The inspector shows its stable ID, millisecond UTC time, physical position, mass, speed, entry angle and radiant offset. Use its arrows to review neighboring entries or minutes. On phones, open the activity panel for details and close it to see the sky.
4. Change the minimum mass to filter the same population. Change the seed to generate another realization. Returning to seed 837294 and the 0.2 mg threshold restores the original sample. At 08:00 UTC on 14 December 2026 the Chicago example has 21 entries in the first minute. These are simulated physical arrivals. The number you would see also depends on observing conditions and perception.

See [simulation API and assumptions](docs/arrivals.md), [GMN flux data and attribution](docs/flux-source.md) and [direction and speed calibration](docs/kinematics.md).

### Try the Chicago sky map

1. Pause playback. Press `M`, select **Use Chicago preset**, turn off **Show Geminid flights**, keep **Show entry markers** off and click **Restart observation**. The example uses 14 December 2026 at 08:00 UTC, 41.8781° N, 87.6298° W and 180 m elevation.
2. With both Geminid layers off, the orange ring marks the mean Geminid radiant near azimuth 196.8° and altitude 80.7°. The approximate seasonal model uses the [IMO calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=20). Expand **Astronomical details** under **Sky → Observation** for the local apparent sidereal time, J2000 solar longitude, Sun altitude and distance along your viewing direction to the 120 km boundary.
3. Play at 600×. Watch the stars and radiant move while the ground stays fixed. Choose the radiant readout under **Sky → Meteors** to center it again, or rewind to revisit a previous direction. The time display uses UTC and stops rewinding at the chosen start.
4. Choose **Explore → Fictional demo** to try the original synthetic view. **Leave example** restores the sky. If you started directly with `?demo` and configured a sky, **Sky → Observation → Return to demo** restores that original demo session.

The map combines individual catalog stars with a [catalog-derived Galactic background](docs/milky-way.md) and an illustrative landscape. Try 13:15 UTC and face southeast for dawn. See [astronomical conventions and accuracy](docs/astronomy.md).

### Run the numerical entry models

Both numerical solvers accept the same seeded 120 km crossings as Sky Map. The [classical solver](docs/entry.md) calculates changing speed, mass, diameter and kinetic energy. The [3B thermal solver](docs/thermal.md) couples heating, radiation and evaporation to the motion and derives a light curve using [instrument-specific photometry](docs/photometry.md). Both work in Node and in dedicated browser workers for whole-sky observation and selected flights.

Run `npm run bench:entry` to compare the same 110.73 mg Chicago Geminid at three bulk densities. Add `-- --global` to check every simulated arrival in the first UTC second at two step sizes. These commands use the bundled [U.S. Standard Atmosphere](docs/atmosphere.md) and work offline after installation. The optional `python3 docs/reference-entry.py` independently reproduces the exponential-atmosphere test fixtures.

Run `npm run bench:thermal` to compare empirical and numerical light curves, check the heat budget and explore 21 mass and density combinations. Add `-- --global` for the longer convergence run. Use `python3 docs/reference-thermal.py` to reproduce independent [thermal checkpoints](docs/reference-thermal.md).

`npm run bench:observed` compares model predictions with [14 recorded Geminids](docs/observed-thermal.md). The default thermal case improves median peak timing and height over the classical reference, while the full light-curve magnitude error increases. The comparison includes a control with matched removal energy. These reference material settings are provisional.

### Try replaying a demo event behind you

1. Choose **Explore → Fictional demo**. Pause and rewind to `00:00:00`. Press `R` for the opening view facing north.
2. Advance ten seconds while paused. Turn to face south, at azimuth 180°. Twelve Shift + Right Arrow presses make a half turn.
3. Rewind ten seconds. A bright meteor appears above the trees, to the right of center on a landscape display. It was already in flight behind you at the opening instant.

## Visual design system

Carbon Neutral uses charcoal surfaces, off-white actions and compact controls in Observation. A contrasting fill indicates keyboard focus. Selection uses a distinct surface and a symbol such as a check or filled diamond, which remains visible when the same row has focus. Flight, Train and Recovery retain their [scientific workspace styling](docs/design-system.md). Large standalone readings use engineering units such as **11.44 MW**. Graphs, comparisons and editable fields keep their labeled units.

The [Milestone 4H.5 QA report](docs/qa-4h5.md) covers interruptions, experiment protection and cross-device testing. [5A](docs/landscapes.md) adds interchangeable landscapes. [5B](docs/panorama-production.md) covers display quality, setup previews and repeatable asset validation. [6A](docs/stellar-rendering.md) introduces catalog-only astronomical stars and the editable Geminids opening. [6B](docs/milky-way.md) adds the Milky Way from NASA SVS Deep Star Maps 2020 and a southern sky observation. [6C](docs/moon-and-atmosphere.md) adds the mapped Moon, five planets, twilight gradients and Moonlit Geminids. [6D](docs/sky-navigation.md) adds 88 constellation figures, local object lookup, reversible framing and a paused flight-to-radiant comparison.

## Visual direction and baselines

[7G.2](docs/landscape-art-direction.md) brings both approved paintings into the full-turn landscapes. For the matching valley view, use Chicago, December 14, 2026 at **12:54 UTC**, azimuth **120°**, elevation **14°** and field **72°**. For the prairie, use **08:03:48 UTC**, azimuth **180°**, elevation **8°** and the same field. The [desktop capture record](docs/visual-7g2.csv) includes the exact instants. See [panorama production](docs/panorama-production.md) for the generator and review commands.

Run `npm run study:grass` for the [7F comparison](docs/prairie-motion.md). Open the generated `index.html` and choose **Play both** to compare the still and moving grass at normal speed. Use **3× grass detail** on the daylight pair for a closer look.

Run `npm run study:visual -- --scenes V08,V15,V01,V06,V14` for the [7E lighting and contrast review](docs/environmental-contrast.md). Open the generated `index.html` and choose **Motion → Play both** for the same fireball facing toward and away. Use **Sample areas** on a still to locate the [measured brightness changes](docs/visual-7e.csv).

Run `npm run study:visual -- --scenes V13,V11,V12,V07` for the [7D landscape comparison](docs/panorama-production.md). Open `index.html` and choose **Pan → Play both** for the night and dawn turns. The [7D desktop measurements](docs/visual-7d.csv) use the new valley skyline.

Run `npm run study:visual -- --scenes V08,V09,V10,V15` for the [7C fireball, breakup and train study](docs/exceptional-meteors.md). Open the generated `index.html` to play Classic and Spectral side by side at matched power, compare fixed and tracked close-ups and watch 90 seconds of train drift in nine seconds.

The [7B.2 optics comparison](docs/meteor-glare.md) covers separate defaults for meteor heads and trains. The [7B.1 visibility check](docs/terrain-visibility.md) records how direct light is clipped against terrain. Compare the [3.5% control](docs/visual-7b1.csv) and [1% head measurements](docs/visual-7b2.csv) with the same terrain and camera. See the [rendering roadmap](docs/visual-roadmap.md) for the sequence of visual decisions.

The [7A.2 visual direction guide](docs/visual-direction.md) describes how an ordinary crossing, a near-radiant flash and a rare fireball should differ. Its [reference collection](docs/visual-references.md) pairs published observations with Emberwane’s fifteen scenes and identifies what the camera can and cannot establish.

Run `npm run baseline` to capture the 15 [Milestone 7A.1 reference scenes](docs/visual-baselines.md) in Playwright Chromium. The command builds a temporary local preview, records three real-time clips, saves 42 stills with 35 matching sky-only controls and measures playback separately. It prints the new directory under `visual-baselines/`. Each run keeps the earlier captures intact.

Use `npm run baseline -- --list` for scene IDs or `npm run baseline -- --scenes V02,V03,V05 --stills` for a focused meteor comparison. The [desktop measurements and image hashes](docs/visual-7a1.csv) are the initial reference. Large media files stay local.

Run `npm run study:visual` for the [controlled rendering experiments](docs/visual-experiments.md). Open `first-pass.html` in the printed output folder to watch unlabeled clips at normal speed, then `index.html` for paired frames, recordings and measurements. A quick stills-only comparison uses `npm run study:visual -- --stills --scenes V02,V04`. The experiments run in a temporary build and leave the app’s settings untouched.

## Shower architecture

**Milestone 8 is deferred after 8B.5.** The Geminids and Perseids are available. The [Milestone 8 roadmap](docs/milestone-8.md) records the remaining three presets and the proposed starting point when work resumes.

[Milestone 8A](docs/showers.md) makes meteor generation, flight discovery, inspection and sky navigation use the same versioned shower definition. The public catalog includes the Geminids and Perseids. The [integration fixture](e2e/fixtures/shower.html) exercises three synthetic populations and a version without Empirical support. Run `npm run test:e2e -- e2e/shower.spec.ts` to check both.

A new observation starts on a supported model. Unavailable models explain why they cannot be selected. A physical prediction applies only to its declared calibration. The demo remains independently accessible through **Explore → Fictional demo**.

[Milestone 8B.1](docs/perseids/README.md) establishes the offline Perseid activity and mass reference. Its four charts compare six seasons, the fitted activity, the independent 2025 return and the sensitivity to particle mass.

[Milestone 8B.2](docs/perseids/arrivals.md) combines that reference with [Perseid directions and speeds](docs/perseids/kinematics.md). Developers can query and replay individual 120 km atmospheric crossings with `createArrivals(seed, perseids)`.

[Milestone 8B.3](docs/perseids/flights.md) adds an internal Empirical Perseid flight model fitted to the 2022–2024 returns. The [independent 2025 comparison](docs/perseids/flight-validation.md) checks luminous heights, peak location and duration. That archived definition remains available for reproducible verification.

[Milestone 8B.4](docs/perseids/numerical-sky.md) adds experimental Classical and Thermal Perseid flights as calibration revision 2. The [solver verification](docs/perseids/numerics.md) checks numerical accuracy. The [material study](docs/perseids/materials.md) compares 2,804 particles at reference and lower densities. The 365 kg/m³ comparison stays in offline tooling.

[Milestone 8B.5](docs/perseids/observing.md) makes both showers available in Explore and Sky Map. The production bundle includes the runtime Perseid data and models. The raw observation archives, study reports and test fixtures stay outside it.

## Development checks

See [candidate verification](docs/gold/verification.md) for clean checkouts, requirements, failure interpretation and the local evidence layout. A release run builds one candidate from a committed revision and leaves the current development server and `dist/` alone.

| Command                      | Purpose                                                                                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:accessibility` | Build the root client, run [keyboard, touch, accessibility tree and reflow checks](docs/gold/accessibility.md) and scan production states with axe-core.                                                       |
| `npm run check:integration`  | Run the complete development browser suite on its own Vite server.                                                                                                                                             |
| `npm run check:science`      | Check offline calibration, the material study and both reference showers.                                                                                                                                      |
| `npm run check:assets`       | Verify the existing distribution, guides, shader probes, survey and panorama previews.                                                                                                                         |
| `npm run check:visual`       | Compare all desktop reference stills and sky controls with pre-Gold.                                                                                                                                           |
| `npm run check:production`   | Exercise public journeys and interrupted resources against an isolated copy of the current build.                                                                                                              |
| `npm run check:browsers`     | [Check the same packaged candidate](docs/gold/verification.md#cross-browser-preparation) on Playwright Chromium, Firefox and WebKit. Pass the release and Pages evidence directories.                          |
| `npm run check:replay`       | [Verify deterministic replay](docs/scenario-architecture.md#deterministic-replay-in-9a5) using Vitest and the local scenario fixture in Chromium, Firefox and WebKit.                                          |
| `npm run check:m9`           | [Qualify combined skies](docs/milestone-9.md#9i-integration-optimization-and-qualification) with three browser engines, sustained desktop auroras, off-camera flashes and preview resource checks.             |
| `npm run check:authored`     | [Qualify authored meteors](docs/authored-meteors.md#determinism-and-verification-in-9c6) with ten flight and eight lighting scenarios, replay in three engines, resource limits and a 9C.4 upgrade.            |
| `npm run check:storage`      | [Exercise scenario storage](docs/scenario-storage.md#verification) with all four workspace types, version 1 migration, competing tabs and interrupted transfers in Chromium, Firefox and WebKit.               |
| `npm run check:durability`   | Build and [verify private workspaces](docs/scenario-storage.md#workspace-durability-in-9b3f) across full Chromium restarts, including recovery, competing edits and library growth.                            |
| `npm run check:persistence`  | [Qualify the scenario library](docs/scenario-storage.md#persistence-qualification-in-9b6) across three engines, including storage, replay, file exchange, browser restarts, recovery and an upgrade from 9B.4. |
| `npm run check:transfer`     | Build and [test scenario downloads](docs/scenario-storage.md#verify-file-exchange) with private work present, then compare imports in fresh Chromium, Firefox and WebKit contexts.                             |
| `npm run check:performance`  | [Qualify desktop performance](docs/gold/verification.md#performance-qualification) using matching root, Pages and extended benchmark evidence.                                                                 |
| `npm run check:release`      | Verify a clean revision, including two-version recovery and performance evidence. Current builds require zero guide defects. Historical reports can still return exit 2 for reviewed blockers.                 |

The offline Perseid commands use Python 3.9+ and its standard library.

- `npm run bake:perseids` rebuilds the typed dataset, activity grid, calibration summary and figures from the six pinned source tables.
- `npm run check:perseids` verifies these files, rebuilds the flight calibration in memory from the annual summaries and runs offline scientific and replay tests. The [trajectory](docs/perseids/trajectories.md#reproduce) and [velocity](docs/perseids/kinematics.md#reproduce) checks can also reproduce the reports from a local August 2022 archive.
- To reproduce the [flight fit](docs/perseids/flights.md#reproduce) from raw data, run `python3 -B tools/perseids/flights.py --archive-dir /path/to/archives --verify` with the three training files. Run `npm run validate:perseids -- /path/to/archives` with the separate August 2025 file to verify the held-out comparison.
- `npm run bench` includes a 100-seed comparison of the Chicago Geminid and Perseid entry rates.
- `npm run bench:perseids:numerics` runs the full 3,240-integration convergence sweep, plus termination and cutoff checks.
- `npm run bench:perseids:materials -- --verify` recomputes the paired study, including the optical and material sensitivity cases, from compact local records.
- The [8B.4 benchmark commands](docs/perseids/numerical-sky.md#reproduce) use `--perseids` for the Perseid shower. The ordinary benchmark defaults remain the Geminids.

| Command                       | Purpose                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run check:stars`         | Sweep the stellar shaders across subpixel offsets and test color, attenuation, clipping and replay in Chromium.                                        |
| `npm run bench:performance`   | [Benchmark the app](docs/gold/performance.md). Use [loading](docs/gold/loading.md) or `-- --only=pacing` for [frame pacing](docs/gold/pacing.md).      |
| `npm run bench:stars`         | Measure catalog draws, diffuse cache refresh and playback performance against a local production preview.                                              |
| `npm run bench:perception`    | Compare fixed gaze, exposure histories, glare, stellar thresholds, recovery timing and replay.                                                         |
| `npm run bench:surfaces`      | Compare direct and diffuse surface illumination, reflectance, harmonic accuracy, ambient conditions, replay and CPU cost.                              |
| `npm run bench:illumination`  | Check illumination at peak, atmospheric integration, angular error, background contrast, replay and CPU cost.                                          |
| `npm run bench:trains`        | Check deposition, paired Geminid observations, wind, diffusion, replay, sampling error and performance.                                                |
| `npm run bench:appearance`    | Check exposure error, angular extent, normalized light, equivalent fragment groups, high magnification, pixel density, replay and CPU cost.            |
| `npm run bench:composition`   | Verify elemental mass conservation, release and emission timing, component inheritance, shutter replay and CPU cost over eight physical histories.     |
| `npm run bench:emission`      | Check spectral ratios, photometry, atmosphere, component exposure, exact replay and CPU timings for fixed Chicago flights.                             |
| `npm run bench:fragmentation` | Compare breakup times, bin and batch resolution, and light and position residuals for 14 video meteors. Add `-- --short` for the three featured cases. |
| `npm run bench:materials`     | Compare incoming particles and peak-window reports across the three profiles. Add `-- --seconds=60 --draws=2` for the first Chicago minute.            |
| `npm run bench:sensitivity`   | Vary density, shape, ablation energy, heating and light conversion on six development meteors.                                                         |
| `npm run bench:calibration`   | Evaluate the three frozen profiles against two observing nights, including missing samples and repeated material draws.                                |
| `npm run bench:runtime`       | Measure worker and playback trajectories, message overlap, verification time and reconstruction across repeated visits for both showers.               |
| `npm run bench:numerical-sky` | Measure cold numerical preparation, sequential playback, exposure, cache size, data volume and exact replay at three sites.                            |
| `npm run bench:population`    | Compare paired physical properties and reference observer statistics. Add `-- --survey --seconds=5 --seeds=2` for a short multi-site study.            |
| `npm run bench:flights`       | Benchmark Geminid and Perseid flight retrieval, exposure, cache reuse and seeking.                                                                     |
| `npm run bench:landscapes`    | Replay the same seeded hour with a level horizon and both landscapes. Compare visibility against dense time sampling.                                  |
| `npm run check:panoramas`     | Check the shipped images, wrap, opacity, mask alignment and budgets with Playwright Chromium.                                                          |
| `npm run bench:panoramas`     | Measure panorama loading, texture allocation and full-turn rendering. Add `-- <preview-url> --motion` for the paired grass timing check.               |
| `npm run bench:visibility`    | Compare 13 Geminid scenarios, four Perseid windows and three assumptions about faint Perseid flight geometry.                                          |
| `npm run bench:solutions`     | Benchmark preparing all three solutions, buffer sizes and trajectory queries for the original Chicago sample.                                          |
| `npm run bench:entry`         | Compare physical entry solutions and benchmark the classical RK4 solver.                                                                               |
| `npm run bench:thermal`       | Compare thermal entry, light curves, energy budgets, mass and density sensitivity.                                                                     |
| `npm run bench:observed`      | Compare brightness and motion with archived video Geminids using offline fixtures.                                                                     |
| `npm run bench`               | Benchmark recent, regional, global and aggregate arrival queries.                                                                                      |
| `npm run typecheck`           | Check the Vue templates, TypeScript, tests and configs.                                                                                                |
| `npm test`                    | Run Vitest in Node. Use `npm run test:watch` during development.                                                                                       |
| `npm run lint`                | Run Oxlint.                                                                                                                                            |
| `npm run format`              | Apply Prettier. Use `npm run format:check` to check without editing.                                                                                   |
| `npm run build`               | Type-check and generate the static site in `dist/`.                                                                                                    |
| `npm run preview`             | Serve the last production build locally.                                                                                                               |
| `npm run check`               | Run lint, formatting checks, unit tests, type checking and a production build.                                                                         |

For browser checks, install the matching Chromium headless shell once, then run Playwright.

```sh
npx playwright install chromium --only-shell
npm run test:e2e
```

Playwright starts Vite at `http://127.0.0.1:5173` or reuses the local app at that address. It checks Observation, Flight, Train and Recovery, including deterministic replay, touch and keyboard navigation, error recovery, chart descriptions, editor sizing and rotation. Pixel comparisons happen within one browser session. These tests do not measure GPU performance.

After `npm run build`, run `npx playwright test -c playwright.production.config.ts` for production startup and workspace failures. Run `node tools/bench-startup.mjs` to measure the three [Gold cold profiles](docs/gold/gold-a.md#a3-resource-loading-and-failure-recovery) against that build. Both commands start their own loopback previews.

## Hosted testing

Development and production builds default to `/`. To reproduce the GitHub Pages checks locally after installing dependencies and Chromium, run both commands in order.

```sh
VITE_BASE_PATH=/Emberwane/ npm run check
npm run check:pages
```

This checks a copy of `dist/` served only at `/Emberwane/`. Run `npm run build` again for the root build. Pushes to `main` run the tester checks. Updating the site requires a separate manual run on `main`. See [testing and publication](docs/gold/verification.md#github-pages-testing) for the workflow. The same guide checks apply to root and Pages builds. Gold D will decide the production host.

## Rights and credits

All rights reserved in the original Emberwane code, artwork and branding to the extent owned by its authors. Emberwane has no project-wide open-source license. Third-party materials retain their respective terms. See [third-party notices](THIRD_PARTY_NOTICES.md) and the [maintenance and audit instructions](INSTALL-LICENSING.md). Current builds link to the notices under **Help → How the model works → Credits and licenses**.

See the [architecture decisions](docs/architecture.md) and the [WebGPU evaluation](docs/webgpu.md).
