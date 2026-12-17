# Imaging a persistent train

The [train renderer](../src/renderer/trains.ts) draws one selected flight's [atmospheric deposits](train-physics.md). Each redraw starts from their positions at the requested UTC. Turning around, rewinding or changing the wind never paints over a previous frame. The train can coexist with the moving heads and their [short exposure and wake](exposure.md), and remains visible after those sources expire.

The train uses an instantaneous sample. The virtual shutter, its tracking transform and wake control affect flight light only. The much slower deformation of the gas uses the current camera. Each sample already includes range, extinction and reddening. The renderer adds local sky contrast once and draws the foreground over the finished image.

## Where the light goes

Project both ends of each packet independently in the current view, including the inspector's off-center projection. Let the midpoint in camera coordinates be (X,Y,Z), with Z positive forward. Express the physical standard deviation σ in the same units. Let fₓ and fᵧ be focal lengths in drawing pixels, u = X/Z and v = Y/Z. Applying the perspective Jacobian to isotropic diffusion gives the following covariance in image pixels squared.

```text
Σ = (σ/Z)²  [ fₓ²(1+u²)   fₓ fᵧ u v  ]
            [ fₓ fᵧ u v   fᵧ²(1+v²)  ]
```

A circular cross section can look elliptical near the edge of a wide field. The renderer rotates Σ into the projected segment's axes. For each [optical lobe](appearance-rendering.md) it adds the lobe variance to both diagonal terms. [Train optics](../src/simulation/appearance/index.ts) uses the selected Refined width and envelope with 3.5% broad glare unless the user edited glare in this slot. Reference keeps its point sprites for heads and uses the original 0.72 px, 10% envelope, 3.5% glare lens for the spatially extended gas. Explicit edits resume on returning to Refined.

The [vertex shader](../src/renderer/shaders/train.vert.glsl) factors this covariance into a transverse Gaussian and a conditional longitudinal Gaussian. For along-track variance A, transverse variance B and covariance C, the conditional longitudinal variance is A − C²/B. Its center shifts by Cy/B at transverse offset y. The [fragment shader](../src/renderer/shaders/train.frag.glsl) evaluates the same [normalized Gaussian sweep](../src/renderer/shaders/gaussian.glsl) as the moving head with these adjusted widths and offset.

Each packet's integrated light spreads over its projected length and width. Doubling the width of a long resolved filament approximately halves its central surface brightness at fixed light and length. A nearly end-on packet spreads in two dimensions and approaches a spot. Crossings and overlapping fragment paths add. No line connects successive packets from different branches.

The approximation uses constant light per projected length within each short packet, one Jacobian at its midpoint and a smooth cutoff at 4.5 standard deviations. It skips rear-facing packets and those within 4.5 physical widths of the camera plane, where projection becomes singular. Viewport culling retains packets whose light can reach the image even if their center lies outside it.

## Surface brightness and display

The number of drawing pixels per steradian is fₓ fᵧ (1 + u² + v²)³ᐟ². Multiplying each normalized kernel by this local area converts light per pixel to light per steradian. A resolved patch therefore keeps approximately the same brightness through zoom, off-axis rotation and display-density changes. Narrow filaments can brighten as the optics resolve them.

The experiment divides this angular density by 2400² and applies the shared 3.8 presentation factor. The 2400 pixels per radian reference is a display choice. It gives a legible result in the [Chicago shear example](train-validation.md) without adapting exposure to the brightest packet as a train fades. Enhanced multiplies incoming light by 40 once. These relative levels cannot predict a detection in a specific instrument or by eye.

## WebGL 2 implementation

- One instanced draw submits the visible packets. A dedicated linear target allows a different sampling grid from the unresolved head. Fresh, thin trains use the full drawing buffer. Wide, magnified trains use power-of-two reductions up to 64× per axis, retaining at least four samples per smallest projected physical standard deviation whenever reduced. Widths and densities stay in full-resolution coordinates. The [compositor](../src/renderer/shaders/light.frag.glsl) reconstructs this image with bilinear filtering.
- The normal path stores signed linear RGB and scalar light in RGBA16F. A common reversible multiplier limits loss of faint contributions to half-float precision. The compositor removes this multiplier, combines the train with available head and wake light and applies the display curve once. An empty train requires no extra draw or texture allocation.
- Without floating-point attachments, one pass writes two RGBA8 attachments at a 32× sensitivity ratio. The estimated peak helps fit their storage range. The compositor switches each channel to the lower sensitivity near saturation, removes the storage gain and suppresses unreliable edge chroma. Heads use the existing direct fallback. Unsigned clipping, quantization of weak contributions and separate display responses can change the appearance of faint edges and overlapping lights.

Run `npm test -- src/renderer/trains.test.ts src/renderer/optics.test.ts` for projection and finite-difference covariance checks, optical normalization, zoom and width scaling, post-flight redraws, simultaneous head and train light, both storage paths and dismissal.
