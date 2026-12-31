varying vec3 ray;
uniform bool mapMode;
uniform bool openSky;
uniform vec2 airRange;
uniform vec3 groundLight;
uniform vec2 bandBounds;
uniform vec4 prairieWind;
uniform vec3 sun;
uniform vec3 moon;
uniform float moonPhase;
uniform float moonRadius;
#ifndef CLOUD_RECEIVER
uniform float eclipseLight;
#endif
uniform float artificialLight;
#ifdef CLOUD_COMPARISON
uniform vec2 imageSize;
uniform ivec2 modes;
uniform float divider, groundShade;
#endif

// A displaced inspection viewport can expose steep downward rays when
// the controls fold away. Roll off the final, ground-only portion smoothly.
// The derivative at the join is one, no sky-facing texel ever moves.
float groundExtension(float v, float margin) {
  float excess = max(0.0, margin - v);
  return max(0.0, v - margin) + margin * margin / (margin + excess);
}

// Project a traveling breeze onto the local ground plane, measured in eye
// heights. World-space positions stay continuous at the panorama's join.
vec2 grassOffset(vec3 d, float span) {
  vec2 ground = d.xz / -d.y;
  vec3 waves = sin(vec3(dot(ground, vec2(2.7, 1.3)),
                        dot(ground, vec2(0.6, -1.5)),
                        dot(ground, vec2(8.6, 2.7))) - prairieWind.xyz);
  vec2 breeze = vec2(0.91, 0.41) * (0.67 * waves.x + 0.17 * waves.z)
              + vec2(-0.41, 0.91) * (0.16 * waves.y);
  // Resolve lateral and depth motion in the observer's tangent frame.
  // The far grass stays rooted. The near tips bend up to 0.20 degrees.
  vec2 forward = d.xz / max(length(d.xz), 0.001);
  vec2 right = vec2(-forward.y, forward.x);
  float amplitude = 0.20 * prairieWind.w * smoothstep(0.1391731, 0.4067366, -d.y);
  return amplitude * vec2(dot(right, breeze) / 360.0,
                          dot(forward, breeze) * d.y / span);
}

void main() {
  vec3 d = normalize(ray);
  // Match the observer's clear horizon exactly. Leave all atmospheric and
  // celestial lighting above it intact, even for a partially set object.
  if (openSky) {
    if (d.y >= 0.0) discard;
    float rim = exp(22.0 * d.y);
    gl_FragColor = vec4(vec3(0.022, 0.027, 0.035) + vec3(0.060, 0.076, 0.097) * rim, 1.0);
    return;
  }
  float azimuth = atan(d.x, -d.z) - centerBearing;
  float elevation = asin(clamp(d.y, -1.0, 1.0));
  float u = azimuth / 6.2831853 + 0.5;
  float span = bandBounds.y - bandBounds.x;
  float v = groundExtension((degrees(elevation) - bandBounds.x) / span, min(10.0, -0.4 * bandBounds.x) / span);
  vec2 coord = vec2(u, 1.0 - v);
  // Correct mip gradients through the atan wrap, including the demo.
  vec2 dx = dFdx(coord);
  vec2 dy = dFdy(coord);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  if (v >= 1.0) discard;
  vec4 terrain = textureGrad(ridgeline, coord, dx, dy);
  // Only the opaque meadow below -8° can move. Keep original coverage,
  // mip gradients and the broad lighting pattern fixed even at the wrap.
  if (mapMode && prairieLighting && prairieWind.w > 0.0 && d.y < -0.1391731 && terrain.a == 1.0) {
    vec2 bent = coord + grassOffset(d, span);
    terrain.rgb = textureGrad(ridgeline, bent, dx, dy).rgb;
  }
  vec3 peaks = terrain.rgb * 0.84;
  if (!mapMode) {
    gl_FragColor = vec4(peaks, terrain.a);
    return;
  }

  // Qualitative exposure only. Keep the unlit, rural valley reference
  // unchanged. The atmosphere and the observer's photometry are separate.
  float lunar = moonRadius > 0.0 ? sqrt(max(0.0,moon.y)) * moonPhase * moonPhase * eclipseLight : 0.0;
  vec3 ambient = vec3(0.72,0.85,1.0) * lunar + vec3(0.68,0.48,0.30) * artificialLight;
  float day = smoothstep(-0.10, 0.24, sun.y);
  float twilight = smoothstep(-0.30, -0.035, sun.y) * (1.0-day);
  vec3 haze = vec3(0.21, 0.29, 0.35) * smoothstep(0.0, 0.22, terrain.b);
  vec3 base;
  if (prairieLighting) {
    // Irregular patches of dry stems and cooler shaded undergrowth. Keep
    // the canopy transition broad enough to avoid a straight horizon line.
    float ground = 1.0 - smoothstep(-0.061, 0.010, d.y + 0.02 * terrain.b);
    float patchTint = textureLod(ridgeline, coord, 4.0).g;
    float grain = sqrt(smoothstep(0.002, 0.11, terrain.g));
    vec3 tips = mix(vec3(0.51,0.51,0.27),vec3(0.74,0.58,0.36),smoothstep(0.023,0.046,patchTint));
    vec3 meadow = mix(vec3(0.086,0.096,0.069),tips,grain);
    vec3 distanceColor = vec3(0.075,0.095,0.089) + haze*1.54 + peaks*0.74;
    base = mix(peaks * (1.0 + ambient + twilight), mix(distanceColor,meadow,ground), day);
  } else {
    float canopy = 1.0-smoothstep(0.015,0.074,terrain.b);
    vec3 forest = vec3(0.042,0.073,0.061) + 2.1 * peaks;
    vec3 daylight = mix(peaks * 1.58 + haze, forest, canopy);
    base = mix(peaks * (1.0 + ambient + twilight), daylight, day);
  }
  if(gl_FragCoord.x>=airRange.x && gl_FragCoord.x<airRange.y)base*=groundLight;
  #ifdef CLOUD_COMPARISON
  if ((gl_FragCoord.x < divider * imageSize.x ? modes.x : modes.y) != 0) base *= groundShade;
  #endif
  bool lit = landscapeScale > 0.0 || auroraIncident.z > 0.0;
  #ifdef CLOUD_RECEIVER
  lit = lit || weatherLit;
  #endif
  if (terrain.a > 0.0 && lit)
    base = landscapeResponse(base, d, coord, terrain, sun, moon, moonPhase, artificialLight);
  gl_FragColor = vec4(perceivedDiffuse(base), terrain.a);
}
