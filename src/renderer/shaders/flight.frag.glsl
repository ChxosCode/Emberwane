varying vec3 light;
varying vec4 tint;
varying float radius;

void main() {
  vec2 p = (gl_PointCoord - 0.5) * (2.0 * radius);
  float d2 = dot(p, p);
  float strength = (radius - 5.0) / 12.0;
  float headWidth = 0.76 + 0.26 * strength;
  float core = exp(-d2 / (headWidth * headWidth));
  float wake = exp(-d2 / 1.25);
  float glare = 0.006 * min(strength, 1.0) * exp(-9.0 * d2 / (radius * radius));
  float tail = light.y * wake + light.x * glare;
  float total = light.x * core + tail;
  vec3 energy = tint.w > 0.0 ? tint.rgb * total :
    tint.rgb * (vec3(1.0, 0.99, 0.97) * light.x * core + vec3(1.0, 0.81, 0.58) * tail);
  #ifdef DIRECT_LIGHT
    // 8-bit fallback. Each sample uses its share of the source response.
    float weight = displayPower(light.z) / max(light.z, 1e-12);
    vec3 outputLight = tint.w > 0.0 ?
      displayColor(tint.rgb, 1.48 * total * weight) :
      1.48 * energy * weight;
    gl_FragColor = vec4(outputLight, 1.0);
  #else
    gl_FragColor = vec4(energy, total);
  #endif
}
