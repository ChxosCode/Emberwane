varying vec3 ray;
uniform sampler2D backdrop;

void main() {
  vec4 base = texelFetch(backdrop, ivec2(gl_FragCoord.xy), 0);
  vec3 d = normalize(ray);
#ifdef AURORA
  if (d.y > 0.0) {
    vec3 light = auroralLight(d, skyAt(d).r);
    // The clear sky sets the display exposure. Transmit the visual emission
    // once. The directional contrast field already includes this loss.
    if (auroraWeights.x + auroraWeights.y > 0.) light *= exp2(-1.32877124*lossAt(d.y));
    vec3 sky = sRGBTransferEOTF(base).rgb;
    base = sRGBTransferOETF(vec4(1.0 - (1.0 - sky) * exp(-light), 1.0));
  }
  if (flashScale <= 0.0) {
    gl_FragColor = base;
    return;
  }
#endif
  vec4 flash = flashAt(d);
  if (flash.a <= 0.0 || d.y < 0.0) {
    gl_FragColor = base;
    return;
  }
  float stops = flashStops(auroraMagnitude(d,skyAt(d).r), flash.a);
  // Preserve luminance while pulling signed colors toward neutral. This
  // is a broadband scattering model, so keep the color contribution mild.
  vec3 tint = flash.rgb / flash.a;
  float lo = min(min(tint.r, tint.g), tint.b);
  tint = mix(vec3(1.0), tint, 0.65 / max(1.0, 1.0 - lo));
  // The cached sky and stars are display values. Apply a bounded response
  // to the light increase in linear display space. This raises the sky
  // floor under the stars while preserving saturated cores and disk detail.
  vec3 remaining = exp2(-0.021 * stops * tint);
  vec3 linear = sRGBTransferEOTF(base).rgb;
  gl_FragColor = sRGBTransferOETF(vec4(1.0 - (1.0 - linear) * remaining, 1.0));
}
