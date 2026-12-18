# Inspect a Geminid’s emission

**Classic** is Emberwane’s original near-white head and warm wake. **Spectral** uses a modeled spectrum of magnesium, sodium and iron emission plus a smooth neutral background. Both draw the same physical flight and use the same broadband power and sighting estimates. The fictional demo is unchanged.

## Compare two spectra at a fixed time

These steps use **Spectrum** and the original **Spectral profile** source. For a Thermal flight, choose **Composition** to [derive emission from the surviving material](composition.md). Returning to Spectrum keeps that source until you select the fixed profile or reset.

1. Pause and press **M**, then select **Geminids → Use Chicago preset** on 14 December 2026 and set **Start time (UTC)** to **08:01:26**. Enable **Show Geminid flights**, choose **Thermal**, **3D reference** and leave breakup disabled. Use seed 837294 and minimum mass 0.2 mg.
2. Choose **Restart observation**. **Classic / Spectral** in the left Sky Map panel changes the entire sky at the current time. On a phone, tap the date to expand or collapse that panel. **Spectral** uses a constant survey comparison for every arrival. **Enhanced** boosts displayed light 40× while leaving physical measurements and detection unchanged.
3. Open **Geminids → Local entries → Inspect flight**. The first arrival crosses the shell at 08:01:26.533 UTC. Select the Thermal **Emission peak** at 08:01:27.711 UTC and choose **Emission** or press **E**. In compact layouts the button may show only the vertical spectrum lines.
4. Choose **Spectral** in the drawer. The source color for **Survey median** is `#60D283` at the initial 50% line share. Switch to **Normal class · Na change** and it becomes `#8CCB82`. The optical power stays near 1,480 W. **Classic** in this drawer switches the selected meteor back for comparison while keeping the spectral preview available.
5. Compare **Geminid SX336** with **Geminid SX337**. Select **Na** to inspect the 589 nm sample. Sodium emission is much weaker relative to magnesium in SX337. The two profiles use [measured, path-integrated line ratios](emission-validation.md) applied to this same simulated flight. The observed meteors had their own trajectories.
6. Adjust **Na / Mg**, **Fe / Mg** or **Line share**. Editing enables Spectral for this entry and all its fragments. **Loop flight** plays repeatedly with live readings. **Pause** holds the current sample. **Emission peak** seeks the intrinsic peak of the active event or track. The chart and transport below the sky still control the same playhead.

Changing a profile preserves the assumed line share and evolution setting. **Neutral broadband** turns line emission off. Choosing a line profile from zero restores the 50% starting share. **Zero sodium** removes just the selected Na group. **Reset** in Emission restores the sky color mode and the survey settings while preserving any physical experiment. Closing the drawer keeps the edit for the selected entry. After changing entries or leaving inspection, [Restore last experiment](inspection.md#restore-last-experiment) reopens the edited meteor. Switching among Spectrum, Composition and Evolution leaves the graph and color source unchanged.

## Read the measurements

- **Emitted** shows the instantaneous intrinsic mixture. Hidden components still emit.
- **Received** shows the instantaneous light after correcting each component for distance, obstruction and atmospheric transmission.
- **Exposure** integrates the visible history of the selected track or event using the current [Appearance settings](appearance.md). The default 50 ms shutter includes a fading wake with a 180 ms cutoff. Each sample carries its color from that time. The reading combines the whole visible track before display gain or pixel saturation.

All three previews use a common luminance and show their sRGB hex codes. A striped swatch and dash indicate missing light. Reducing saturation to fit a display can make different spectra look identical. As a check, compare **Zero sodium** at 50% and 100% share. The normalized source swatch reaches the screen’s green boundary, even as the spectrum continues to change.

The **Spectrum** plot shows the instantaneous source, with 401 bins from 380–780 nm. Move over the plot, drag or tap it, or focus the wavelength slider and use the arrow keys. **Mg**, **Fe** and **Na** jump to representative wavelengths. Each value is a percentage of the strongest bin at that instant. The vertical scale uses square roots to expose weak features. The Fe control represents the integrated band, so a single Fe bin can look small. Compare the [line integrals](emission-science.md) for quantitative ratios.

The **Line share** slider sets the assumed share of modeled photopic luminance from the three selected groups. The balance is a synthetic continuum. **Fade with speed** is experimental. It scales the share by the squared ratio of current speed to original entry speed, up to the configured maximum. An Empirical meteor travels at constant speed. Look for a change in a decelerating Thermal fragment. The effective share at the playhead appears next to the checkbox. All profiles keep the broadband reference power fixed.

## Follow the parent through a breakup

With the same Chicago particle selected, choose **Experiment → Breakup → Try 8 fragments at +1.15 s → Inspect trial emission peak**. Choose **Emission → Spectral**. Under **Inspect**, switch from **Entire event** to **Original body**. The time stays at the trial peak. The original body no longer emits. Its previous light still contributes approximately **92.84%** of the visible exposure. Choose **Fragments × 8** to examine the other **7.16%**. The sky continues to show both histories. Advancing 10 ms moves the balance toward the fragments.

Use **Entire event** again to see the total. The Emission selector keeps UTC fixed for a simultaneous comparison. The [Breakup history selector](fragmentation.md) seeks the chosen component’s peak. Equal fragments have the same speed and start with the parent’s spectrum. For different deceleration rates try **Combined** and toggle **Fade with speed**.

## Reproduce the study

Run `npm run bench:emission` at the repository root. The [validation study](emission-validation.md) compares six physical histories, nine spectral configurations and five instants in each case. See [rendering](emission-rendering.md) for the floating-point and 8-bit paths. Run `npm run test:e2e -- e2e/emission.spec.ts --workers=1` for browser checks, including exact replay, a strong green source, simultaneous components and a phone-sized view.
