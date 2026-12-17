// Preserve the original fictional hemisphere and its illustrative optics.
attribute vec2 photometry;
uniform float pixelScale;
varying vec3 tint;
varying float power;
varying float radius;
void main() {
  power = photometry.x;
  tint = mix(vec3(0.60, 0.72, 1.0), vec3(1.0, 0.77, 0.60), photometry.y);
  tint += vec3(0.08, 0.1, 0.15);
  tint *= smoothstep(0.01, 0.19, position.y);
  radius = 2.0 + 12.0 * pow(power, 3.0);
  gl_PointSize = pixelScale * 2.0 * radius;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
