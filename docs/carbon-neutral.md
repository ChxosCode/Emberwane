# Carbon Neutral · Observation and navigation

The first Carbon implementation replaces observation controls on the Milestone 9 branch. The starting revision is `1c4bde2`. No preference, parallel interface, database change or renderer switch is needed.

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

**Find** and **N** open the same search as the field in Highlights. Catalog names, aliases and HIP numbers still use the existing celestial index. Other matches include current authored meteors, named controls and guided examples. A meteor's ID selects it even if another meteor shares its name or time. A visit requires a separate action. **Back to results** restores the item, query and scroll position. **Back to view** restores camera framing independently. Use **Activity** beside playback to search for generated sightings.

**View all** opens **In this sky**. The opening summary links to the existing Scenario preview. Until an opening exists, times are relative to the configured observation start. Editing a meteor's schedule still uses its own absolute UTC or relative start rule. The displayed observation clock, creator's opening and selected event have separate owners. The cursor reads the displayed time at 100 ms intervals only while its timeline is visible. During ordinary playback it can pass beyond the sequence without changing selection. Close entries share a marker that opens a list of distinct events.

On roomy screens the upper-left list stays beside its detail view. At smaller widths or heights the list and detail share the same space. In portrait, the sheet sits above playback. In short landscape it sits beside it. When a panned keyboard leaves less than 280 px for Find, the query and results temporarily take priority over playback controls. Focus can return to the selected row after editing. A duplicate becomes the new selection. Removing the selected event returns to the collection.

## Ownership and recovery

- [SkyPanel](../src/components/SkyPanel.vue) owns the local navigation history and the one live instance of each editor. It moves controls between the subject page and working sky. Folding or changing the viewport preserves invalid drafts. Replacing the observation clears navigation state.
- [CarbonComposition](../src/components/carbon/CarbonComposition.vue) uses authored event IDs, [time offsets and marker groups](../src/components/carbon/compositionTrack.ts). [Meteor actions](../src/observer/meteorActions.ts) return from dedicated dialogs directly to the current item. Watch and Inspect continue through the existing observer.
- [SkyFinder](../src/components/SkyFinder.vue) joins the [control and example index](../src/components/carbon/skySearch.ts) with celestial results only during search. Aurora and Scenario load on demand. No new dependency, worker or saved field is required.
- [Carbon styles](../src/styles/carbon.css) stay within observation and its More dialog. The dedicated scientific workspaces retain their existing presentation. The guided example indicator and Leave example remain visible on desktop. Sharing is available for saved skies and uses the saved version.
- The [composition journeys](../e2e/carbon-composition.spec.ts) and [Find journeys](../e2e/carbon-find.spec.ts) exercise live and paused browsing, explicit actions, rotation, input recovery, keyboard focus, accessible names and example return. Keep the existing release checks for the underlying sky.
