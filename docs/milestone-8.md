# Milestone 8 — Meteor shower catalog

**Deferred after 8B.5 on December 16, 2026.** The Geminids and Perseids are available in the app. Work on the other three showers in the original project brief has no scheduled start.

## Where we paused

- **8A complete.** The [shared shower architecture](showers.md) gives each preset a versioned physical stream, model capabilities, defaults and navigation data. An observation runs one shower, which can contain multiple populations.
- **8B complete.** The Perseids have an [activity and mass model](perseids/README.md), [deterministic arrivals](perseids/arrivals.md), [validated Empirical flights](perseids/flight-validation.md), [experimental numerical models](perseids/numerical-sky.md) and [guided and custom observations](perseids/observing.md). Remaining [material uncertainties](perseids/materials.md) are documented for future research.

The public presets are `GEM.1.1` and `PER.1.2`. The app still opens on the Geminids over Open Prairie. The [Sky Map and Explore design](architecture.md#8b5--choosing-a-shower) preserves the current observation while the user edits settings or visits an example.

## Deferred presets

The proposed sequence follows the original five-shower brief. The order can change when work resumes. The numbers below are planning references from that brief. Each preset needs its own observational calibration. Zenithal hourly rate (ZHR) describes ideal observing conditions and cannot directly predict local sightings or set the physical arrival rate.

| Proposed phase | Shower             |   Speed | Peak ZHR | First question to investigate                                                                                                                                                      |
| -------------- | ------------------ | ------: | -------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8C             | Leonids            | 71 km/s |       15 | Can the 120 km entry boundary and current flight models represent the onset of these fast meteors? Separate ordinary annual activity from storm years before fitting the baseline. |
| 8D             | Alpha Capricornids | 23 km/s |        5 | How well do observations constrain the bright end of a slow, sparse shower? Check that quiet intervals survive calibration and replay.                                             |
| 8E             | Eta Aquariids      | 66 km/s |       50 | How do latitude, radiant altitude and morning twilight affect the observing window? Compare sites in both hemispheres before choosing a guided view.                               |

## When work resumes

Start with **8C.1 — Leonid activity and mass distribution** if the proposed order still fits. Identify reusable observations, record their licenses and selection limits, and reserve independent data for validation. Document how storm years are treated. Use the [Perseid activity study](perseids/README.md) as a guide to the method.

For each new shower, follow the sequence used for 8B.

1. Establish the annual activity curve and mass distribution, including uncertainty and observing biases.
2. Fit radiant drift, dispersion and velocity. Verify deterministic arrivals across locations, time windows and mass thresholds.
3. Compare flight heights, brightness and duration with independent observations. Document the range supported by the evidence.
4. Check numerical accuracy and material sensitivity over that range. Declare a supported default and explain unavailable models in the UI.
5. Add the preset to Sky Map and pair Watch and Inspect with the same seeded event. Verify replay, guide framing, saved work and phone layouts.

Before closing Milestone 8, run the [publication checks](showers.md#verification-before-publication) across the five presets. Confirm that switching showers preserves existing event identities and that the original Geminid and Perseid examples still replay correctly.

## Related proposals

Keep annual calibration here. [Milestone 9](history/roadmap.md#9-scenarios-and-aurora) calls for one generated shower alongside individually authored meteors. It can use the existing presets while 8C–8E remain deferred.

Multiple populations in one shower definition already work. The proposed [Milestone 11 creator](history/roadmap.md#11-meteor-shower-creator) would let people edit those populations independently of catalog expansion. [Milestone 12](history/roadmap.md#12-meteor-artistry-and-storms) proposes storms and concurrent showers. Concurrent showers need separate stream identities. A historical Leonid storm would need evidence for that specific return.
