// Apparent visual magnitude above the atmosphere and a stable phase key.
attribute vec2 photometry;
attribute vec3 starTint;
#ifdef PLANET_LAYER
attribute float angularDiameter;
uniform float planetDeficit;
uniform float planetFocalPx;
#else
attribute float response;
uniform bool previewActive;
#endif
uniform bool detailed;
uniform float pixelScale;
uniform float phaseTime;
uniform float scintillation;
uniform mat3 celestialToWorld;
uniform vec2 drawingSize;
uniform vec2 diskScale;
uniform sampler2D starLimit;
uniform sampler2D auroraResponse;
varying vec2 centerPx;
varying vec3 starColor;
varying vec3 energy;
varying vec3 spread;

void hideStar() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
}

// Fixed observer optics evaluated against the same luminance as the flight
// samples. The lookup covers the whole display range, sampled at texel centers.
float thresholdAt(float mag) {
  float n=float(textureSize(auroraResponse,0).x);
  return texture2D(auroraResponse, vec2((.5+(n-1.)*mag/24.)/n,.5)).r;
}

// Whole cycles keep the wrap seamless. The HIP key varies the frequencies
// as well as the offsets. Only surviving points pay for the waves.
float twinkle(float key, float elevation, float amount, inout vec3 color) {
  vec3 phase = fract(key * vec3(1.0, 131.0, 977.0));
  vec3 cycles = floor(vec3(411.0, 1229.0, 3187.0) + phase*vec3(703., 1531., 2153.));
  vec3 wave = sin(6.2831853 * fract(phase.yzx + cycles*fract(phaseTime)));
  float low = 1.0 - elevation;
  float strength = 0.10 + 0.38 * low * low;
#ifndef PLANET_LAYER
  // Catalog magnitude controls prominence. Extinction and the visibility
  // cutoff have already been applied independently of this display effect.
  float prominent = 1.0 - smoothstep(1.8, 4.6, photometry.x);
  strength *= mix(0.14, 1.0, prominent);
  float tint = prominent * (1.0 - smoothstep(0.0, 0.5, elevation));
  if (tint > 0.0) {
    // A separate beat trades warm and cool light below 30 degrees. Remove
    // its luminance component so the color shift cannot brighten the star.
    float cyclesRGB = 1737.0 + floor(2093.0 * fract(37.0 * key));
    float chroma = sin(6.2831853 * fract(phase.z + cyclesRGB * fract(phaseTime)));
    vec3 shift = color * vec3(1.0, 0.0, -1.0);
    shift -= color * dot(shift, vec3(.212639,.715169,.072192));
    color += shift * (0.18 * tint * amount * chroma * (0.75 + 0.25 * wave.y));
  }
#endif
  return 1.0 + amount * strength * dot(wave,vec3(.47,.33,.20));
}

void main() {
  vec3 local = celestialToWorld * position;
  vec2 factor = diskScale;
  if (local.y <= 0.0 || distance(local, moon) < moonRadius*factor.y ||
      distance(local, sun) < sunRadius*factor.x) {
    hideStar();
    return;
  }
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(local,1.0);
  if (clip.w <= 0.0 || any(greaterThan(abs(clip.xy), clip.ww * 1.15))) {
    hideStar();
    return;
  }

  float loss = lossAt(local.y);
  float magnitude = photometry.x + loss;
  // The display table has a fixed sensitivity. It is the threshold for
  // transmitted magnitudes; the free observer controls never enter it.
  vec2 uv = skyUV(local);
  float margin = texture2D(starLimit,uv).r - magnitude;
  float clearMag=texture2D(skyLight,uv).r;
  float skyMag=auroraMagnitude(local,clearMag);
  if (skyMag<clearMag)
    margin+=min(0.,thresholdAt(skyMag)-thresholdAt(clearMag));
#ifdef D2_INTERACTION
  // A neighboring shadow can increase contrast along a clear sightline.
  // Sample before the display cutoff and before spreading point light.
  vec3 sightline=normalize(local);
  float depth=depthAlong(0,sightline,1e5,96);
  magnitude+=1.08573620475813*depth;
  if (weatherLit) {
    #ifdef PLANET_LAYER
    skyMag=weatherMagnitude(sightline,exp(-depth));
    #else
    // Recovery's catalog response already includes flash contrast. Apply
    // it relative to the steady cloudy background exactly once.
    skyMag=previewActive ? cloudSkyMag(sightline,exp(-depth))
                         : weatherMagnitude(sightline,exp(-depth));
    #endif
    margin=cloudStellarLimit(skyMag)+.2-magnitude;
  } else margin-=1.08573620475813*depth;
#endif
#ifdef PLANET_LAYER
  // Recovery preview only. Planets have no HIP-indexed scientific history.
  margin -= planetDeficit;
#endif
  float visible = smoothstep(-.72,.5,margin + (detailed ? .52 : 0.0));
  if (visible <= 0.0) {
    hideStar();
    return;
  }

  float gain = contrastGain(skyMag);
  float intensity = 15.5 * exp2(-.74*magnitude) * pow(gain,.24);
  if (detailed) intensity *= mix(1.08,1.72,smoothstep(1.0,6.5,magnitude));
#ifdef PLANET_LAYER
  // Limit glare at magnitudes brighter than the brightest catalog star.
  float excess = max(0.0, intensity - 28.0);
  intensity = min(28.0, intensity) + excess / (1.0 + excess / 45.0);
#endif
  float bright = smoothstep(1.0,14.0,intensity);
  float envelope = .16 * smoothstep(.5,6.0,intensity);
  float halo = .18*bright;
#ifdef PLANET_LAYER
  float glare = smoothstep(25.0,72.0,intensity);
  halo += .24 * glare;
#endif
  float core = 1.0 - envelope - halo;
  // Broaden the bright end gradually. Intensity is the *integral* of
  // the display profile in CSS-pixel units, never a stellar angular size.
  float sigma = sqrt(.46*.46 + core * intensity / 5.25);
  spread = vec3(sigma, 1.18 + 1.10*bright, 3.1+1.7*bright) * pixelScale;
  float fluctuation = scintillation;
#ifdef PLANET_LAYER
  spread.yz += vec2(1.5,3.0) * (glare * pixelScale);
  // Match the variance of a small uniform disk along each axis (D²/16).
  // Size in screen pixels depends on zoom. Scintillation depends only on
  // angular diameter, with weaker variations for larger disks.
  float diskSigma = .25 * planetFocalPx * angularDiameter / clip.w;
  spread = sqrt(spread * spread + vec3(diskSigma * diskSigma));
  float diameterArcsec = angularDiameter * 206264.806;
  fluctuation *= .08 / (1.0 + diameterArcsec / 12.0);
  float weight = 1.0;
#else
  float weight = previewActive ? response : 1.0;
#endif
  vec3 hue = starTint * redden(loss);
  hue /= dot(hue, vec3(.212639,.715169,.072192));
  float saturation = mix(.10, detailed ? 1.15 : .9, smoothstep(0.15,2.8,intensity));
  starColor = mix(vec3(1.0), hue, saturation);
  float modulation = 1.0;
  if (fluctuation > 0.0)
    modulation = twinkle(photometry.y, min(1.0,local.y), fluctuation, starColor);
  energy = vec3(core, envelope, halo) * (intensity * visible * weight * modulation * pixelScale * pixelScale);

  // Integer coverage leaves room for a full pixel beyond the tail. Use
  // the unrounded projected center in the fragment shader, including DPR.
  float widest = halo > 0.0 ? spread.z : (envelope > 0.0 ? spread.y : spread.x);
  gl_PointSize = 2.0 * ceil(3.8 * widest + .75);
  centerPx = (clip.xy/clip.w*.5+.5) * drawingSize;
  gl_Position = clip;
}
