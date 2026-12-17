uniform float intensity;
uniform float progress;
uniform float eventId;
varying vec2 point;
varying float lengthPx;
varying float startT;
varying float endT;

// Small, sparse flecks move apart as the head recedes.
float sparks(float t, float y) {
  float spread = 2.5 + t * 16.0;
  vec2 p = vec2((progress - t * 0.667) * 132.0, y / spread);
  vec2 cell = floor(p) + eventId;
  vec3 seed = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
  seed += dot(seed, seed.yzx + 33.33);
  vec3 random = fract((seed.xxy + seed.yzz) * seed.zyx);
  vec2 local = (fract(p) - random.xy) * vec2(5.0, spread);
  float falloff = exp(-abs(p.y) * 0.64 - 1.1 * dot(local, local));
  return step(0.68, random.z) * falloff * (1.0 - t);
}

void main() {
  float t = mix(startT, endT, clamp(point.x / lengthPx, 0.0, 1.0));
  float fade = 1.0 - t;
  float y = abs(point.y);
  float width = 0.33 + intensity * fade * fade * 1.24;
  float r = length(vec2(min(0.0, point.x) * 0.35, y));
  float core = exp(-r * r / (width * width)) * sqrt(fade);
  float glow = exp(-r * 0.29) * fade * fade;
  float head = startT > 0.0 ? 0.0 : exp(-length(point) * 0.087);
  vec3 white = vec3(1.0, 0.96, 0.89);
  vec3 amber = vec3(1.0, 0.38, 0.095);
  vec3 color = white * (1.9 * core + head * 0.38 * intensity);
  color += amber * intensity * (0.98 * glow + 0.61 * head);
  if (point.x > 0.0) {
    color += vec3(1.0, 0.58, 0.24) * sparks(t, point.y) * intensity * 3.3;
  }
  gl_FragColor = vec4(color * intensity, 1.0);
}
