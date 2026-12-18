# From an atmospheric entry to an image

## Inspecting a flight

From the opening sky, press **M** for **Observation settings**. Select **Geminids → Use Chicago preset**, enable **Show Geminid flights** and choose **Restart observation**. Use **V** to toggle flights and **G** to toggle teal entry markers. Both use the measured GMN radiant and seed. The **T** shortcut toggles the projected paths of the active flights. During inspection it isolates the selected path. Hiding the interface removes the annotations and keeps the luminous layer.

The **Local entries** timeline covers **entries** in a 150 km sample. Its ticks encode mass. **Inspect flight** selects the next local entry, wrapping to the first when the minute has no later entry. **Brightest geometric peak** compares geometric intensities at each local flight's intrinsic peak. The **All sky** timeline uses the complete [empirical](flight-region.md) or [numerical](numerical-region.md) regional query, including earlier crossings, and ranks **Brightest received** after extinction and foreground masking. See the [sighting definitions and calibration](sightings.md).

See the [flight inspection guide](inspection.md) for model comparison, replay, shortcuts and controls. The [selected solution](observer-solutions.md) replaces its background counterpart for both the head and the fading wake. Enable **Compare** to show other model curves and peak annotations. The chart colors distinguish models. Select emitted power, absolute magnitude or received magnitude to change the quantity being compared.

## Scientific layers

The [empirical pulse model](flight-model.md) describes the default sky. [Numerical observation](numerical-sky.md) uses the same incoming particles. The following example can be run in the TypeScript project.

```ts
import { createArrivals, entryRegion } from './src/simulation/arrivals'
import { createFlight } from './src/simulation/flights/model'
import { flightObserver } from './src/simulation/flights/observer'

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const start = Date.UTC(2026, 11, 14, 8)
const entries = createArrivals(837294).between(start, start + 60_000, entryRegion(site, 150))
const event = entries[0]
const flight = event && createFlight(event)
if (flight) {
  const peak = flightObserver(site).measure(flight, flight.peakMs)
  console.log(peak.rangeKm, peak.absoluteMag, peak.apparentMag)
}
```

The [observer calculation](../src/simulation/flights/observer.ts) subtracts observer position from the Earth-fixed head position, projects the displacement onto east, north and up, and checks geometric occlusion. It computes instantaneous angular speed from the magnitude of the cross product of displacement and relative velocity divided by range squared. The observer is fixed on the rotating Earth. Negative elevations use the reference surface for occlusion to avoid treating a depression as solid rock.

Geometric light at the observer is intrinsic intensity times (100 km / range)². The equivalent magnitude correction is 5 log₁₀(range / 100 km), following the [GMN 100 km convention](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf). An em dash indicates no head light. The plotted maximum and the **Emission peak** action use intrinsic light. Apparent maximum can occur at a different instant as the range changes.

## Exposure and display

The [exposure integrator](../src/simulation/flights/exposure.ts) reconstructs up to 180 ms of simulation time from the flight history. The [adaptive sampler](exposure.md) clips partial slices at onset, transfer and extinction and refines rapidly changing light. In Observation a linearly tapered 50 ms shutter receives 88% of the signal. A short exponential wake receives 12%, with a 32 ms decay constant and a cutoff at 180 ms. These are empirical display choices. A selected Thermal flight can also supply a [persistent train](trains.md) independently of this short exposure.

The [WebGL 2 layer](../src/renderer/flights.ts) batches samples in reusable buffers. **Refined** draws [continuous swept intervals](appearance-rendering.md). **Reference** draws midpoint sprites. When supported, a half-float render target accumulates meteor contributions in linear space before a single response curve, shared with the [stellar catalog](catalog.md). An 8-bit fallback applies the response to each source before summation, reducing precision and changing the appearance of overlaps. Terrain draws last. **Classic** separates a warm wake from the near-neutral core. **Spectral** uses the [emission template](emission-science.md) or [composition model](composition-light.md) at each historical sample. [Color accumulation](emission-rendering.md) keeps a separate scalar intensity for both modes.

**Natural** uses the base response. **Enhanced** multiplies meteor light by 40 before the display response. It leaves the magnitude readouts, stars and physical flight untouched. Both are approximations for standard displays. [2D illumination](sky-rendering.md) applies extinction during exposure and adjusts display contrast with the local sky brightness. Neither the estimated perception probability nor the outcome of a virtual sighting hides a meteor from the renderer.

For any fixed shutter settings a given UTC instant can be reproduced without a previous rendered frame. Fast playback can skip whole flashes between frames. The timeline and slow motion provide repeatable access to those flights. No accelerated exposure stacking or automatic skipping of quiet periods is applied.

## Verification

Use `npm test` for trajectory, photometry, geometry, cache, exposure and replay checks. `npm run test:e2e` exercises the real WebGL canvas, chart scrubbing, both display responses, 10 ms steps, looping, cross-minute navigation, touch layout and the 8-bit fallback. `npm run bench:flights` measures CPU retrieval and exposure quadrature at simulated 60 Hz time steps, excluding Vue, WebGL uploads and GPU work.
