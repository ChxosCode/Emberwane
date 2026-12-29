# Constellations and astronomical navigation

## Identify, find and frame

Start from an astronomical observation. The fictional demo has synthetic stars and does not offer real object identification. On the December opening, the camera points into Cepheus. The Geminid radiant is in Gemini, high above and behind that view.

- **Find** and the search control in **Sky** share the same results. Press **N** outside an editing field to reach them. The observation title opens **Observation settings**. The shortcut follows the single-key preference in Help. Browse the suggestions or type a planet, constellation, HIP number, proper name, Bayer or Flamsteed designation. The finder also knows the Sun, Moon, Galactic center, Galactic anticenter and selected shower’s seasonal radiant. Search by shower name, IAU code (GEM or PER) or **Radiant**.
- Up and Down browse results. Enter chooses the focused result or the first match from the search field. Tab reaches a separate camera action when available. Choosing a star or an authored meteor opens details without moving the camera. Escape dismisses an example offer first, then leaves search.
- A search can match more than one kind of item. Try **Geminids** for the radiant, live controls, a guided visit and setup at your site, or **northern lights** for Aurora settings even when the display is off. A guided result shows a description before **Visit example** starts the visit. A control opens its tool with that tool’s normal playback behavior.
- Look for a named meteor in the current sky by typing part of its name. For matching names, use the time and order to distinguish entries. **Back to results** restores the query, focus and scroll position. To search for a future simulated sighting, choose **Sky → Meteors → Meteor activity → Local entries → Find a meteor**.
- Search for [historical comets](comet-observation.md) by name or designation, or type `comets` for all three. **Visit example** temporarily changes the sky. **Observe from here…** proposes a time for the current site. Review its clear-sky contrast and any brief-window warning. The selected time only takes effect on start or restart. Select a bright tail when the head has set and choose **Frame tail** to turn toward the exposed material. Points and meteor heads have priority over the tail.
- **Center** points the camera once and keeps the vertical field of view. **Frame constellation** also adjusts zoom for the figure. Open a compact figure's title for its details. Dragging, zooming or a camera key interrupts the move. Reduced motion makes it immediate. Turning reduced motion on during a turn finishes it at the requested destination. Hiding controls, opening Help and pausing playback let the turn finish.
- **Return to previous view** restores the last settled pointing and zoom. If you choose another destination mid-turn, the undo arrow still returns to the view before that sequence. Dragging or zooming during the return leaves Back available to try again. Time continues at its current speed. Dismiss its card with × or Escape to keep the current camera instead. **Reset view** restores the designated direction and zoom. Custom skies reset to north at 24° altitude with a 72° vertical field, even when setup initially centered the radiant. There is no continuous tracking or observation time change. The simulated observer's field and gaze stay fixed.
- Click or tap a visible point to identify it. On a crowded patch, choose among the candidates. Select **Details** for coordinates and photometric readings. Select the constellation action to highlight the parent figure. Close the card with × or Escape. A blank tap also dismisses a selection.
- A meteor head takes priority in normal observation. To target a star behind it, open **Sky → Stars & planets → Sky guides → Identify**, then tap the star or steer the reticle with the arrow keys and choose **Identify center**. Help's on-demand **Current view** reading includes the constellation at the camera center and the selected object.
- **H** hides both the normal interface and astronomical annotations. The first tap or Escape restores the controls. Tab reveals **Show controls** only while it has keyboard focus. Activate it with Enter or Space. Guide settings are in memory until reload. Entering Flight suspends ordinary sky guides, and leaving an Explore example restores the parked selection and previous view.

Try **Castor**, **α Gem**, **66 Gem** or **HIP 36850**. All reach the same star. Try **Big Dipper** to find Ursa Major. The [catalog guide](sky-catalog.md) documents names, aliases, the 88 figures and which two fainter stars supply coordinates only.

## Which objects can I see?

Object search covers the whole catalog. A position inside the camera is distinct from a clear sightline and from a bright enough point. A geometrically elevated star may be behind a ridge. An above-horizon planet may be hidden by the display switch, or the Moon may occult a point. The finder reports restrictions without silently enabling a layer, changing site or skipping time. Below-horizon objects remain searchable, with centering unavailable. **Difficult to see** is an approximate contrast warning, independent of the simulated meteor observer's manual limit, sensitivity and seed.

At 08:01:20 UTC in the default Chicago sky, Algorab is behind the Open Prairie skyline. Arcturus clears the prairie at about 6.53° elevation. Switch to Mountain Valley at the same instant and the trees hide Arcturus. At the same opening time Jupiter and Mars are in Leo. In **Explore → View the Milky Way**, the view starts in Sagittarius and the seasonal Geminid radiant is unavailable.

## Guides

Choose **Sky → Stars & planets → Sky guides**. Persistent guides start off.

- **Off** leaves the sky clear of general line art. Choosing a constellation explicitly shows its figure until the selection is dismissed. **Selected** also outlines the region of the selected object using its conventional figure. **All** draws the portions of all 88 figures in the view.
- Constellation names, bright star names, planet names and the meteor radiant have independent switches. The opacity slider adjusts the guide layer. The brightest readable labels are prioritized within a screen-space budget. Label placement also depends on available area, identity, camera direction and active selections.
- **Show shower guide** highlights the guide constellation, its two stellar landmarks and the moving radiant without turning the camera. Choose **Frame shower guide** to bring them into view. When the whole figure cannot fit, framing prioritizes the radiant and available landmarks. Toggling guides leaves meteor paths and entry markers independent.
- With flights or entry markers active, the radiant follows the Global Meteor Network (GMN) stream model for the [Geminids](kinematics.md) or [Perseids](perseids/kinematics.md). With both layers off, the International Meteor Organization (IMO) calendar direction provides an approximate seasonal reference. The two directions differ by about 1.55° at the December opening. Changing the displayed guide does not enable either meteor layer.

At the Geminid opening the GMN mean lies in Gemini, 0.47° from Castor and 4.97° from Pollux. The ring and Castor share an annotation when close. Zoom to 2° to separate them. They always have distinct identities and directions. A nearby star on the sky has no causal role in the shower.

At the Perseid opening the GMN mean is 8.35° from Mirfak (HIP 15863) and 4.11° from Miram (HIP 13268). Use Perseus as a landmark. On August 13, 2026 the mean is in Cassiopeia at 02:00 UTC and Camelopardalis at 08:00 UTC. The finder reports the actual region of the calculated radiant. The shower name and the highlighted figure stay the same.

The [Perseid calendar guide](../src/simulation/showers/perseidNumerical.ts) uses the rounded right ascension and declination in the [IMO 2026 calendar, Table 6](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=26). The knots use J2000 solar longitude at 00:00 UTC on each listed date. Interpolate July 15–20 for the July 17 start and stop at the exclusive August 25 knot. The same solar-longitude interval applies in other years. The seasonal guide never enters trajectory calculations.

## Follow a flight back toward its radiant

1. Choose **Explore → Inspect a Geminid** or **Inspect a Perseid**, then **Overview**. In Summary or Observation, compare the current constellation and distance from the radiant while scrubbing. The peak constellation refers to the selected solution's geometric light peak.
2. Choose **Show radiant relationship**. The flight pauses at the cursor. The solid line covers the flight segment. The dashed extension follows that trajectory backward toward its own incident direction. The ring represents the mean shower radiant. The offset in the legend compares those two directions.
3. Drag or zoom to examine the alignment. **Frame relationship** restores the comparison framing. A limited field, terrain or horizon can hide part of the path. Choose **Return to flight** or press Escape to return to the paused flight, including its original camera, cursor and follow setting.

The opening Empirical Geminid peaks in Cepheus at about 08:01:27.462 UTC. Its direction at that instant is 52.59° from the mean radiant. Its backward extension differs from the mean by about 0.58°. The latter is the angular separation of the reversed atmospheric trajectory and the geocentric mean. It differs from the entry's sampled geocentric offset because the Earth rotates under the incoming stream. The Thermal example uses the same entry but a different physical light peak. For another comparison the [Moonlit Geminids](moon-and-atmosphere.md) meteor passes through Taurus below Jupiter and the Moon.

**Watch Perseids** and **Inspect a Perseid** share the same particle. The Empirical peak in Pegasus at 08:18:22 UTC is about 48° from the mean radiant. Its apparent path crosses nearly 11° of sky. The guided camera faces south, while **Center Perseid radiant** turns northeast to the source direction.

## Implementation and checks

[Target resolution](../src/observer/celestialTargets.ts) uses the current astronomical snapshot and the existing landscape mask. Readouts use the observation's whole-second sampling. The renderer rotates catalog anchors at fractional UTC and clips connecting segments before perspective division, including when neither endpoint projects inside the field. A single instanced WebGL mesh can draw 696 constellation segments and two flight-related segments. Its dynamic attributes occupy about 19 KiB. The landscape panorama occludes the lines. Labels are pointer-transparent and use measured text, screen exclusions and previous placements for small motions. The [selection code](../src/observer/useCelestial.ts) tests projected stars on demand. It does not scan every point on pointer movement.

The [projection and framing functions](../src/observer/celestialGeometry.ts) fit above-horizon vertices in camera space with a margin for the interface. Large or partly hidden figures may fit only partially. The [comparison](../src/observer/useRadiantStudy.ts) uses the selected solution and the endpoints in the observer's local frame. It fits the shower figure when possible and prioritizes the path and radiant when space is tight. It does not change a flight or recompute the statistical model.

```sh
npm test -- identities.test.ts celestial.test.ts guides.test.ts
npm run test:e2e -- e2e/sky-finder.spec.ts e2e/celestial-navigation.spec.ts
npm run bench:stars -- http://localhost:4173/
```

The performance command expects a production preview at the supplied URL. Set `DPR=1` to test standard density. Compare **Galactic center** and **Galactic pan** with **Guides** and **Guides pan**. The benchmark counts submitted frames and actual batched guide draws. It also checks that a settled pause requires no submissions.

### Production sample

At 1280 × 800 CSS pixels on Apple M5 and Chromium 160 with ANGLE Metal, the Chile scene in Detailed mode sustained 60 catalog submissions per second with all figure and label categories enabled. Both a fixed direction and an alternating camera turn submitted 120 guide draws in 120 callbacks. At 1× display density the 95th percentile callback intervals were 18.1 ms fixed and 17.5 ms moving. At 2× they were 17.8 and 17.9 ms. With guides active and playback paused, the settled sample recorded zero catalog, planet, sky or guide draws. These short runs measure browser submission cadence on this machine. They do not predict physical mobile hardware performance.
