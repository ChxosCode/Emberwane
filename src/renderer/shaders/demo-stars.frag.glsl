varying vec3 tint;
varying float power;
varying float radius;

void main() {
  vec2 p = (gl_PointCoord * 2.0 - 1.0) * radius;
  float r2 = dot(p, p);
  float r = sqrt(r2);
  float core = exp(-r2 / (0.37 + 0.58 * power * power));
  float bloom = 0.18 * exp(-r * 0.32);
  float spikes = 0.38 * exp(-min(abs(p.x), abs(p.y)) * 2.4 - r * 0.37);
  float flux = power * (core * 1.48 + (bloom + spikes) * pow(power, 9.0));
  gl_FragColor = vec4(tint * flux, 1.0);
}
