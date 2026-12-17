attribute vec3 energy;
attribute vec4 emission;
attribute vec3 sourceRay;
uniform float pixelScale;
varying vec3 light;
varying vec4 tint;
varying float radius;

void main() {
  vec3 d = normalize(sourceRay);
  // Gray extinction is already in the CPU exposure weights.
  light = energy * contrastGain(sceneMagnitude(d));
  // Spectral RGB already includes relative color loss at the sampled ray.
  tint = emission.w > 0.0 ? emission : vec4(redden(lossAt(d.y)), 0.0);
  float strength = clamp(log2(1.0 + light.z * 2.0) / 3.0, 0.0, 2.5);
  radius = 5.0 + 12.0 * strength;
  gl_PointSize = 2.0 * pixelScale * radius;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
