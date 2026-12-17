# A fixed-gaze response to one meteor

This is a sensitivity experiment for a selected whole Thermal flight or temporary thermal trial. It is not a prediction of anyone's vision. Emberwane measures the modeled stimulus in physical units and applies an adjustable, illustrative response to that stimulus. No measured meteor-specific curve establishes the response strength or time constants.

## What reaches the observer

The [sampler](../src/simulation/perception/stimulus.ts) evaluates the physical solution at fractional UTC with an instantaneous exposure. All active fragments and grain groups retain their existing multiplicity and ownership rules. The [camera-to-V approximation](illumination-source.md), extinction and [angular distribution of scattered light](illumination-physics.md) remain in force. No input comes from display pixels, telescope magnification, synthetic wake, shutter duration, temporal tracking, Enhanced, Inspect gain or the relative persistent train.

A stationary, open receiving plane at the eye has its normal **n** along the selected gaze. For each visible source with direct normal illuminance E and incoming direction **d**, the beam contribution in lux is E max(0, **n** · **d**). Earth and foreground obstacles clip this term. A source behind the observer can still illuminate the sky. The scattered contribution in lux integrates the flash over the upper sky using the same positive-cosine weight. The [surface model](surface-physics.md) projects the field onto 18 harmonics. The [shared lookup](../src/simulation/surfaces/skyPath.ts) interpolates those coefficients along the physical path. The image panorama has no photometric calibration and supplies no reflected stimulus. The diffuse hemisphere assumes open sky, including in directions partly covered by trees.

The 52.5° reference reporting field does not truncate this plane's illumination. Define E₀ as the steady plane illuminance from sky and visible Sun and Moon, holding the background at the selected flight's peak conditions. With Eᵈ and Eˢ the time-dependent direct and scattered **additional** illuminances, the accumulated exposure is

```text
H(t) = ∫ (Eᵈ + Eˢ) dt      [lux seconds]
```

E₀ stays out of the integral, so the exposure stops increasing once the last source disappears. This is incident light on an ideal plane. No assumption about pupil area, retinal eccentricity or photopigment bleaching is implicit in H. A partial initial sensitivity loss represents an assumed prior state. No unobserved earlier meteor or screen exposure is fabricated.

## Immediate contrast

The directional calculation uses luminance in cd/m² separately from plane illuminance in lux. For the gaze direction the sampler integrates single scattering along the selected sight line, suppressing that term when the gaze ray is masked. A star elsewhere in the sky can have its own brightness and masking. The glare approximation for a point source starts with the classical Stiles–Holladay form, with θ in degrees:

```text
Lᵥ = 10 × E max(0, n · d) × w(θ) / max(1, θ²)
w(θ) = clamp((30 − θ) / 5, 0, 1)
```

Sum each visible beam independently before converting to a magnitude. [CIE's discussion of angular ranges](https://www.cie.co.at/publications/cie-collection-glare-2002) describes the restricted validity of the age-adjusted relation between 1° and 30°. The present proxy has no age correction. The 1° denominator clamp bounds the unresolved core. The taper from 25° to 30° avoids a hard cutoff at the outer boundary. Both are numerical assumptions. Glare at smaller or larger angles remains especially uncertain. This estimate is independent of the optics drawer's glow. It changes instantaneous contrast only and does not add a second copy of scattered energy to the exposure.

Let B be local background luminance, F the local atmospheric flash luminance, and C the existing [steady-background stellar limit function](optics.md), based on [Crumey (2014)](https://arxiv.org/pdf/1405.4209). The loss in magnitudes used by the threshold experiment is

```text
contrast loss   = max(0, C(B) − C(B + F + Lᵥ))
baseline limit  = environmental limit − k(X − 1)
contrast limit  = baseline limit − contrast loss
effective limit = contrast limit − Dfast − Dslow
```

The existing manual limit and sensitivity setting determine the baseline. The differential correction accounts for the one zenith air mass already included. The visibility margin subtracts the catalog V magnitude of the test star from the effective limit. A zero margin is a diagnostic threshold. The [statistical meteor observer](sightings.md) and its one seeded draw per meteor remain separate. Applying a steady-background model to a transient flash is an approximation.

## Recovery equation

Brief glare experiments indicate that recovery can depend on background brightness and duration of exposure. [Irikura, Toyofuku and Aoki (1999)](https://doi.org/10.1177/096032719903100204) studied acuity on backgrounds of 0.10 to 1 cd/m², much brighter than this dark-sky example. [Research on dark adaptation after bleaching](https://pubmed.ncbi.nlm.nih.gov/35612091/) concerns different stimuli and measurements. Neither study determines the coefficients below.

The [response model](../src/simulation/perception/recovery.ts) has two loss components Dᵢ in magnitudes. Each has a time constant τᵢ in seconds. The default fast and slow times are 1 s and 15 s. Under zero input each component falls to exp(−1) of its previous value in one time constant. The corresponding half-life is τᵢ ln 2.

```text
u(t) = strength × (Eᵈ + Eˢ) / (33 s × max(E₀, 0.000001 lx))
dDᵢ/dt = u(t) (Mᵢ − Dᵢ) − Dᵢ / τᵢ
Mfast = 5 (1 − slowShare) mag
Mslow = 5 slowShare mag
```

The default share 0.15 assigns 15% of both the initial loss and the 5 mag ceiling to the slow component. Initial loss is specified at the 120 km entry and held constant before it. From entry onward both components recover even while a stimulus can drive them upward. Successive pulses act on the remaining capacity of each component. Strength zero removes additional delayed response while any initial loss still decays. With initial loss and strength both zero there is no delayed effect. Glare is a separate toggle.

The 33 s normalization, background floor, saturation level, sharing rule and times are illustrative choices. The two components are empirical terms, not identified with specific rod, cone or pupil mechanisms. They do not model a physiological afterimage or color adaptation. A global sensitivity loss shared across stars is an approximation to spatially complex visual behavior.

## Reconstructing a UTC

The [history](../src/simulation/perception/history.ts) explicitly includes the physical flight bounds, intrinsic peak, branch peaks and instants on either side of a transfer. The usual maximum integration interval is 4 ms. Long paths get a coarser starting grid. Intervals with substantial midpoint curvature are halved up to seven levels. Short occultations or features between all probes can still be missed. Each knot stores the two cumulative doses and both sensitivity states. Between knots, a linear interpolation of each illuminance gives the interval mean u used to advance that part of the step. With constant u, set λ = u + 1/τᵢ and S = Mᵢ u/λ. The exact constant-drive solution is

```text
Dᵢ(t + Δt) = S + (Dᵢ(t) − S) exp(−λ Δt)
```

For a seek, binary search retrieves the preceding state. The remaining fractional interval is evaluated once. Instantaneous light and glare are sampled at the actual requested time. After the flight, the remaining state follows two exact decays with no additional knots. Repeated seeks and loops consume no previous frame state. Changing gaze defines a new history over the same physical event.

Peak incident light and maximum delayed loss are located separately from peak optical power. The strongest sampled interval receives additional refinement. Recovery is the earliest UTC at or after flight end with a residual at or below 0.05 mag. If the maximum never exceeds 0.05 mag, no crossing time is reported. If the loss already fell below that threshold during the flight, recovery is reported at flight end. This convention measures a residual threshold, not the return time of a particular star.

## Verification

Run `npm test -- src/simulation/perception/history.test.ts src/observer/surfacePlot.test.ts`. The tests check analytic constant illumination and decay, arbitrary seeks, exposure sums against independent 0.2 ms midpoint integration, final loss against fine Euler integration, fragment timing, clipping, zero response, relative thresholds, glare bounds and background changes. Comparisons to a finer time grid evaluate numerical behavior only. They cannot establish the accuracy of the chosen physiological response.
