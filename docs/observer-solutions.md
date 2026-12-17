# A selected flight in the active sky

Inspection replaces one event locally. The [all-sky query](numerical-sky.md) and [reference-observer timeline](sightings.md) continue to use the selected sky model. A different prediction for the selected particle does not change which meteors would be available in the surrounding shower.

## Exposure and identity

The [frame integrator](../src/simulation/flights/exposure.ts) uses the selected entry ID to suppress **all** samples of the background counterpart, including its 180 ms wake. The active solution takes its place once in the batch. When the background query no longer includes that ID, the solution still gets an independent exposure. This matters for decelerating bodies, experiments that shift the peak earlier or later, and a trial with zero luminous efficiency. An intentionally dark trial cannot reveal the original meteor underneath it.

Every frame reconstructs the same history at fractional UTC milliseconds. Each finite interval reads the active solution at the midpoint and carries its own projected endpoints. All models share the [selected shutter and optional wake](exposure.md), Earth occlusion, inverse-square falloff, atmospheric transmission and [display response](sky-rendering.md). The terrain layer masks the final image. Model colors and comparison markers do not enter the calculation. At a physical cutoff the head has no further positions. Earlier light can still contribute to the shutter and wake until the history expires.

## Observer measurements

Use `flightObserver(site).measureSolution(solution, utcMs)` for an instantaneous reading. Outside the solution's time span it returns `null`. An in-flight zero-power sample retains its position and has infinite absolute magnitude. `measureSample(sample, utcMs)` reuses an existing state from a graph or inspector. Omitting UTC supplies a placeholder zero for applications that use only the geometric measurements.

The [observer](../src/simulation/flights/observer.ts) uses Earth-fixed displacement in km and instantaneous Earth-fixed velocity in km/s. Angular speed in radians per second is the magnitude of their cross product divided by squared range. The geometric magnitude includes distance. For a clear line of sight, add the [atmospheric loss](optics.md) once to obtain received magnitude.

## Sighting comparison

`assessSolution(solution, observer, environmentAtPeak(solution, site, conditions), blocked)` returns the same diagnostics as an [empirical sighting](sightings.md), excluding the flight itself. Each candidate uses the same event ID and perception seed. The probability is evaluated separately for each model. These outcomes are alternate predictions for one meteor.

The [search](../src/simulation/visibility/sightings.ts) exploits the straight Earth-fixed path of the current solvers. Local vertical position is monotonic in distance along the trajectory, even if the observer sees a grazer first descend and then rise in **geodetic height**. For numerical models, bisection finds the local horizontal crossing in time to within 0.01 ms at ordinary observation epochs. The search samples interpolated physical motion and light at each trial time, including the endpoints, optical peak and half-power shoulders. It aims for spacing up to 5 ms and a mean angular separation up to 0.125°, capped at 1,024 subdivisions. The best received brightness, contrast and reference-field contrast each get independent local refinement. A narrow gap in the terrain or field boundary can still be missed.

The Sun and Moon use the UTC second containing the intrinsic maximum for each whole-flight assessment. Instantaneous sky readings evolve with playback. The two can diverge on long grazing flights, especially near sunrise. The selected-flight search runs independently of frame rate, comparison colors and display gain.

[Integration tests](../src/simulation/flights/solution-observer.test.ts) exercise a Chicago Geminid, a deliberately dark variation and a synthetic decelerating horizon crossing. Run `npm test -- src/simulation/flights/solution-observer.test.ts`.
