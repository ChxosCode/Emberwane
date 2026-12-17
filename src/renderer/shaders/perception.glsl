// The catalog uses its own magnitude-dependent response. Apply this
// qualitative transfer only to extended, predominantly dim features.
uniform float faintGain;

vec3 perceivedDiffuse(vec3 color) {
  float peak = max(color.r, max(color.g, color.b));
  return color * mix(faintGain, 1.0, smoothstep(0.15, 0.55, peak));
}
