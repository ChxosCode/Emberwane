# Composition and differential ablation

The **Composition** and **Evolution** views in the Flight Inspector let you change how the selected particle releases sodium, magnesium and iron. The underlying Thermal trajectory supplies total mass, vaporization and light. Element curves describe this solution or its selected track. For a comparison between models the cards show **Emitted power at cursor** in watts. The experiment allocates those quantities among constituents. Density, heat, drag, breakup, broadband magnitude, detection and the background shower remain as they were.

Abundances must fit the remaining mixture. The largest permitted percentage for one metal is its current share plus Other material. Release preferences range from 0.5× to 6×. An invalid draft leaves the spectrum and inventory unchanged. Press Escape to revert or Enter to apply a correction.

## Follow sodium through an eight-way breakup

1. Pause playback. Press **M**, then select **Geminids → Use Chicago preset** and set the UTC start to **08:01:26** on December 14, 2026. Enable flights and choose **Thermal**, **3D reference** and breakup **Disabled**. Use seed 837294 and minimum mass 0.2 mg.
2. Choose **Restart observation**, open the activity panel beside playback and choose **Local entries → Inspect flight**. This arrival has a mass of 110.734 mg at 08:01:26.533 UTC.
3. Choose **Experiment → Breakup → Try 8 fragments at +1.15 s → Inspect trial emission peak**. You should see the trial peak of 2,915 W. **Enhanced** boosts the displayed light 40×. Choose **Zoom → + → Done** to narrow the graph around the playhead.
4. Choose **Fraction remaining** in the main graph, then press **E** and open **Composition**. On a phone, use **Evolution → Element graph → Fraction remaining → View** to expose the graph. For Empirical or Classical, choose **Use Thermal** before selecting an elemental graph. The model switch keeps the current UTC.
5. Leave **CI chondrite analogue** selected. With **Uniform**, each metal retains the same fraction of its own mass, so all three graph traces coincide. Choose **Na 4×**. This edit enables Spectral color with **Material composition** as the source. The orange sodium curve falls earlier. Switch back and forth while paused. The sky color changes while the physical power and time stay fixed.
6. Choose **Evolution** with **Na 4×** active. At the trial peak, about 39.92 µg of solid sodium remains. Select **Vapor** under **Time to 50%**. Half of the evaporated sodium entered the gas about 126.05 ms before the corresponding magnesium point. Switch to **Line light** and the difference becomes about 118.34 ms. Click a metal to jump there. These are half-integral times. They can differ from the instantaneous maxima.
7. Use **Emission peak** to return to the trial maximum. Change **Inspect** to **Original body**. It has stopped emitting but its earlier light still contributes about 92.84% of the visible exposure. Open **Mass balance**. The original body transferred about 41.69 µg of sodium. Choose **Fragments × 8**. Each piece inherited about 5.21 µg. Switch back to **Uniform** in Composition and check Evolution again. Each now inherits about 36.36 µg.
8. Choose **Entire event** and **Loop flight**. Try the line emission graph. Its jump at breakup comes from the larger total evaporating area. The release itself transfers solids without adding gas.

## Edit the mixture

**Mass at entry** always describes the original input to the active solution. A physical mass experiment changes the quantities in mg while preserving the configured fractions. The three numeric fields use mass percent. Commit a value with Enter or by leaving its field. **Other material** absorbs the difference automatically. Invalid edits leave the previous valid mixture in place and show the allowed range. The sliders use a quadratic scale for finer control over trace amounts. They only draw on the available balance. Decrease another constituent first if all material is allocated.

The **CI chondrite analogue** uses the [Orgueil meteorite mean](composition-physics.md). This is an illustrative starting point for a Geminid. The depleted and enriched variants multiply the initial sodium supply by 0.1 and 4 respectively, exchanging mass with Other. Changing the mixture preserves the release preferences.

**Release preference** is a relative multiplier from 0.5 to 6. Higher values favor earlier loss. Remaining material is fixed at 1×. **Uniform** sets all weights to one. **Na 4×** sets sodium to four and both other metals to one. These hypotheses are independent of the initial abundances. The simulation treats the body as well mixed. Each new track inherits the surviving composition and then evaporates independently.

## Read the measurements

- **At cursor** follows the graph playhead. **Solid** is the remaining inventory, **Vapor** is the cumulative mass evaporated and **Rate** is instantaneous release in mg/s. For a component, the starting point is its birth. For a whole event, the inventory includes residual solids of terminated branches.
- **Mass balance** compares entry or birth inventories with total gas and final solids. A splitting body passes its remaining solids to descendants. A terminal body retains its residuals. Masses in a representative group include the multiplicity once. In the continuous model, positive values smaller than 0.001 ng are shown below that display threshold.
- **Current light** and **Integrated light** compare the modeled, background-subtracted line groups. A missing Mg signal makes both ratios unavailable. A dark physical trial can still release mass.
- **Time to 50%** uses the total evaporated on that track or the full intrinsic line integral over the simulated history. Heights use the same times. Δh is the sodium altitude minus the magnesium altitude. No height comparison appears when overlapping groups make a single altitude ambiguous. An incomplete integration can only describe the computed interval.
- Select an **Elements** quantity in the main graph or in Evolution. **View** closes the drawer to expose the plot on small screens. The curves describe the selected history, and the physical model cards continue to show watts. Click the Na, Mg and Fe labels to hide individual curves. Clicking the last visible curve restores all. The log option omits nonpositive samples. A missing reference abundance leaves a gap in the fraction curve. A missing Mg signal leaves a gap in the ratios.

| Quantity           | Interpretation                                     |
| ------------------ | -------------------------------------------------- |
| Fraction remaining | Percent of each element’s own entry or birth mass  |
| Solid inventory    | Remaining mass in mg                               |
| Cumulative release | Vaporized mass in mg, excluding transferred solids |
| Release rate       | Elemental mass entering the gas per second         |
| Line emission      | Relative Na, Mg and Fe signals before the shutter  |
| Line ratios        | Na/Mg and Fe/Mg from simultaneous summed signals   |

## Compare against a fixed profile

In **Spectrum**, change **Source** between **Material composition** and **Spectral profile**. The [4A template](emission.md) uses directly specified ratios. The [material emission model](composition-light.md) uses instantaneous release and assumed yields. The two sources share the line slider and optional speed fade. With a material source, **Line limit** is a ceiling. The actual share usually falls below it. Choosing zero for the limit gives neutral broadband light. Disabling all tracked elements does the same. Setting physical luminous efficiency to zero removes the light completely.

Browsing the three emission tabs leaves the source, color mode, graph and playhead unchanged. Selecting an element graph only changes the plot. Edits to abundance or release preferences enable material color without changing the graph. Selecting one component changes the measurements and the graph while the scene continues rendering all siblings. Edits to the mixture affect the whole event. Closing the drawer keeps those edits. **Reset** in Emission clears local composition and spectral overrides without discarding the physical experiment. After switching entries or leaving inspection, use [Restore last experiment](inspection.md#restore-last-experiment) to return to the edited meteor.

See [physics and conservation](composition-physics.md), [light conversion](composition-light.md) and [observational constraints and validation](composition-validation.md). Run `npm run bench:composition` for the offline comparison, or `npm run test:e2e -- e2e/composition.spec.ts --workers=1` for browser checks.
