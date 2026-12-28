# Carbon Neutral · Observation and navigation

The first Carbon implementation replaces observation controls on the Milestone 9 branch. The starting revision is `1c4bde2`. No preference, parallel interface, database change or renderer switch is needed.

[Carbon II.B](carbon-flight.md) continues the redesign in Flight. The boundaries and verification below describe the first observation milestone.

## Route inventory

| Task                      | Entry point                                                        | Continuity rule                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Observe                   | Playback, compass, field of view, Camera and Reset view            | Use the observer clock and camera. Reset changes framing alone. Keep numeric input, pause, speed, stepping, fullscreen and control recovery available. |
| Configure                 | The current observation, Sky and Observation settings              | A restart is explicit. Keep the applied sky unchanged when settings are dismissed.                                                                     |
| Discover                  | Sky → Highlights, Find, N or Explore                               | Sky and Find follow live time. Explore retains its temporary hold and the exact return to the parked observation.                                      |
| Work with the current sky | Sky → View all                                                     | Use the displayed clock. Selecting an entry changes details. Only explicit actions can seek or move the camera.                                        |
| Adjust                    | Aurora, sky conditions, landscape, sky guides and display          | Preserve the same editor and unfinished input across panel switches and phone rotation.                                                                |
| Examine meteors           | Activity, featured replay, Last meteor, local and all-sky searches | Keep stream findings distinct from authored entries. Cancel dismissed searches. Preserve the independent Flight, Train and Recovery workspaces.        |
| Save and share            | Save, Explore, Scenario and the library                            | Preserve protection, private recovery, file compatibility and explicit confirmation. Scenario owns opening previews.                                   |
| Get help                  | Help, shortcuts and Current view                                   | Keep direct keyboard access, accessible readings and touch equivalents.                                                                                |
| Recover                   | Loading, failure, retry and restore controls                       | Keep the current sky and edits during failed operations. Preserve fallback routes for the fictional demo.                                              |

## Design boundary

Carbon is scoped to observation surfaces and shared live controls. The specialist dialogs and scientific tools keep their existing behavior. The control palette uses charcoal, off-white and gray. Warning colors and scientific data retain their independent meanings. A filled symbol or moving switch marks selection. Keyboard focus changes the surface fill, with no edge decoration. A focused selection retains its symbol.

Use system sans serif for names and controls and monospace for precision and clock values. The base desktop row is 34 px, with 44 px touch targets. Panels and controls use 6 px and 3 px corner radii. Preserve forced colors, increased contrast, reduced motion and text enlargement.

## Live navigation

The header uses the current sky name for Observation settings. **Sky** opens Highlights. Its cards use small, illustrative crops from the Emberwane sky, with live names, counts and states from the observation. They do not preview the current camera. A single subject list keeps Observation, Meteors, Atmosphere and Stars & planets available as layers change.

**Find** and **N** open the same search as the field in Highlights. Catalog names, aliases and HIP numbers still use the existing celestial index. Other matches include current authored meteors, named controls and guided examples. For a full shower name, **Watch** offers a temporary visit and **Set up** opens the existing observation draft. Search by task, for example “change shower”, “brightness”, “seed” or “speed”. The top control for playback speed focuses the rate beside the clock. A named seed goes to the appropriate control or its inactive layer switch. No search activates a hidden layer. A meteor's ID selects it even if another meteor shares its name or time. A visit requires a separate action. **Back to results** restores the item, query and scroll position. **Return to previous view** restores camera framing independently. Choose **Sky → Meteors → Meteor activity** to search for generated sightings. The empty composition also offers an eligible inspection, a search or a clearly marked temporary example.

**View all** opens **In this sky**. The opening summary links to the existing Scenario preview. Until an opening exists, times are relative to the configured observation start. Editing a meteor's schedule still uses its own absolute UTC or relative start rule. The displayed observation clock, creator's opening and selected event have separate owners. The cursor reads the displayed time at 100 ms intervals only while its timeline is visible. During ordinary playback it can pass beyond the sequence without changing selection. Close entries share a marker that opens a list of distinct events.

On roomy screens the upper-left list stays beside its detail view. At smaller widths or heights the list and detail share the same space. In portrait, the sheet sits above playback. In short landscape it sits beside it. When a panned keyboard leaves less than 280 px for Find, the query and results temporarily take priority over playback controls. Focus can return to the selected row after editing. A duplicate becomes the new selection. Removing the selected event returns to the collection.

## Ownership and recovery

- [SkyPanel](../src/components/SkyPanel.vue) owns the local navigation history and the one live instance of each editor. It moves controls between the subject page and working sky. Folding or changing the viewport preserves invalid drafts. Replacing the observation clears navigation state.
- [CarbonComposition](../src/components/carbon/CarbonComposition.vue) uses authored event IDs, [time offsets and marker groups](../src/components/carbon/compositionTrack.ts). [Meteor actions](../src/observer/meteorActions.ts) return from dedicated dialogs directly to the current item. Watch and Inspect continue through the existing observer.
- [SkyFinder](../src/components/SkyFinder.vue) joins the [control and example index](../src/components/carbon/skySearch.ts) with celestial results only during search. Aurora and Scenario load on demand. No new dependency, worker or saved field is required.
- [Carbon styles](../src/styles/carbon.css) stay within observation and its More dialog. The dedicated scientific workspaces retain their existing presentation. The guided example indicator and Leave example remain visible on desktop. Sharing is available for saved skies and uses the saved version.
- The [composition journeys](../e2e/carbon-composition.spec.ts) and [Find journeys](../e2e/carbon-find.spec.ts) exercise live and paused browsing, explicit actions, rotation, input recovery, keyboard focus, accessible names and example return. Keep the existing release checks for the underlying sky.

## Local verification

**December 22, 2026.** The application files were unchanged across the final checks. The last changes scoped the release tests to their intended dialog or control, checked assets and waited for the requested private study position before reloading. No thresholds or renderer references changed.

Compared with the approved Neutral study at 1440 × 900, 390 × 844 and 844 × 390. The short landscape view keeps the meteor, values and adjacent actions visible. The activity shortcut and numeric field of view controls remain available. Guided visits identify the example, the toolbar offers sharing when a saved sky exists, and the real Winter’s Last Light reports Through the veil as a relocated 15 g addition. The approved opening summary takes precedence over the earlier thumbnail. In the 956 × 688 capture the three full names and all 13 px timestamps fit.

At +12.240 s, Through the veil remained selected while Last light entered at +17.800 s. Playback reached +22.240 s, past the timeline, without changing the selection. Rewinding returned to +12.240 s. The paused check held the same time. The suite also covers selecting from the list and timeline, editing, duplicating and removing. A separate test opens Aurora through Find, preserves an invalid seed through folding and rotation, then restores the focused search result and last applied seed.

The redesign started at `1c4bde2`. The application and visitor guides are in `a518aed`. Changes through `1436b93` finish the route notes and verification code. The root build matched SHA-256 `b58837552b86ad81898b0f506d92ce890cdff7aaca37901c78624caba59a58da` throughout the packaged checks. The release inventory verifies the two original Highlights images against the exact source bytes. Carbon uses meteor descriptions during observation, so earlier upgrade builds alone require a separate meteor summary chunk. Neither the renderer nor the scenario formats changed.

| Check                                                                | Result                                                                                                                                         | Local evidence under `release-evidence/`                       |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `npm run check`                                                      | 1,757 tests across 242 files, lint, formatting, type checking, notices and root build                                                          | `carbon-1436b93/root-final.log`                                |
| `npm run check:integration`                                          | 555 browser tests across 105 files, zero retries and zero resize errors                                                                        | `2026-12-22T07-14-52.696Z-integration-f8504d13/summary.md`     |
| `npm run test:accessibility`                                         | 48 development and seven production journeys                                                                                                   | `carbon-1436b93/access.log`                                    |
| `npm run check:production`                                           | 55 journeys, 65 reviewed files, four standalone downloads                                                                                      | `2026-12-22T07-06-57.278Z-production-bf0a8733/summary.md`      |
| `npm run check:visual`                                               | 42 stills and 35 control images matched without changing the references                                                                        | `2026-12-22T06-59-18.198Z-visual-5b1ab912/summary.md`          |
| `npm run check:replay`                                               | Six cross-engine comparisons with identical entries and scientific readings                                                                    | `2026-12-22T07-10-09.993Z-replay-85388736/summary.md`          |
| `npm run check:authored`                                             | 18 references, six environmental and 16 visual replays, eight engine comparisons and three packaged journeys                                   | `2026-12-22T07-38-07.289Z-authored-c59f4637/summary.md`        |
| `npm run check:persistence`                                          | 14 exports and 40 matching imports, 26 Chromium restarts and 11 more process restarts, 33 rejected inputs and a 9B.4 upgrade                   | `2026-12-22T08-14-06.627Z-persistence-a1857331/summary.md`     |
| `npm run check:m9`                                                   | Matched detection and lighting across three engines. Passed 20 round trips, 20 twin replays, 15 minutes of observation and two settled minutes | `2026-12-22T07-47-18.742Z-m9-ba27d79c/m9.md`                   |
| `npm run bench:performance -- --only=loading`                        | All 24 startup samples, 12 inspection openings and late-survey recovery                                                                        | `2026-12-22T08-08-58.958Z-performance-af7932df/performance.md` |
| `npm run bench:performance -- --only=sky`                            | Six openings, camera, guides, Moon, lifecycle and 119 GPU queries                                                                              | `2026-12-22T08-11-00.461Z-performance-f444db10/performance.md` |
| `npm run bench:performance -- --only=workspaces`                     | Three landscape and scientific round trips                                                                                                     | `2026-12-22T08-12-53.296Z-performance-300b8332/performance.md` |
| `VITE_BASE_PATH=/Emberwane/ npm run check` and `npm run check:pages` | 1,757 tests and four mounted browser checks. Restored the root build afterward                                                                 | `2026-12-22T08-13-45.281Z-pages-619e46eb/summary.md`           |

### Performance and limits

Against the [9I baseline](scenario-qualification.md), the nine HTML-linked JS and CSS files grew from 540,936 to 561,211 bytes when compressed individually with gzip. Vite warns about the 520.14 kB minified entry script. The 4 Mbps High cold median increased from 4,835 to 4,874 ms. The slowest sample used 4,877 ms of the 5,000 ms budget, leaving 123 ms. Preserve this margin when changing startup code.

Both sustained aurora runs averaged 60 submissions/s. The p95 frame interval moved from 18.2 to 19.5 ms for northern curtains and from 18.7 to 19.6 ms for the creative storm. Neither run had gaps over 33.3 ms. The 32-fireball stress case reached 41.09/s, then recovered to 60.15/s. The three landscape and study cycles recorded no long tasks. Median Flight, Train and Recovery openings took 812, 66 and 341 ms respectively.

These are local desktop engine and emulated viewport results. The [retrospective](milestone-9-retrospective.md) places this assessment alongside later evidence. Physical device checks, the newcomer study, Gold D and publishing remain separate. The measurement runs cover this change and do not constitute full release qualification.
