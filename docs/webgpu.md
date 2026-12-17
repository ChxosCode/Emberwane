# Rendering decision

Keep Three.js `WebGLRenderer` and GLSL for the prototype. Three.js [recommends this renderer for WebGL 2](https://threejs.org/manual/pages/webgpurenderer#state-of-webglrenderer). The current scene gives us a baseline for measuring the cost of future effects.

WebGPU is worth testing on the Apple silicon MacBook Air when persistent trains or dense fragmentation become expensive. [WebKit introduced WebGPU in Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/#webgpu). Its closer fit to Metal and support for compute shaders make it a candidate for animating many visual particles. Keep event generation and trajectory sampling in TypeScript so a rewind reproduces the same events across renderers.

## How to evaluate a switch

1. Port one representative effect to a node material using Three.js Shading Language (TSL). [Three.js documents the migration](https://threejs.org/manual/pages/webgpurenderer#migration) from GLSL `ShaderMaterial`, which `WebGPURenderer` cannot run directly. TSL can target both WGSL and GLSL.
2. Initialize the candidate renderer asynchronously. Confirm which backend actually runs. [WebGPU requires a secure context and adapter selection can fail](https://www.w3.org/TR/webgpu/#gpu-interface). Exercise the [WebGL 2 fallback](https://threejs.org/manual/pages/webgpurenderer) explicitly with `forceWebGL`.
3. Replay identical seeds, times, camera paths and pixel counts in Safari and Chromium on the Air. Compare first-frame latency, sustained frame times including the slowest frames, energy use on battery and screenshots after seeking. Include quiet skies and bursts.

Switch only if measured performance or a needed effect justifies the port, replay remains stable, and the fallback preserves a usable sky.
