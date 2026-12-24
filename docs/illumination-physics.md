# Atmospheric light from a finite meteor

The [scattering model](../src/simulation/illumination/scattering.ts) estimates **added sky luminance in cd/m²** in a specified direction. It accepts [physical emitters](illumination-source.md) in observer-relative east, north and up coordinates. Each carries V-equivalent illuminance at 100 km, already weighted by branch multiplicity and any exposure time integration. The source position and light remain available even when the meteor is outside the camera or hidden by a ridge.

A given patch of sky can receive light from many such sources. Scattering is linear in source illuminance, so the model sums their contributions. It never uses the direct light that has already traversed the atmosphere to the eye as the input to a second atmospheric transfer.

## Two paths through the air

For a unit line of sight **ω**, the integration point **P** is at **sω** km from the observer. Let **S** be the meteor position, **d** the distance from **S** to **P**, and **c** the cosine of the scattering angle. Forward scattering corresponds to c = 1. With E₁₀₀ in lux, a path increment ds in km contributes

```text
d = |S − P|
c = (S · ω − s) / d
dL = E₁₀₀ (100/d)² T(S,P) [βₘ pₘ(c) + βₐ pₐ(c)] T(P,observer) ds
```

Transmission T on each leg is the exponential of minus the integrated extinction coefficient. The two paths have different lengths and cross different density profiles. The phase functions p are in inverse steradians. The scattering coefficients β are in inverse km. The inverse square applies once, from the emitter to the volume element. Radiance from that element already accounts for its apparent solid angle.

The observer sits at radius R = 6,371 km plus nonnegative site elevation. All viewing rays at or above horizontal ascend monotonically in this spherical approximation. The integral stops at 30 km above the observer, which includes about 97.6% of the vertical molecular column and essentially all of the default aerosol column. Extinction on the source leg continues to the actual meteor. The 30 km cutoff limits the broad illumination model to the lower atmosphere. In particular, it omits a potentially important near-source contribution along rays very close to the head.

When the source leg dips below its endpoints, test its minimum radius against solid Earth. If the minimum lies outside the finite segment, only the endpoints matter. This allows a source below the local horizon to illuminate higher air while its low-angle paths are blocked. The [direct beam](flight-rendering.md) retains Emberwane's original ellipsoidal visibility and full-column air mass. Small differences near the horizon are possible. The foreground alpha mask clips the view of the resulting sky. The panorama has no distance information for testing terrain shadows on the path from **S** to **P**.

In an unusually low experiment the meteor can enter the scattering layer itself. A point emitter would give a singular inverse square on a coincident ray. Within 10 km of the emitter, the denominator distance in the inverse square and phase cosine becomes √(d² + 9 (1 − d²/100)²) km. The optical depth still uses the physical chord. This smooth limit on the unresolved inner region is a numerical assumption. It does not represent a measured emitting radius.

## Atmospheric assumptions

The [site conditions](optics.md) specify extinction k in V magnitudes per air mass. The total zenith optical depth above the site is 0.4 ln(10) k. At the default k = 0.20, 45.7% of that depth goes to aerosols and the rest to the effective molecular component. [New observations](clear-sky.md) derive the starting split from local clarity. Original skies keep 45.7% across clarity changes. Changing the share redistributes a fixed total. Changing site height adjusts geometry without applying another density correction to this local k.

For a constituent with optical depth τ and scale height H, its extinction coefficient at height h relative to the observer is (τ/H) exp(−h/H). Molecules have an 8 km scale height and scatter all extinguished light. Aerosols default to 1.2 km and scatter 90% of extinguished light. The remaining 10% represents absorption. These profiles and fractions are illustrative clear-air settings.

The angular laws follow the Rayleigh and aerosol phase functions in [Bruneton's atmospheric scattering reference](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html). We evaluate them using each finite source's local incident direction.

```text
pₘ(c) = 3 (1 + c²) / (16 π)
pₐ(c) = pₘ(c) · 2 (1 − g²) / [(2 + g²) (1 + g² − 2gc)^(3/2)]
```

Both integrate to one over the sphere. Increasing the aerosol directionality parameter g from its default 0.7 concentrates the response toward the source. The same broadband transfer applies to each signed linear RGB component. The independent luminance channel carries the physical estimate. Color is illustrative. The model excludes wavelength-resolved transport, multiple scattering, refraction, cloud structure, ground reflection, light travel delays and human adaptation.

## Numerical reference and interactive evaluation

- **Reference probe.** `referenceScatter` integrates each source on 72 Gauss–Legendre points along the viewing ray. Every sample independently integrates extinction over both finite chords with 48-point Gauss–Legendre quadrature and exact spherical heights. Squaring the normalized parameter on the viewing ray concentrates samples near the observer.
- **Interactive probe.** `fastScatter` uses 18 viewing samples per emitter. It approximates each chord depth by differencing outward columns at its endpoints. For a path crossing a tangent, add the two half-paths measured from the tangent. Both probe functions operate directly on physical light independent of display gain.
- **Column lookup.** Along a ray starting at height h with outward direction cosine μ, approximate height at distance x by h + μx + x²/(2R). This keeps the dominant curvature term near grazing incidence. Substituting u = (μ + √(H/R)) x/H and t = μ/(μ + √(H/R)) leaves a dimensionless integral of exp(−tu − (1−t)²u²/2). Cache its integral over 0 ≤ u ≤ 40 at 129 evenly spaced t values. Multiply the interpolated result by τ exp(−h/H)/(μ + √(H/R)) to recover optical depth.
- **[Rendering grid](../src/simulation/illumination/field.ts).** At 73 elevations, cache the viewing path samples until atmospheric conditions change. Rotational symmetry about the zenith lets each emitter use 21 azimuth offsets from 0° to 180°, concentrated toward forward scattering. Cubic interpolation fills both sides of each row. Negative luminance from interpolation overshoot is clipped. A 144 × 73 float grid wraps at north. The normalized row coordinate is √(elevation / 90°). The field stores RGB and cd/m² separately, with inspection gain supplied as metadata. The returned buffer is reused on the next call.
- **Rendering cost.** For the grid only, nearby temporal and fragment samples share a cluster if they fall within 3% of the first member's range, capped at 4 km. Keep their summed flux, flux-weighted position and flux-weighted color. Each event forms its own clusters. Nearby meteors retain their distinct positions and spectra even when both lie within the same radius. Accumulate every cluster in the same signed RGB and luminance grid in scheduled order. The renderer borrows one field until the next physics sample. The camera has no role in this grouping.

Run `npm test -- src/simulation/illumination/scattering.test.ts src/simulation/illumination/field.test.ts`. One test uses an overhead source with an analytic combined optical depth. A separate set compares the probe and bilinear grid with the numerical reference at 1,152 sampled directions and atmospheric configurations. The tests require under 1% relative error for the fast probe and under 5% for the grid on these cases, including a low 3° source. The tests also cover Earth shadow, linearity, signed color, clustered exposures, replay, north and zenith.

These numerical comparisons hold the atmospheric assumptions fixed. They cannot establish the accuracy of the assumed visual conversion or atmospheric profiles. Very distant, grazing and below-horizon sources can produce steep gradients in extremely faint regions. In particular, thin aerosol layers can cause relative errors beyond those tolerances in deep shadow. Physical measurements from the two probes and the sampled image should be interpreted accordingly.
