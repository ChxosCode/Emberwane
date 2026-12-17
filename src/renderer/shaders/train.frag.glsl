uniform vec3 weight;
varying vec2 offsetPx;
varying float lengthPx;
varying vec3 alongSigma;
varying vec3 acrossSigma;
varying vec3 shear;
varying vec4 light;
#ifdef BYTE_TRAIN
  layout(location = 1) out highp vec4 faint;
#endif

void main() {
  vec3 x = offsetPx.x - shear * offsetPx.y;
  vec3 dx = max(vec3(0.), abs(x) - 0.5 * lengthPx) / alongSigma;
  vec3 dy = offsetPx.y / acrossSigma;
  vec3 d2 = dx*dx + dy*dy;
  vec3 coeff = weight * (1.0 - smoothstep(vec3(17.01), vec3(20.25), d2));
  float density = 0.;
  for (int i = 0; i < 3; ++i) {
    if (coeff[i] > 0.) {
      density += coeff[i] * sweptGaussian(vec2(x[i], offsetPx.y), lengthPx,
                                        vec2(alongSigma[i], acrossSigma[i]));
    }
  }
  if (density <= 0.) discard;
  gl_FragColor = light * density;
  #ifdef BYTE_TRAIN
    // Accumulate weak contributions in a second, more sensitive range.
    faint = gl_FragColor * 32.;
  #endif
}
