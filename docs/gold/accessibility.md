# Gold C.3.5 — Accessibility verification

[Gold C](gold-c.md#c3-accessibility) · [Progress](README.md) · [Candidate verification](verification.md)

Can someone observe a shower, inspect a meteor, change a physical property, understand the result and return to their sky without losing their place? Check the same tasks through different input and output methods. The review target is the applicable [WCAG 2.2 A and AA criteria](https://www.w3.org/TR/WCAG22/). [Automated tools have limits](https://www.w3.org/WAI/test-evaluate/tools/selecting/). Passing the browser checks alone cannot establish how a screen reader sounds or how a phone keyboard behaves.

## Repeat the automated checks

From a checkout prepared for [candidate verification](verification.md#prepare-a-run), run `npm run test:accessibility` without a Pages base override. It builds the root client, runs the focused development suite and scans the built client. The focused suite includes the earlier keyboard, visual contrast, magnification, chart and layout checks. For the complete production pass follow the build with `npm run check:production`. Only `npm run check:release` exercises both complete suites against one clean commit. A filtered rerun is diagnostic.

| Check                                                              | What it can detect                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Keyboard routes](../../e2e/keyboard-journeys.spec.ts)             | Tab order, intercepted controls and wrong return points with shortcuts disabled. These routes use browser keyboard input from the opening page without jumping to a target using a locator.                                                                                                          |
| [Touch recovery](../../e2e/touch-recovery.spec.ts)                 | A correction moving during a tap. Touch input scrolls the field out of view, checks the explanation and button against the simulated keyboard, then taps the measured point once.                                                                                                                    |
| [Browser accessibility tree](../../e2e/accessibility-tree.spec.ts) | Missing or obsolete controls, active observer, model and unit descriptions, unexpected live content during playback and loss of focus during restoration. Chromium can expose a raw numeric slider value through its debugging interface. Check authored time text separately. No speech was tested. |
| [Packaged application](../../e2e-production/accessibility.spec.ts) | Empty accessible names, duplicate IDs, broken control and description references after lazy loading, compact menus and keyboard recovery from a missing catalog.                                                                                                                                     |

### Scanner results

[The scanner](../../tools/release/accessibility.ts) injects the locally installed axe-core script from the test process after the page loads. The app has no dependency on it. Scan the whole document at each selected state with the WCAG 2.0, 2.1 and 2.2 A and AA tags. Check both the root client and the project path. The [Pages checks](../../e2e-pages/hosted.spec.ts) include the opening and Help. A missing scanner, empty result, rule exception or violation fails the run.

Axe may return an incomplete contrast decision where a label sits over the WebGL sky. For Flight peak buttons, the Recovery star label and the Train ruler only, the [contrast check](../../tools/release/contrast.ts) hides the glyphs, replaces the sky with white and samples the composited backing beneath each label. It compares that sample with the foreground at a minimum ratio of 4.5 to 1. An actual violation still fails. All other incomplete results require review and fail the check.

For evidence, inspect the **Accessibility** JSON attachments in the Playwright results under `production.json` or `pages.json` in the corresponding run directory. Each includes the state, scanner version, tags, passing rules, findings and any separately measured ratios. Review the exact page state before changing a rule or fixture. Do not suppress a rule to make the run pass.

## Device follow-up in C.4

Use the **root** candidate from a completed `npm run check:release` run. Match the commit and SHA-256 in its summary to the build being reviewed. Avoid testing a different build on the public site. From the repository root, substitute the run directory for `RUN`.

```sh
EMBER_DIST="release-evidence/RUN/artifact/dist" node tools/release/serve.ts
```

In Safari open `http://127.0.0.1:4193/`. Stop the server with Control+C when finished. This local server listens only on the Mac. For a physical phone, use a separately approved test build available on the device and record its identity. Leave the hosted deployment unchanged during local verification.

1. Record the device, OS, browser, input method, zoom and assistive settings. Start at normal zoom. Repeat essential paths with the browser’s own 200% zoom and the system’s increased contrast setting. Check that text grows and focused controls remain reachable. Changing the sky’s field of view does not enlarge the interface.
2. Try the keyboard alone. Enable full keyboard navigation in the test browser if needed. In Help → Keyboard shortcuts turn off Single-key shortcuts. Navigate with Tab and Shift+Tab, activate with Enter or Space, adjust sliders with arrows and close the current layer with Escape. Check both directions through a dialog and its return point. Restore the original settings after the review.
3. Repeat the correction tasks by touch alone with a real software keyboard in portrait and landscape. Keep the keyboard open while checking the explanation and remedy. Verify the first tap works without a hardware keyboard. Check rotation with an unfinished draft.
4. Repeat the [adaptive layout checks](gold-c.md#c43-adaptive-layouts-and-keyboard-accommodation) on a tablet with a docked keyboard and a constrained window. Edit Efficiency in Inspect a Geminid and a wind value in Train. Check the field, correction, playback, time and exit after the browser pans. Check that the original chart returns with the same cursor when the keyboard retracts. Record floating keyboard behavior separately if it does not change the visible viewport.
5. On a phone with a cutout, check both landscape orientations. Show and hide browser bars, open Chart readings, then fold and reopen the editor. Verify the Flight reference result, camera actions, model peaks and study launchers clear the cutout and home indicator. Record any control that cannot be tapped on the first attempt.

## Journeys and expected evidence

Start each row from a fresh page unless it names another starting point. Wait for the workspace to finish loading. Log any step that requires guessing a position or reading the screen.

| ID  | Action                                                                                                                                                                                                         | Expected result                                                                                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | Let the opening play. Open Help → Current view. Wait, then use Refresh. Close Help, open Camera and adjust FOV.                                                                                                | The original reading stays fixed until requested. Refresh acknowledges once. The running clock stays outside live announcements. Camera holds time and reports degrees. Closing it restores focus and playback intent.                                   |
| B   | Pause, open Observation settings, clear Latitude, attempt to apply, then choose Restore value. Close settings.                                                                                                 | Check the field name, degrees, permitted range, last value and correction. The draft survives leaving the field. The first invalid field regains focus on submission. Restoring the value returns focus there. Closing leaves the observation unchanged. |
| C   | Choose Explore → Inspect a Geminid. Read the model, Flight time and Chart readings. Move one focused step. Open Experiment, enter −1 for Mass, leave the field and restore the value.                          | At the Thermal peak verify 08:01:27.711 UTC and 1,480 watts. Distinguish an exact cursor value from a summary. Check for milligrams and a single error message. Restore returns to 110.7338 mg with the original meteor selected.                        |
| D   | Choose Explore → Inspect a Perseid. Jump to the Thermal emission peak. Set Field azimuth to its minimum in Observing conditions. Open Help → Current view.                                                     | Reference field chance is 1.81% with Missed. Watching the best path is 100%. The readings describe different viewing conditions.                                                                                                                         |
| E   | Choose Explore → Follow a persistent train. Inspect Chart readings. Switch the time window, step the cursor and return to Flight.                                                                              | Distinguish afterglow and persistent emission, source and received light, and time since flight end. Chart readings preserve the cursor. Choosing First 30 s at +60 s moves to flight end with a cue. A step exposes the new time.                       |
| F   | Choose Explore → Explore a fireball, then After flight → Study recovery. Choose Star margin and +5s. Read Current view for A, then B.                                                                          | A is below threshold at −0.052 mag. B is above at +0.064 mag. Check the selected slot and sign at the same instant. No obsolete observer result is announced as current.                                                                                 |
| G   | In Explore → Inspect a Geminid, change Mass to 316 mg in Experiment, wait for completion, choose Reset entire experiment and cancel. Leave the example. Hide the interface and use Tab to reach Show controls. | Check what would be lost before deciding. Cancel preserves work. The original sky is recoverable. Hidden controls stay out of navigation until restored.                                                                                                 |

On compact screens, use More for camera, help, jumps and navigation, and Tools for Flight editors. Check the folded and expanded states separately. For a short view, the timeline can scroll above playback. Verify no control behind an opaque editor receives focus. Check small adjacent buttons and timeline alternatives with a finger, including the named UTC picker.

## Decision record

VoiceOver was **skipped by decision for C.3.5**. No speech, rotor, screen reader or assistive gesture pass is claimed. The following device checks belong to C.4.

Use **Pass**, **Fail**, **Blocked** or **Pending** for each method and journey. An unavailable device or an unperformed check stays open. A pass requires an observed result on the identified build. Retest a corrected journey and its return path. Keep individual notes, recordings and device identifiers out of Git. Record only the environment, affected task, observation, impact, resolution and retest result needed for review.

| Method                       | Candidate and environment | Journeys | Result and next action               |
| ---------------------------- | ------------------------- | -------- | ------------------------------------ |
| Native zoom and contrast     | Pending                   | A–G      | Pending display review               |
| Phone with software keyboard | Pending                   | B, C, G  | Pending touch and orientation review |

Require a usable way through every essential task. A trap, lost edit, inaccessible correction or misleading scientific reading blocks sign-off. Record lesser issues and assign follow-up explicitly. Keep this review separate from product usability research and the deployment decision.
