# Milestone 7A.2 · Visual direction

**The default experience is a person standing still under a dark sky.** A viewer should be able to watch comfortably between meteors. When a meteor appears, the most useful first impression is where it went. For a very bright event, the viewer might first notice a change in the light on the ground.

Start with the [reference collection](visual-references.md) for observations, camera limitations and the reasoning behind these choices. The [baseline guide](visual-baselines.md) explains how to reproduce the fifteen scenes. This document sets design goals. Use the current images to judge what improves and what we risk losing.

## Which view are we judging?

Use **Observation at 1×**, Natural sky, normal meteor gain, Classic color and the existing Refined optics, with the interface and markers hidden. Start with a fixed 72° vertical field. Keep the narrower reference fields where the [scene definitions](../tools/visual/scenes.ts) specify them. Examine the first pass at ordinary viewing size before zooming or scrubbing.

- **Natural and Detailed** change how the astronomical sky is presented. Natural should preserve the hierarchy of a few bright landmarks, many fainter points and a diffuse background. Detailed can help locate faint structure. A setting change must preserve object identities and coordinates.
- **Classic and Spectral** are distinct meteor color treatments. Classic supplies an illustrative tint. Spectral interprets selected emission assumptions. Compare them at the same UTC and gain. A tab, swatch or graph selection alone should never change the sky.
- **Enhanced** gives meteor light a 40× presentation boost. The unusual train in V10 uses it. Label aided images and keep them out of judgments about typical unaided visibility. The separate illumination inspection gain and Recovery study have their own purposes.
- **Flight, Train and Recovery** let us diagnose a result. A long exposure, close tracking view or adjusted observer can answer a specific question. Carry the answer back to a normal-speed observation before deciding whether to change a default.

## A night in Emberwane

### The quiet sky · V01, V06, V14

Keep the sky dark enough for a faint star to be uncertain. Bright stars should be compact and stable enough to serve as reference points. Retain modest differences in star color. Scintillation should be easiest to notice by watching one star for a while. A field of synchronized pulses competes with meteor onset. Preserve the reduced-motion preference.

In V14 the dark lanes interrupt the light of the Milky Way. Preserve those gaps and the points of light visible across the band. If the Galactic center reads as a luminous cloud pasted in front of the stars, reduce the contrast of the diffuse layer first. Leave quieter parts of the sky quiet.

In V06 the nearly full Moon and Jupiter give the eye two reliable landmarks. The sky brightens toward the Moon and the passing Geminid becomes harder to pick out. Preserve that loss of contrast, the Moon’s angular scale and the star/planet hierarchy. Avoid an automatic gain adjustment that restores all the lost stars or gives the meteor its own dark background.

### A passing meteor · V02–V07

**Use motion to establish direction.** Preserve the short bright leading region and let recent light fall away along the projected track. The head can be nearly round in a still. During a crossing it should lead the light that follows it. Check the shape before peak, through the maximum and at extinction. A glowing disk with a hard outer boundary deserves investigation even if the center is beautiful at high magnification.

Keep naturally different outcomes. V03 can be missed. V05 can look like a point that briefly brightens near the radiant. V04 should make its direction easier to read. For V07, allow atmospheric attenuation and the actual terrain to determine the view. A fixed minimum streak length, minimum peak brightness or preset duration would erase these differences.

Keep three sources of trailing light distinct.

| What the viewer sees                       | What controls it                                            | How to check                                                                                            |
| ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| A short streak and brief residual light    | Recent projected motion, exposure and the illustrative wake | Compare the end of V02 with its sky controls. Check Instant, 16 ms and Observation at the same UTC.     |
| A second bright region or lagging material | Separate luminous groups in the physical solution           | Compare tracked and instantaneous views. Only show separation that the branches and projection support. |
| A train that persists after the flight     | Atmospheric deposition, emission, wind and diffusion        | Compare V10 at 30, 60 and 120 s at one fixed gain and camera.                                           |

Use restrained chroma for faint sources. Allow stronger differences in brighter, unsaturated portions of the event. A hot center can approach white while the surrounding light retains color. Check the approach to peak and the fading side before changing the palette. Keep material, atmospheric and stage-dependent contributions distinct from an artistic color override. No shower needs a signature hue.

### Fireballs, fragmentation and trains · V08–V10, V15

A rare bright event can briefly dominate the scene. Let its power show in the change of contrast around the track, in the atmosphere and on exposed terrain. Preserve the direction of travel through the brightest part whenever the projected motion supports it. Some clipping is acceptable. A growing moon-like disk, a detached lens ghost or an identical full-frame flash for every event undermines the impression of a moving source.

In V09 the eight equal fragments coincide. A change in light can communicate breakup even when individual daughters cannot be resolved. Preserve that result. Only a separate physical solution with distinct projected positions can justify a visible spread. Keep the quieter erosion case available alongside the sudden split.

In V10, follow the upper bend and lower end independently against the stars. Let a region broaden as its brightest part fades. Let gaps and knots emerge from deposition, wind and emission. Avoid a uniformly bright line that drifts as a single unit, a fixed hook painted onto every train or a long train attached to every bright flight.

### A place to stand · V07, V11–V13, V15

|                    | Open Prairie                                                                                                     | Mountain Valley                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| First impression   | Long stretches of clear horizon and room to look across the sky                                                  | A sheltered opening between trees, with distant ridges beyond                                                                                  |
| Preserve           | Low rolling ground, scattered trees, irregular gaps, the large uninterrupted sky                                 | Recognizable pine outlines, open channels between branches and progressively softer ridges                                                     |
| Refine             | Group grasses into quiet patches. Keep fine detail near the viewer subdued enough to avoid shimmer during a pan. | Give different bearings distinct landmarks. The same gap and peaks recur every 120° in V13. Keep sharp nearby edges and soften distant relief. |
| When light changes | Faint differences between stems and open ground should emerge before every blade becomes visible.                | A ridge can catch a flash while the nearer canopy remains almost black. Avoid lifting the entire foreground to the same gray.                  |

Dark silhouettes are useful. A real mountain photograph can lose almost all tree detail and still communicate depth through overlap. Preserve areas of darkness. Test for depth by changing the illumination and turning the camera before lifting black levels. At dawn the brightest horizon should have a direction. Keep the cool sky opposite it and check the transition during a full turn.

An obstruction has two readings. The scientific mask tests a ray. The displayed landscape covers a distributed optical footprint. In V07 a small residual remains in the valley even with the center blocked. Investigate whether a viewer sees a false head between the branches. Preserve both controls whatever the outcome. Any future skyline change needs a corresponding validated obstruction revision. Keep the same physical meteor when switching landscapes.

### The return to darkness · V08 and V15

Facing the flash and looking away must describe one event at one time. Compare the same patch of ridge, sky and nearby forest to its own unlit frame. Their responses can differ in strength. The rise and decline should agree with the incident light. A camera turn alone cannot switch off the flash.

Keep source glare, atmospheric scattering, surface lighting and observer sensitivity separate. A presentation curve may compress highlights to fit a display. It must preserve the ordering of bright and faint events and avoid pulsing the whole sky as the camera turns. A delayed sensitivity change belongs to the explicit Recovery study unless a separate observation treatment demonstrates repeatable behavior on pause, rewind and direct seek.

For later environmental motion, start with quiet lower foreground detail. Do not move a visible skyline across stars and meteors while leaving its scientific mask stationary. Hold motion at pause, reproduce it on rewind and respect reduced motion.

## Artistic latitude

| Acceptable interpretation                                                                         | Boundary                                                                                                              |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Spread unresolved light across pixels, adjust its falloff and compress highlights for the display | Preserve the input light budget before the display response. Avoid applying glare twice.                              |
| Integrate recent motion and use a subtle synthetic wake                                           | Preserve event timing, geometry, radiant, branch history and the difference between a wake and a train.               |
| Reduce chroma at low light and near clipping                                                      | Keep element measurements, emission source, observer reports and the distinction between Classic and Spectral intact. |
| Suggest depth with silhouettes, haze, tonal separation and material response                      | Keep the two illustrative sites, camera bearings, physical sky and obstruction model consistent.                      |
| Offer close or amplified inspection                                                               | Keep aided settings explicit. Do not use enhanced results as evidence of natural visibility.                          |

No rendering decision should alter the seed, population, event chronology or the probability of a scientific sighting. Preserve the possibility of long quiet intervals. Leave the observer in control of the camera.

## Controlled comparisons

The [7A.3 experiment report](visual-experiments.md) records the captures, measurements and recommendations for these questions.

Compare one change at a time with the original captures. Keep an unchanged control through every round. These proposals leave all defaults open for review.

1. **Can the eye follow the head more easily?** Compare the present Refined profile with a smaller share of broad glare at fixed exposure, wake, gain and event. Begin with V02 and V04, then check V03 and V05. Reject the change if it makes faint meteors conspicuous, turns the radiant event into a long dash or replaces the glow with a hard-edged core.
2. **Which part of the trace carries the motion?** Hold the chosen optics fixed. Compare Observation with the same tapered shutter and wake disabled. Use Instant and 16 ms as diagnostics. Check V02 after extinction and V09 against the lagging-grain control. Avoid solving a physical light-curve error with longer persistence.
3. **Can the brightest events keep their direction and illuminate the scene?** Compare highlight handling on V08 and V15. Add a paired control after the source and its exposure have ended. Check V06 and V14 for unintended loss of sky detail. Consider a wider rendering change only if a specific problem survives the simpler comparisons.
4. **Does it hold across views?** Repeat V07 in both landscapes, pan through V13, check V10 at fixed gain, and revisit the short crossing on the compact and high-density profiles. Verify pause, seek and replay, then measure ordinary playback with capture disabled.

For each comparison record the build, scene and frame, profile, altered setting, first-pass description, evidence on replay, side effects and decision. **Keep the baseline if the only improvement is in a magnified still.** The first review can end with an inconclusive result. A preference becomes a candidate for 7B only after the result survives the counterexamples.
