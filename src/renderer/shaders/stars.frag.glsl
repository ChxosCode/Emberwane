varying vec2 centerPx;
varying vec3 starColor;
varying vec3 energy;
varying vec3 spread;

// Integrate each normalized Gaussian over a pixel. Subtract tail
// probabilities on one side of the center and use symmetry across it.
float pixelMass(float d, float sigma) {
  float nearEdge = (d - .5) / sigma;
  float lo = tail(nearEdge);
  float hi = tail((d + .5) / sigma);
  return max(0.0,(nearEdge < 0.0 ? 1.0-lo : lo) - hi);
}
float integral(vec2 p, float sigma) {
  return pixelMass(p.x,sigma)*pixelMass(p.y,sigma);
}
void main() {
  vec2 p = abs(gl_FragCoord.xy - centerPx);
  float amount = energy.x*integral(p,spread.x);
  if (energy.y > 0.0) amount += energy.y*integral(p,spread.y);
  if (energy.z > 0.0) amount += energy.z*integral(p,spread.z);
  gl_FragColor = vec4(amount*starColor,1.0);
}
