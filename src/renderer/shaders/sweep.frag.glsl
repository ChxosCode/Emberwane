uniform vec3 sigma;
uniform vec3 weight;
uniform float detectorScale;
varying vec2 offsetPx;
varying float lengthPx;
varying vec3 light;
varying vec4 tint;

float sweep(float s) {
  return sweptGaussian(offsetPx, lengthPx, vec2(s));
}

void main() {
  vec2 nearest = vec2(max(0.0, abs(offsetPx.x) - 0.5 * lengthPx), offsetPx.y);
  float d2 = dot(nearest, nearest);
  // Feather the last part of each finite support. Very large gains would
  // otherwise reveal the rectangular geometry's corners around a fireball.
  vec3 limit = 4.5 * sigma;
  vec3 coeff = weight * (1.0 - smoothstep(0.84 * limit * limit, limit * limit, vec3(d2)));
  // Linear spreading commutes with superposition. Allocate real energy to
  // broad wings even on a very faint ray. The shared response after addition
  // makes the wings visible only where enough light has accumulated.
  float halo = coeff.z > 0.0 ? coeff.z * sweep(sigma.z) : 0.0;
  float shell = coeff.y > 0.0 ? coeff.y * sweep(sigma.y) : 0.0;
  float core = coeff.x > 0.0 ? coeff.x * sweep(sigma.x) : 0.0;
  float density = core + shell + halo;
  float total = density * (light.x + light.y);
  if (total <= 0.0) discard;
  vec3 rgb = tint.rgb * total;
  if (tint.w == 0.0) {
    vec3 head = vec3(1.0, 0.99, 0.97) * (core + shell);
    vec3 warm = vec3(1.0, 0.81, 0.58);
    rgb = tint.rgb * (light.x * head + warm * (light.y * density + light.x * halo));
  }
  #ifdef DIRECT_LIGHT
    // No floating-point accumulation. Apply the source's display response
    // to its fractional detector samples before blending into the canvas.
    float level = 1.48 * detectorScale * total * displayPower(light.z) / max(light.z, 1.e-12);
    gl_FragColor = vec4(displayColor(rgb / total,level), 1.0);
  #else
    gl_FragColor = vec4(rgb,total);
  #endif
}
