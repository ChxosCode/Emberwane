# Emberwane visual design system

Keep the center of the sky clear. Observation uses translucent controls around the edges. Flight, Train and Recovery use dark surfaces behind measurements, charts and forms so a bright fireball or daylight sky can pass behind them. Keep the simulator canvas free of logos and product titles.

## Choosing a style

[The global stylesheet](../src/style.css) imports [tokens](../src/styles/tokens.css), [shared controls](../src/styles/controls.css) and the [Train and Recovery layout](../src/styles/study.css) once. Apply shared classes directly to native elements. Put placement, gesture regions and instrument-specific layout in the component’s scoped styles.

| Role                             | Tokens                        | Desktop | Compact |
| -------------------------------- | ----------------------------- | ------- | ------- |
| Primary measurement              | `--size-value`                | 26 px   | 22 px   |
| Panel heading                    | `--size-title`                | 18 px   | 16 px   |
| Section heading                  | `--size-section`              | 15 px   | 14 px   |
| Body and controls                | `--size-body`                 | 14 px   | 13 px   |
| Supporting text                  | `--size-note`                 | 13 px   | 12 px   |
| Graph ticks and dense exceptions | `--size-axis`, `--size-dense` | 12 px   | 11 px   |
| Panel padding                    | `--panel-pad`                 | 16 px   | 12 px   |
| Standard control height          | `--control-height`            | 36 px   | 34 px   |

On Carbon surfaces, use the system sans serif and monospace roles from [Carbon](../src/styles/carbon.css). The shared fallback tokens below describe the underlying controls outside Carbon. Choose gaps from `--space-1` through `--space-6` and `--space-8`, in multiples of 4 px. Control, panel and dialog radii are 8, 16 and 20 px respectively. A shared shadow and border define the panel edge.

| Purpose                                 | Color roles                                                    |
| --------------------------------------- | -------------------------------------------------------------- |
| Background and surfaces                 | `--background` #030612, `--panel` #101521, `--control` #1C2331 |
| Reading hierarchy                       | `--text` #F9F9FB, `--secondary` #C0CADB, `--muted` #AEB9CF     |
| Primary action and scientific selection | `--action` #FFA349, `--mint` #89EBDC                           |
| Keyboard focus and validation           | `--focus-cue` in the control’s text color, `--error` #FFB496   |

Keep the [model](../src/observer/plot.ts) and [element](../src/observer/elementPlot.ts) palettes, line patterns and spectrum swatches tied to their scientific meaning. Changing the interface accent should leave their interpretation intact.

## Building a panel

Use [PanelClose](../src/components/PanelClose.vue) for dismiss and collapse actions. Supply a specific accessible label and keep the action and focus restoration in the parent. The native button never submits the surrounding form.

| Class                                 | Use                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `.ui-controls`                        | Give a group of native buttons and selects the common control treatment. Use `.ui-button` for an isolated button.                      |
| `.ui-panel`, `.ui-drawer`, `.ui-deck` | Apply a readable panel surface, add entrance motion to an opening drawer, or style the timeline area.                                  |
| `.ui-heading`, `.ui-icon`             | Pair a panel heading with a square button. Supply an accessible name for every icon-only action.                                       |
| `.ui-primary`, `.ui-danger`           | Identify a primary action or an operation that discards work. Name the scope of a reset in its label.                                  |
| `.ui-segments`                        | Place related buttons in a labeled group. Bind `aria-pressed` to selection so the fill, border and text weight reflect the same state. |
| `.ui-field`, `.ui-focus`              | Style a field or show focus on the visible wrapper around a transparent native select or graph slider.                                 |
| `.ui-readings`, `.ui-number`          | Use a definition list with right-aligned values, or apply tabular digits to an individual reading.                                     |

Reuse [ValidatedNumber](../src/components/ValidatedNumber.vue) when an editable number needs draft validation. Keep field values numeric, with an associated label, units and inline error. Preserve native select and range keyboard operation. [Panel focus](../src/observer/usePanelFocus.ts) moves into an opened drawer and returns to the launcher. Mark covered controls `inert` while keeping visible controls operable.

Use the shared field border and the 3 px leading mark for active choices. The layer switches use thumb position. A 2 px keyboard underline can appear alongside the selection. Keep both visible as focus moves between options. Leave panels and the sky free of focus outlines. Keep system indicators in forced-color mode. Press feedback lasts 80 ms, hover and selection 140 ms, drawer entry 180 ms and dialog entry 200 ms. The side editor enters 4 px from the left and other drawers enter 4 px from below. Dismiss immediately and restore focus without waiting for an exit effect. Keep hover, pressed and selection feedback separate from the exact slider, cursor and scientific values.

The [camera controller](../src/observer/cameraMotion.ts) uses 240 ms for entering Flight from playback and 300–700 ms for a celestial turn, depending on angular separation. Manual gestures and exact replay framing apply immediately. A new celestial destination takes over from the displayed direction and retains the last settled view for Back. Finish pending travel when reduced motion turns on, before parking a view or when the page is suspended.

The [sky and Flight chart](../src/observer/pointerGesture.ts) measure travel from the first contact. Movement under 4 CSS px is a tap. Once a pinch starts, wait for every finger to lift. On [drawer handles](../src/observer/useGrip.ts) a short drag between tap and snap distances changes nothing. Show a directional cue when a 24 px drag on the dominant axis can change the size. Commit once on release. Cancel on capture loss, focus loss or rotation. A second finger cancels a grip drag.

## Contrast and magnification

Use a solid or dark translucent backing for text over the moving sky. Check the composite against white as well as the actual scene. For small text aim for at least [4.5 to 1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Test meaningful outlines, plotted marks and slider tracks at [3 to 1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) against the adjacent background. Decorative dividers have a separate, quieter role.

- For increased contrast, use an opaque backing and stronger text and borders within the night palette. Let forced colors map text and controls to the system palette. Use system colors explicitly for [chart marks](../src/styles/charts.css) and custom thumbs that would otherwise disappear. Keep exact color samples separate from their labels. Show line patterns in the plot and its key, preserve UTC, and give the selected point a visible edge.
- Test desktop reflow at 640 × 400 and [320 CSS pixels wide](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html). Exercise browser magnification separately from camera zoom and timeline scale. Repeat with the [text spacing overrides](../e2e/textSpacing.ts), including both sides of the 760 px width and 600 px height thresholds.
- A short map panel can borrow the camera row until it closes. Keep the playback row available. Let the narrowest settings form scroll to its preview and action. After a resize, check the top and bottom of the focused control against sticky content.

## Formatting measurements

Pass raw values to [measurements.ts](../src/observer/measurements.ts) only at the display boundary. The module caches English number formatters. Keep numerical inputs, solver values, saved settings, graph geometry and UTC calculations in their original units and precision.

| Context                     | Convention                                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Independent reading         | `standalone(value, unit, precision?)` keeps ordinary values such as 1,480 W. Pass decimal places or a significant digit count for unscaled values. At an absolute value of 100,000 in a supported unit, it scales in powers of 1,000 using four significant digits. A trial can read 1 kg and 11.44 MW. |
| Comparison or labeled graph | Keep the same unit for every series and cursor reading. `formatMetric` defaults to comparison mode. The same fireball can read 1.144e7 W beside other models in watts.                                                                                                                                  |
| Precision                   | Use `decimal` for decimal places and `significant` for significant digits. A tiny nonzero residual must remain distinguishable from zero.                                                                                                                                                               |
| Magnitude and time          | Preserve signs such as −9.48 mag and +0.064 mag. Keep millisecond resolution for flight UTC and elapsed time.                                                                                                                                                                                           |
| Missing data                | Use an em dash for an absent reading. Preserve the more specific **No light**, **Obscured** and **Unavailable** states when the model supplies them.                                                                                                                                                    |

## Observation and scenario dialogs

[Carbon II.D](carbon-dialogs.md) uses the shared [workspace shell](../src/components/CarbonWorkspace.vue) and [workspace rules](../src/styles/workspaces.css). Use the same destination order in the desktop rail, portrait row and short landscape rail. Folding preserves the editor. Keep the time scale anchored to entry UTC when the user attaches the strip or scrolls its thumbnails. Leave the live frame available beneath the transparent native dialog. A nested confirmation owns its own focus and cancellation.

## Checking compact layouts

Compact navigation and editor controls apply at widths up to 760 px or heights up to 600 px. In landscape at 560 px wide and above, use the left rail. Otherwise the compact editor opens as a bottom sheet, with collapsed, intermediate and expanded sizes. Keep the playback row outside the scrolling editor. The collapsed and close actions are distinct. Reserve the header and transport safe areas on short screens.

Use the shared [grip behavior](../src/observer/useGrip.ts) and [adaptive styles](../src/styles/editors.css). The [study flyout](../src/components/StudyFlyout.vue) and Flight both keep the [configurable summary](../src/components/ScientificSummary.vue) available when folded. See [Summary First](carbon-studies.md). Target 44 px for main touch controls. Keep dense targets at least 24 px, using the whole label where applicable. Provide a named list or picker for closely spaced chart marks. Pair line colors with patterns and names. Keep readouts out of live regions during playback.

Let CSS give the Flight timeline its intrinsic height and the editor the remaining space. The timeline and drawer are both observed. Feeding the measured timeline height back into the drawer can cause another resize during the same delivery. Keep the model controls scrollable above calculation feedback. Preserve a single live announcement as the editor folds or closes.

During inspection, keep the hidden interface measurable and inert. Recalculate the preview from the current viewport even when the controls are hidden. A size change must preserve manual aiming, FOV and tracking. Check both directions across a threshold with the affected command focused, including its return from More. Use the [camera and workspace checks](gold/gold-c.md#c42-camera-and-workspace-continuity) when changing editor geometry.

Use one measured preview for the camera and overlays. Check framing, cursor alignment, scrubbing and hit targets after resizing or opening a drawer. Verify that a partially edited number survives rotation and folding without starting a calculation. Check the pinned actions, validation hints and focused controls with the software keyboard open.

Use the [visible viewport](../src/observer/keyboardViewport.ts) for editors and dialogs. The keyboard can pan a tablet until the bottom inset reaches zero. Keep the canvas fixed, measure both edges and take the larger of each keyboard and device inset. Do not resize the workspace for pinch zoom. With a numeric field focused, retain time and playback while making space for the draft and correction. When the row is taller than the available area, prioritize the input and check that a swipe exposes the remedy. See [adaptive layouts](gold/gold-c.md#c43-adaptive-layouts-and-keyboard-accommodation).

The [Flight readout](../src/observer/useFlightReadout.ts) can use a horizontal strip below the track in portrait. Check both projected endpoints, the peak label, the actual text width and the camera row. Keep at least 8 px of vertical clearance. Use the side arrangement for clipped trajectories or crowded states. The overlay must never resize the camera preview. On short landscape screens, allow just the signed received magnitude above the whole-flight reference result when both fit.

Compact Experiment editors distinguish the marker's peak from the cursor time. Keep an invalid number, its permitted range, the applied value and **Restore value** between the sticky edges. If the keyboard leaves too little room, let the status scroll and prioritize the focused control.

In wide, short Observation settings, place shower shortcuts beside the five time and location fields. Keep a single scrolling form with the preview pinned. Keep Train model information in the study header. Keep the Recovery observer switch beside the target status in the summary. Keep independent actions outside the drag handle and retain their focus on resize.

At 1280 × 720 the two map panels share the edges with the bearing and zoom controls. Use the shorter 34 px field height and 13 px labels in these panels. Keep **Inspect flight** fully visible with the default Thermal settings. Check that an entry marker just above the Geminids heading still receives clicks. On narrow screens the drawers have an opaque backing to keep covered controls from showing through.

The [design system checks](../e2e/design-system.spec.ts) exercise keyboard focus on transparent selects, draft errors, reduced motion and the space available for transport controls at 15 viewport sizes. The [observer checks](../e2e/observer.spec.ts) cover entry marker selection, the original observing position and deterministic replay.

Run `npm run check` and `npm run test:e2e`. Inspect 320 × 568, 390 × 844, 430 × 932, 568 × 320, 844 × 390, 768 × 1024, 1024 × 768, 1280 × 720, 1280 × 800 and 1440 × 900 layouts, including widths just above and below each panel boundary. Test 200% page magnification, keyboard focus, invalid inputs, long values, daylight, a dark sky and the [1 kg fireball](illumination.md). Keep [formatting tests](../src/observer/measurements.test.ts) and [interaction checks](../e2e/interaction.spec.ts) aligned with the visible result.

## Shared Carbon utilities

[Carbon II.E](carbon-utilities.md) uses the same neutral fill, type scale and compact control sizing as the other Carbon workspaces. Keep the active destination identifiable by its marker even under keyboard focus. A focus fill must preserve the foreground contrast of labels, icons and values. Keep forced-color and reduced-motion behavior.

Use the [shelf](../src/components/UtilityShelf.vue) for Camera, Help and More. Use [Current view](../src/components/CurrentView.vue) for an independent capture. Keep the live playback status separate from the stored timestamp and values. A tool switch can release the camera hold without replacing the captured data. Use a bottom row of controls in portrait, a side rail in landscape and one visible reading on compact screens.

Put feedback near the control that remains visible. Field corrections remain local. Event selection feedback belongs to the Linked Strip even when the editor folds. Use [study feedback](../src/components/StudyFeedback.vue) inside the active scientific flyout. The [sky feedback styles](../src/styles/feedback.css) reserve space for global interruptions and their recovery actions. Keep the least destructive action focused when a confirmation opens.
