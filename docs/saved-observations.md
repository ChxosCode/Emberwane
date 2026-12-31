# R3 · Saved observations

**[R3 complete](realignment-retrospective.md).** [R1](exploration-foundation.md) introduced travel and seasonal activity. [R2](natural-observation.md) added Guided observation and replay. R3 uses **N · Direct** for saving and browsing with **M photographic labels** on saved views. The [visitor guide](guides/observation.md#save-your-view-or-frame-a-meteor) gives the steps. Hosted testing and release qualification remain separate.

## Start at the present

The first astronomical frame uses the current device time, Open Sky, a north-facing camera and 1× playback. The last [confirmed place](../src/exploration/sitePreference.ts) supplies the coordinates, elevation, name and time zone. Missing, invalid or unavailable preferences fall back to Chicago. A location preview or temporary visit leaves the preference alone. Emberwane requests no device location. **Go to now** immediately plays at the present instant at the selected site at 1×.

Seasonal activity follows the date, including quiet periods. **Explore → Examples → Watch Geminids** retains the December 2026 Chicago crossing over Open Prairie. Guided visits and compatible saved observations retain their landscape, camera and event identities. Leaving a visit restores the parked observation.

## Save a view

While exploring [observing opportunities](guides/observation.md#explore-this-night), **Save observation** saves the visited sky separately. **Leave visit** still returns to the observation you left, even after several stops. The suggested views in Explore use representative imagery. A Library photo comes from the opening you actually saved. The guide’s visit history and browsing choices last only for the session.

**Save observation** captures the displayed instant, site, camera, zoom, conditions, landscape and playback settings. A new snapshot opens paused unless **Play on open** is enabled. During replay, **This moment** points to the observation left for replay. When a suitable recent or replayed crossing is available, **Frame meteor** [fits the path](../src/observer/savedOpening.ts) and starts three seconds before first light at 1×. Review the result before saving. Camera framing cannot remove terrain or clouds.

**Review update** compares the stored and proposed openings. **Update** explicitly replaces a named snapshot. **Save as new** makes an independent record. **Duplicate** copies the stored version. Rename and Delete act on the selected record, even when names match. Opening a saved observation honors its recorded time rule, including earlier fixed and relative openings. Compatible authored meteors remain identifiable and replayable. The dedicated opening editor, choreography timeline and meteor authoring tools stay in the development research view.

New astronomical observations include [lunar eclipses](lunar-eclipses.md). Earlier observations retain the moonlight they used when saved. **Duplicate → Use eclipse lighting** opts a copy into the new calculation. It uses the stored opening, leaves the original and its private checkpoint intact, and works independently of the atmosphere upgrade.

## Browse the Library

The Gallery shows a two-by-two grid of saved views. Choose a tile to preview its sky. With multiple observations, Previous and Next or the left and right arrows step through them manually. **Browse** reveals a horizontal photo strip. Returning to Library keeps the strip state for that visit. **Hide strip** collapses it. Exiting the Library ends the browsing session. Only **Open paused** or **Open & play** activates the selected observation. The action reflects the saved playback choice.

The [photo service](../src/observer/savedPhotos.ts) queues an [isolated rendering](../src/observer/renderSavedPhoto.ts) of each committed opening after save or update. For a deliberately framed meteor, the photo uses the peak while the stored opening stays three seconds before first light. A cached peak also allows a short crossing preview. Visible older records can generate a missing image on demand. A local ID and revision bind each 448 × 280 JPEG to its observation. Rename and unchanged duplicates can reuse the image. The browser cache holds up to 24 photos, with labels still available when graphics, readback or storage fails. These thumbnails omit interface controls and private work.

## Previous session

**Resume previous session** reopens a private position paused, independently of any named save. Deliberate camera, speed or time changes and applied edits can start a session. Startup, passive watching and pausing alone leave previous work intact. A temporary visit can be saved by name without replacing the personal session. A contextual replay can retain its cursor and return position within a session.

The [checkpoint coordinator](../src/observer/automaticCheckpoints.ts) coalesces writes. Storage is best effort. A pending change can be lost on exit. A competing tab, an unreadable record or unfinished private inputs can require explicit review. The [existing session store](../src/persistence/workspaceStore.ts) uses a separate `previous` key. The legacy `current` key and private studies associated with named observations remain available through **Earlier studies**. A resumed study keeps its instruments and protected storage. Deleting a named observation can also remove its associated earlier work after confirmation. The previous session stays separate.

## Share deliberately

Export uses the reviewed saved version. Check the public title, exact coordinates, meteor sources and placements, and any creative aurora anchor. A substitute observer location can change visibility while leaving earlier location clues in the file. Preview the proposed view before downloading. Personal sessions, photos, drafts and device preferences stay local. Import validates the [portable file](../src/scenarios/file.ts) before opening. Saving it creates a local copy. R3 retains the existing file and database versions.

## Local verification

Run `npm test`, `npm run lint`, `npm run format:check`, `npm run build` and then `npm run test:r3`. The last command covers the R1–R3 observation journeys, private storage cases and production smoke tests. The packaged gallery test saves four different visits, reloads the library, checks that the photos differ and changes previews across phone and desktop layouts. It uses its own browser profile.

The local review also exercised IndexedDB interruptions and conflicts, guide recovery and a build mounted at `/Emberwane/`. Browser checks included keyboard navigation, accessibility scans, phone dimensions and touch emulation. See the [testing site record](realignment-retrospective.md#testing-site-and-local-closeout) for hosted checks. Physical phones and native Safari remain open.
