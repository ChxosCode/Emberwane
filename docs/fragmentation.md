# Inspecting a breakup

Milestone 3F adds a branching Thermal flight. One seeded arrival at 120 km remains one event for selection, filtering and observer statistics. Its light can come from the original body, a surviving remnant, macroscopic fragments and several generations of grain releases. **Disabled** is the default and uses the existing intact trajectory.

The editor checks whole fragment and batch counts, trigger bounds and the order of grain diameters. An invalid entry stays in the field with the last applied setting. Enter validates a correction and Escape restores the applied value. **Reset breakup** retains other physical edits.

## First experiment

1. Pause playback and press **M**, then select **Geminids → Use Chicago preset**, set the UTC start to **08:01:26** on December 14, 2026, and enable Geminid flights. Keep seed 837294, **Thermal**, **3D reference** and breakup **Disabled**.
2. Choose **Restart observation**. Open the activity panel beside playback and select **Local entries → Inspect flight**. The first arrival is a 110.734 mg particle at 08:01:26.533 UTC.
3. Choose **Experiment → Breakup → Try 8 fragments at +1.15 s → Inspect trial emission peak**. The trial uses the selected material, a uniform temperature, fixed efficiency and the incident trajectory. The original sky remains intact. **Enhanced** increases display gain without changing measurements.
4. Choose **History**. The light curve marks the transfer with an amber line. Select the history row to pause at the release. The triangular marker on the plot also seeks to the event. Closely spaced transfers share the available marker space. Each remains accessible from History.
5. Switch **Inspect** from **Entire event** to the original body or a fragment group. Selecting a track jumps to its own peak. The selected model's curve and readouts now describe that group. With comparison on, the extra pale dashed curve retains the event total. The sky still renders all siblings. Changing model resets component selection.
6. Choose **Configure** to change trigger or mass partition. A trial may stay intact if the threshold is never reached. Use **Loop trial** for slow-motion replay. **Reset breakup** restores the sky’s original breakup rule for this entry and preserves edited physical inputs. **Reset entire experiment** clears both. To resume work after changing particles, use [Restore last experiment](inspection.md#restore-last-experiment).

At +1.15 s, 57.62 mg remains. The simulated pieces inherit the parent's temperature and velocity. At separation their combined optical power doubles. The peak is about 2,915 W at +1.15093 s and the bright pulse spans 82.79 ms at half power. The interval containing 90% of optical energy is much longer at 296.22 ms. The intact peak is 1,480 W at +1.17831 s with 348.53 ms at half power. Both emit about 480.73 J in this fixed-efficiency case.

## Sky policies

Choose **Breakup** in the Thermal settings or switch it in the activity panel beside playback. Changes preserve the current UTC while paused, the camera, the material and the incoming arrivals. Each selection invalidates the previous trajectory cache, pending rankings, reports, and recent meteor shortcut. Empirical and Classical stay intact. Numerical observation runs up to 1×. Faster rates navigate in time. A cold interval or a full minute of sightings may take several seconds to calculate.

| Setting            | Trigger                             | Behavior at and after onset                                                                                     |
| ------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Disabled           | None                                | Use the 3E solver and material unchanged                                                                        |
| Single breakup     | 10 kPa                              | Divide the remaining body into eight equal pieces                                                               |
| Sudden dust        | 93.5 km on descent                  | Release one third of the remaining mass as grains 7–90 µm in diameter, with four mass bins                      |
| Continuous erosion | 2.5 kPa                             | Reserve up to 45% of remaining mass for gradual grain release                                                   |
| Combined           | 5 kPa                               | Transfer 35% of remaining mass to three equal pieces and reserve up to another 35% for erosion from the remnant |
| Mixed structures   | Seeded pressure threshold or intact | Apply one deterministic structural rule per arrival, with a dependence on assigned porosity                     |

Erosion and Combined approximate continuous release using four finite drag-work batches, two grain mass bins, diameters 150–350 µm, a mass distribution index of 2 and an erosion coefficient of 0.2 kg/MJ. Smaller grains and coarser batches can exaggerate short pulses. The release budget cannot exceed the solid mass available. **Configured fractions apply at the trigger**, so later breakup releases less mass for the same percentage. A group contains an equivalent number of identical pieces, which can be fractional for a continuous mass distribution. Erosion uses successive remnant segments to preserve the exact left and right limits of each transfer.

Mixed structures is an illustrative experiment. The eligibility probability is 0.10 + 0.35 × porosity. Among eligible entries, 50% use erosion, 25% a split, 15% dust, 10% a combined event. A separate uniform draw sets a threshold from 2–16 kPa multiplied by (1 − 0.5 × porosity). An assigned threshold can remain unreached. These weights and their dependence on porosity are assumptions, with no fitted Geminid rates or inferred material strengths. The [versioned rules](../src/simulation/fragmentation/settings.ts) share draws across material edits. The observer's own detection draw is independent.

## Tracking and diagnostics

- **Frame flight** fits the available trajectory above the horizon. **Follow target** tracks the leading luminous body, main remnant or brightness center. The latter follows the weighted sky directions of visible sources after distance, extinction and masking. With a single track selected, following stays on that track. When the target disappears the camera holds its last pointing. Drag to release following.
- **History** lists split, dust, erosion onset and release times, heights, aerodynamic pressures and transferred masses. A split followed by erosion can produce two entries at the same time. The mass and optical energy totals in this panel summarize the complete event.
- **Overview → Flight data** and the plot use the shared UTC. Power and remaining solid mass are totals. Position, speed and lag use the leading luminous component. Individual diameter and temperature require a specific component when multiple bodies are active. In a group, diameter and temperature refer to one particle and the mass and power include all equivalent pieces.
- **Graph quantity** includes aerodynamic pressure, vaporized mass and fragment separation. Event separation is the span along the ray. For a selected group it measures the distance behind the leader. The shaded interval covers sampled erosion from onset to the last release. The event's peak is the maximum simultaneous power. The 5–95% energy duration helps distinguish a narrow flare from the surrounding light.
- **Experiment → Physical** can change this particle's mass, density, entry speed, heat of ablation and efficiency as well as its breakup settings. The original sky prediction and the local experiment remain separate. Use an intact trial to compare with an already fragmented sky. CAMO efficiency and two-zone heating are available on intact thermal predictions only.

## Verification and limits

See [physical rules and conservation](fragmentation-physics.md), [branch sampling and photometry](fragmentation-solutions.md), [observer and rendering assumptions](fragmentation-observer.md), [discovery bounds](numerical-region.md) and [video comparison](fragmentation-validation.md).

The model omits lateral impulses, shielding between fragments, energy spent fracturing the material, recursive breakup of the released fragments and a stress calculation. Temperature and pressure are controlled triggers. Equal pieces can stay superimposed. Different-sized pieces and grains separate along the incoming line through drag. The 180 ms display wake is independent of the physical lag. Persistent atmospheric trains are outside this model.
