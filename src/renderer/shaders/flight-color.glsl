// The existing scalar response is a display value. For a unit-Y linear
// spectrum it sets the neutral gray point. Fit signed color differences
// around that point with a single scale, preserving relative luminance.
vec3 displayColor(vec3 tint, float gray) {
  float hi = max(max(tint.r, tint.g), tint.b);
  float lo = min(min(tint.r, tint.g), tint.b);
  // Classic tints are already bounded display multipliers. A spectral
  // color at Y=1 can satisfy this condition only if it is neutral.
  if (hi <= 1.0 && lo >= 0.0) return gray * tint;
  if (gray >= 1.0) return vec3(1.0);
  float y = gray <= 0.04045 ? gray / 12.92 : pow((gray + 0.055) / 1.055, 2.4);
  float chroma = 1.0 / max(1.0, 1.0 - lo);
  if (hi > 1.0) chroma = min(chroma, (1.0 - y) / max(y * (hi - 1.0), 1e-12));
  vec3 rgb = clamp(y * mix(vec3(1.0), tint, chroma), 0.0, 1.0);
  return mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055,
             greaterThan(rgb, vec3(0.0031308)));
}
