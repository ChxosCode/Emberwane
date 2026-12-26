uniform sampler2D ridgeline;
uniform bool prairieLighting;
uniform float centerBearing;
uniform float landscapeScale;
uniform int beamCount;
uniform vec4 beamDirections[8];
uniform vec4 beamLights[8];
uniform vec4 landscapeSky[18];
uniform vec3 auroraAmbient;
uniform vec3 auroraIncident;

// Mirror the receiver's real spherical harmonics in ENU coordinates.
// The projected cosine and solid-angle weights are in the coefficients.
vec4 skyIlluminance(vec3 n) {
  float x = n.x, y = n.y, z = n.z;
  float xx = x*x, yy = y*y, zz = z*z;
  float xz = x*z, yz = y*z, xy = 2.0*x*y, d = xx-yy;
  vec4 low = landscapeSky[0] + landscapeSky[1]*x + landscapeSky[2]*y + landscapeSky[3]*z
      + landscapeSky[4]*(3.0*zz - 1.0) + landscapeSky[5]*xz + landscapeSky[6]*yz
      + landscapeSky[7]*d + landscapeSky[8]*xy;
  vec4 high = landscapeSky[9]*(zz*(35.0*zz-30.0)+3.0)
      + (landscapeSky[10]*xz + landscapeSky[11]*yz)*(7.0*zz-3.0)
      + (landscapeSky[12]*d + landscapeSky[13]*xy)*(7.0*zz-1.0)
      + landscapeSky[14]*xz*(xx-3.0*yy) + landscapeSky[15]*yz*(3.0*xx-yy)
      + landscapeSky[16]*(d*d-xy*xy) + landscapeSky[17]*(2.0*xy*d);
  vec4 sky = low + high;
  return sky.a > 0.0 ? sky : vec4(0.0);
}

// Obstruction is evaluated at the observer, so it attenuates nearby
// receivers only. Preserve the lengths of the grouped direction vectors.
vec4 addDirectLight(vec4 light, vec3 n, float distant) {
  for (int i=0; i<beamCount; ++i) {
    vec4 beam = beamDirections[i];
    float visible = mix(1.0, distant, beam.w);
    light += beamLights[i] * (visible * max(0.0, dot(n, beam.xyz)));
  }
  return light;
}

// Compress negative spectral channels only for display. Apply inspection
// gain once, after measuring the reflected light. Decode and encode once.
vec3 showFlash(vec3 base, float stops, vec3 tint, vec3 material) {
  if (stops <= 0.0) return base;
  float lo = min(min(tint.r, tint.g), tint.b);
  tint = mix(vec3(1.0), tint, 0.65 / max(1.0, 1.0-lo));
  vec3 remaining = exp2(-0.064 * stops * material * tint);
  vec3 linear = sRGBTransferEOTF(vec4(base,1.0)).rgb;
  return sRGBTransferOETF(vec4(1.0 - (1.0-linear)*remaining, 1.0)).rgb;
}

// Sample the authored detail in texture space, independently of screen
// resolution or field of view. Suppress gradients across the cutout edge.
float relief(vec2 uv, float center) {
  vec4 tap = textureLod(ridgeline, uv, 1.75);
  float visible = smoothstep(0.5, 0.94, tap.a) * smoothstep(0.06, 0.16, tap.b);
  return mix(center, tap.g, visible);
}

vec3 landscapeResponse(vec3 base, vec3 rayDir, vec2 uv, vec4 texel,
                       vec3 solar, vec3 lunar, float phase, float city) {
  vec4 broad = textureLod(ridgeline, uv, 3.3);
  // Soft layers for this particular panorama. The near-black canopy
  // samples the light visible locally. Pale ridges see the open sky.
  float hills = smoothstep(0.035, 0.16, texel.b);
  // Tie the rock transition to world elevation, independent of the
  // panorama's vertical crop. Raise the rocky contribution near the horizon.
  float rock = hills * smoothstep(-0.089, 0.026, rayDir.y);
  vec4 branches = textureLod(ridgeline, uv, 1.4);
  float edge = clamp(1.0 - mix(branches.a, broad.a, 0.35)
                     + mix(branches.b, broad.b, 0.35) * 1.8, 0.0, 1.0);
  float skyAccess = mix(0.035 + 0.43 * edge, 0.64 + 0.34 * rock, hills);

  // Normal in the local panorama frame. Use broad relief for changes
  // of aspect and finer color information for material response.
  vec2 stepUV = 3.5 / vec2(textureSize(ridgeline, 0));
  float slope = relief(uv-stepUV*vec2(1,0), texel.g) - relief(uv+stepUV*vec2(1,0), texel.g);
  // Higher elevations use smaller v on the top-down panorama.
  float rise = relief(uv+stepUV*vec2(0,1), texel.g) - relief(uv-stepUV*vec2(0,1), texel.g);
  vec2 facing = vec2(-rayDir.x, rayDir.z) / max(1e-5, length(rayDir.xz));
  vec2 right = vec2(-facing.y, facing.x);
  vec2 aspect = facing * mix(0.9, 0.64, hills) + right * clamp(8.0*slope, -0.95, 0.95);
  float up = mix(0.36, 0.89 - 0.22*rock, hills) + clamp(3.2*rise, -0.32, 0.32);
  vec3 n = normalize(vec3(aspect, up));
  if (prairieLighting) {
    // Local grass faces mainly skyward. Feather its transition to the
    // distant folds; dark trees retain a mostly vertical receiving surface.
    float grass = 1.0 - smoothstep(-0.035, 0.002, rayDir.y);
    hills = smoothstep(0.045, 0.125, broad.b) * (1.0 - grass);
    rock = 0.0;
    n = normalize(mix(vec3(facing, 0.34 + 1.3*hills),
                      vec3(facing*0.24 + right*slope, 1.0), grass));
    skyAccess = mix(0.17 + 0.28*edge, 0.94, max(hills, grass));
  }
  // Preserve the original evaluation order on clear nights. A dark patch
  // can still receive diffuse auroral light with the meteor layer off.
  #ifdef CLOUD_RECEIVER
  if (weatherLit) base = weatherSurface(base, n, skyAccess, solar, lunar, phase, city);
  #endif
  vec4 light = vec4(0.);
  if (landscapeScale > 0.) {
    light = addDirectLight(skyIlluminance(n) * skyAccess, n, hills);
  }
  if (light.a <= 0. && auroraIncident.z <= 0.) return base;

  // Preserve the highlights and recesses in the source, while keeping
  // dark tree detail independent of noisy 0/1 texture values.
  float textureGreen = broad.g / max(0.7,broad.a);
  float detail = clamp(0.1 + 4.8*texel.g + 6.4*(texel.g-textureGreen), 0.08, 2.1);
  float exposure = prairieLighting ? smoothstep(0.03, 0.30, uv.y)
                                  : smoothstep(-0.222, -0.042, rayDir.y);
  float cover = mix(0.004, 0.31, edge) * exposure;
  float rho = mix(0.05, mix(0.05, 0.22, rock)*detail, hills);
  vec3 material = mix(vec3(0.71,1.07,1.10), vec3(0.96,0.99,1.26), rock);
  if (prairieLighting) {
    float grass = 1.0 - smoothstep(-0.035, 0.002, rayDir.y);
    // Meadow reflectance is an artistic approximation. Preserve blade
    // detail in the response without affecting the physical reference plane.
    float stalk = clamp(0.12 + 7.2*texel.g + 3.5*(texel.g-textureGreen), 0.07, 1.8);
    cover = mix(cover, 1.0, grass);
    rho = mix(rho, 0.17*stalk, grass);
    material = mix(material, vec3(1.1,1.05,0.82), grass);
  }
  // Diffuse glow reaches the meadow and exposed ridges more strongly
  // than sheltered foliage. The broad ENU moment biases facing slopes.
  float access = mix(cover, 1.0, hills);
  if (auroraIncident.z>0.) {
    float facingLight = max(0.,.25+.75*n.z+.55*dot(n.xy,auroraIncident.xy));
    vec3 reflected = rho * facingLight * skyAccess * access * material * auroraAmbient;
    #ifdef CLOUD_RECEIVER
    if (weatherLit) reflected *= terrainWeather.w;
    #endif
    vec3 linear = sRGBTransferEOTF(vec4(base,1.)).rgb;
    vec3 glow = .040*(1.-exp(-3.*reflected));
    base = sRGBTransferOETF(vec4(linear+(1.-linear)*glow,1.)).rgb;
  }

  if (light.a <= 0.0) return base;
  // A diffuse patch reflects rho*E/pi. Dividing by the reference sky
  // luminance (baselineLux/pi) cancels pi. Keep the original night image
  // as a fixed photographic baseline and add only the meteor response.
  float stops = log2(1.0 + rho * light.a * landscapeScale) * access;
  return showFlash(base, stops, light.rgb / light.a, material);
}
