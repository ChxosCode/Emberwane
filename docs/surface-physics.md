# Light received by a matte surface

The [reference surface](../src/simulation/surfaces/lighting.ts) is a small plane at the observing site. Its orientation, sky exposure and diffuse reflectance are specified independently of the landscape image. A turn of the camera leaves the plane fixed. The [landscape shader](../src/renderer/shaders/landscape.glsl) uses the same illumination and estimates surface orientations and materials from the panorama. Pixel brightness cannot be inverted to recover measured local illuminance.

## Orientation and direct light

Vectors have east, north and up components. Tilt β measures the slope from horizontal, with 0° for level ground and 90° for a wall. Facing A measures the outward normal's azimuth east of north. All directions point _toward_ the source.

```text
n = (sin β sin A, sin β cos A, cos β)
E_direct = Σ E_perpendicular,i max(0, n · dᵢ)
```

The [source sampler](../src/simulation/illumination/source.ts) optionally emits a beam for each illuminated branch at each quadrature instant. E_perpendicular is in lux, including [visual conversion, group weight, exposure, distance and transmission](illumination-source.md) exactly once. Direct beams use the chromatic part of the [existing atmospheric reddening](emission-rendering.md), keeping signed linear RGB and photopic illuminance separate. Motion tracking, enhanced gain, synthetic wakes, post-flight trains and camera clipping do not contribute energy. At zero extinction the direct beam survives while the scattered contribution vanishes.

Earth occultation and the geometric horizon eliminate direct beams. The panorama's obstruction flag stays on each remaining beam. The reference plane excludes those blocked directions. That flag describes the view from the observer and cannot imply a shadow on a distant mountain. **Incidence** is the angle from the plane normal to the centroid direction, weighting all locally visible beams by their perpendicular illuminance. It is undefined if their resultant vanishes. The plane receives each beam independently. A beam arriving on the reverse side contributes zero and cannot cancel a beam on the front.

## Diffuse light from the sky

For each visible sky direction ω the [4E model](illumination-physics.md) supplies the additional luminance L(ω) in cd/m² before any inspection gain. Integrating over incoming solid angle converts this to surface illuminance in lux. The [radiometric integral](https://pbr-book.org/4ed/Radiometry%2C_Spectra%2C_and_Color/Working_with_Radiometric_Integrals) has the same form for photometric quantities.

```text
E_sky = skyExposure × ∫ upper sky L(ω) max(0, n · ω) dΩ
```

Sky exposure ranges from zero to one and describes the fraction of diffuse sky light reaching the plane. A sheltered plane can still receive the direct beam. The diffuse calculation assumes no reflected light from the lower hemisphere, no detailed canopy geometry and no terrain-to-terrain bounces. The sky exposure factor stands in for directional obstruction. It applies to both the ordinary sky and the scattered flash.

The numerical reference `integrateSky` uses the true clamped cosine at every [angular grid](../src/simulation/illumination/field.ts) node. In radians, elevation at row j is (π/2) × (j / (height − 1))². Let z be its sine. Since dΩ = d(azimuth) dz, each node takes half of each adjacent z interval times the azimuth spacing. Endpoint rows have only one adjacent interval. These weights sum to 2π. A uniform upper sky of luminance L over black ground gives π L (1 + cos β) / 2 lux before obstruction.

## 18 coefficients for the sky

The [fast projection](../src/simulation/surfaces/harmonics.ts) follows the cosine convolution in [Ramamoorthi and Hanrahan, 2001](https://graphics.stanford.edu/papers/envmap/envmap.pdf). Project the positive cosine into Legendre polynomials Pₗ through fourth degree.

```text
K(t) ≈ 1/4 + t/2 + (5/16) P₂(t) − (3/32) P₄(t)
P₂(t) = (3t² − 1)/2
P₄(t) = (35t⁴ − 30t² + 3)/8
```

The third-degree coefficient vanishes. Factoring Pₗ(n · ω) with real spherical harmonics leaves 1 + 3 + 5 + 9 = 18 terms. For each elevation ring, sum nine azimuthal moments, a constant and sine/cosine pairs of orders 1 through 4. Combining those moments with the latitude factors and solid angle weights gives 18 interleaved RGBA coefficients. Normalization and the cosine weights are folded into the projection. The fourth channel carries illuminance independently of color. Each projection returns a new 288-byte float buffer even when the input sky texture has reused a previous frame's storage.

The CPU and shader evaluate matching polynomials of the ENU normal. They suppress any reconstructed lobe with a negative scalar illuminance. Signed color contributions survive summation. This approximation is suitable for the smooth diffuse field. Very directional illumination near a grazing angle can produce larger relative error. Direct beams stay separate from the harmonic projection so the front-facing cutoff is preserved.

## Background and reflection

The [existing sky model](optics.md) includes natural light, light pollution, twilight and scattered sunlight and moonlight. Its directional V magnitudes are converted to linear luminance before projection on a 72 × 37 grid. The surface model caches the projection for the current immutable environment. It rechecks direct disk visibility against the local terrain each time it produces a lighting sample. The direct Sun and Moon use their geometric center directions and the same transmission law as direct meteor light. The corresponding sky settings disable both the disk contribution and that body's sky light.

The adopted solar magnitude is −26.74 at one astronomical unit, adjusted for the distance to the Sun. The lunar estimate uses the phase dependence in the project's Astronomy Engine library (`MoonMagnitude`) with the observer's lunar distance d in km, phase angle α in radians and the Earth–Sun distance R in AU as an approximation to the lunar heliocentric distance.

```text
m_Moon = −12.717 + 1.49 α + 0.0431 α⁴ + 5 log₁₀(R d / 385000.6)
```

Both are estimates. The model treats each disk as a point, omits eclipses and omits separate beams from individual catalog stars. These choices especially limit predictions near the horizon. A surface receives diffuse background scaled by sky exposure, then the visible disk beams projected onto that surface. The panorama has a separate horizontal reference for its display response.

The [matte reflection law](https://pbr-book.org/4ed/Reflection_Models/Diffuse_Reflection) uses diffuse reflectance ρ between zero and one. There is no view-dependent highlight.

```text
E_added = E_direct + E_sky
E_total = E_background + E_added
L_added = ρ E_added / π
L_total = ρ E_total / π
```

The [material presets](../src/simulation/surfaces/materials.ts) are illustrative assumptions. Changing reflectance scales reflected luminance while leaving incident light unchanged. The material's relative RGB tint multiplies the received RGB before renormalization to L_added. A degenerate chromatic mixture falls back to neutral at that luminance. This preserves the scalar V estimate. The approximation cannot infer a wavelength-dependent material spectrum from a photograph or predict dark-adapted color perception.

## Checks

Run `npm test -- src/simulation/surfaces src/simulation/illumination/source.test.ts`. The harmonic tests compare uniform and zenith-weighted skies with analytic solutions, test the polynomial factorization against individual incident directions and compare a simulated fireball field with numerical integration. Receiver checks cover visible disks, occlusion, transparent air, exposure integration across branches, material response, angular wrap, exact replay and changes to display settings.
