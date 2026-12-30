# R1 · Exploration foundation

**Implemented locally on `codex/exploration-realignment`.** This is the first delivery of the [approved product realignment](product-realignment.md). See [Move through time and change location](guides/observation.md#move-through-time-and-change-location) for controls. The site and release branches are unchanged.

## Opening and navigation

R1 originally opened on the Chicago Geminid on December 14, 2026 at 08:01:20 UTC. [R3](saved-observations.md) starts instead at the current instant at the last confirmed site or Chicago. **Explore → Watch Geminids** retains the curated crossing and its 1× playback. Open Sky supplies a clear astronomical horizon and a dark lower field. The Open Sky default needs no panorama or terrain mask. Named landscapes still use their own masks and textures. The original guided visits retain their chosen scenery.

The Carbon Essentials rail prioritizes Sky, Explore and Find. More exposes Library and Settings. The site and local clock open dedicated editors. The compass, lens and transport remain independent of the rail. A live cloud or aurora adjustment can fold down. Automatic hiding is a per-device preference and starts off. Notifications group confirmations and unresolved issues during this session. Inline field problems, protection dialogs and blocking errors retain their own recovery paths.

## What changes when traveling

- **Time** navigates the current observation. The [clock](../src/observer/observationTime.ts) counts from the last explicit position to preserve fractional milliseconds. The original epoch still anchors the minute grid, relative events and weather. Ordinary rewinds cross the epoch. Earlier private bookmarks retain their previous metadata.
- **Place** changes the observer while retaining local azimuth, altitude, field of view, scenery and environmental inputs. Same moment preserves UTC. Same local time resolves the original calendar reading in the new zone. A committed move edits the working sky. Navigation during a temporary visit does not overwrite its parked origin.
- **Preview** holds the presented instant with an independent playback hold. The [travel editor](../src/observer/explorationTravel.ts) coalesces pointer samples before drawing and uses separate rendering inputs. The original observation remains available for cancellation and private capture. The preview leaves the full activity report and generated numerical trajectories to confirmation. The committed numerical second is prepared on an abortable worker. Only a verified frame can advance the live observation. Comet dust follows its existing asynchronous preparation.
- **Keep** preserves the current transport intention and speed. **Cancel** restores the previous moment. In R3, **Go to now** commits immediately and plays at 1×. The detailed UTC restart form, saved opening, scientific inspection and guided visit are separate actions.
- **Activity** follows [physical stream flux](../src/exploration/seasons.ts) at the selected solar longitude for the two supported, disjoint seasons. Sky visibility also depends on local conditions. Inactive dates show a quiet sky. The solver retains a dormant binding when there is no stream. Windows near a boundary include the adjacent stream for incoming flights and minute reports. No extra event is injected to fill a quiet interval.

## Place and clock data

[GeoNames](https://download.geonames.org/export/dump/) cities5000 and administrative regions supply the on-demand local search index. The [conversion tool](../tools/data/cities.mjs) documents its input files and filtering. Attribution is in the [public notices](../THIRD_PARTY_NOTICES.md). Search terms stay local. The packaged index has 70,301 entries. Curated sites and manual entry work independently of the optional index. Elevations are approximate. Coordinates alone do not establish a political time zone.

[Local time conversion](../src/exploration/civil.ts) uses browser time zone data and round trips ambiguous inputs. UTC remains authoritative. Local civil time can differ between devices with different historical or future rules. The [daylight strip](../src/exploration/daylight.ts) samples solar altitude about every 15 minutes over the actual elapsed length of the day. Its colors are guidance, independent of clouds, terrain and artificial sunlight settings. The phase reading uses the requested instant. No external time or location services are required.

## Saved work and handoff

The portable format adds version 6 for observations carrying a place name, time zone and seasonal or fixed activity. The associated private checkpoint format is version 7. The seasonal generator stamp covers both shower revisions. Versions 1–5 retain fixed selection when reopened. Editing a legacy site's position can add location metadata while retaining fixed activity. Choosing a substitute sharing location clears the original place and zone from the exported site metadata. Titles and other location clues still require review.

A saved opening and private working instant can belong to different seasons. The library keeps the original opening until explicitly edited. A parked private experiment retains its own meteor identity across seasons and is available again in its compatible stream. [R2](natural-observation.md) introduces Guided and preserves older private instruments. [R3](saved-observations.md) separates an explicit snapshot update from automatic session recovery.

## Verification

The [travel tests](../src/observer/explorationTravel.test.ts) cover coalesced previews, rollback, overlapping holds, a cross-season weather and meteor round trip, older fixed skies, shared site privacy and private study recovery. The browser journeys cover the [rail and feedback](../e2e/r1-essentials.spec.ts), [clock changes and search recovery](../e2e/exploration-editors.spec.ts), [free travel and saving](../e2e/r1-travel.spec.ts) and [both sides of a stream boundary](../e2e/season-guidance.spec.ts).

Local checks use Vitest, production build and license checks, targeted Chromium journeys and focused Playwright Firefox and WebKit editor checks. The six Chromium replay comparisons cover empirical, classical and thermal playback for both showers. Physical devices, native Safari, the complete older browser matrix and hosted qualification remain separate.
