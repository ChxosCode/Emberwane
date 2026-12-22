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
