uniform sampler2D accumulated;
uniform sampler2D trainMap;
#ifdef BYTE_TRAIN
  uniform sampler2D trainFaint;
#endif
uniform vec2 resolution;
uniform bool hasMeteor;
uniform float trainFactor;
uniform float faintGain;
uniform float detectorScale;
uniform bool refined;
void main() {
  // One display response after adding the light from all exposure samples.
  // A very bright, nearly stationary fireball can saturate a half-float
  // channel. Keep the tint calculation finite even on overexposed pixels.
  vec4 energy = vec4(0.);
  if (hasMeteor) {
    energy = clamp(texelFetch(accumulated, ivec2(gl_FragCoord.xy), 0), -65504.0, 65504.0);
  }
  if (trainFactor > 0.) {
    vec4 train = texture2D(trainMap, gl_FragCoord.xy / resolution);
    #ifdef BYTE_TRAIN
      // Fall back to the lower gain as each channel approaches saturation.
      vec4 faint = texture2D(trainFaint, gl_FragCoord.xy / resolution);
      train = mix(faint / 32., max(faint / 32., train), smoothstep(vec4(.6), vec4(.97), faint));
      // One quantization step of stray chroma divided by an almost zero
      // interpolated alpha would otherwise leave colored edge speckles.
      train.rgb = mix(vec3(train.a), train.rgb, smoothstep(0., 4. / (255. * 32.), train.a));
    #endif
    // Qualitative display loss only. Neither the head nor the emitted
    // train field participates in the adaptation history via this gain.
    energy += clamp(train, -65504.0, 65504.0) * (trainFactor / detectorScale) * faintGain;
  }
  if (energy.a <= 0.0) discard;
  float gray = 1.48 * displayPower(energy.a * detectorScale);
  vec3 tint = energy.rgb / energy.a;
  if (refined) {
    // Subdued color in the dimmest parts of the profile. Saturation near
    // white is limited by the available sRGB gamut in displayColor.
    tint = mix(vec3(1.0), tint, 0.22 + 0.78 * smoothstep(0.015, 0.36, gray));
  }
  gl_FragColor = vec4(displayColor(tint, gray), 1.0);
}
