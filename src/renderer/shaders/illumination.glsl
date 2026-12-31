// All directions are world-space unit vectors (east, up, south).
uniform sampler2D skyLight;
uniform sampler2D auroraField;
uniform vec2 auroraWeights;
uniform sampler2D flashLight;
uniform float flashScale;
uniform sampler2D airLoss;
uniform vec3 sun;
uniform float sunRadius;
uniform vec3 moon;
uniform float moonRadius;
uniform vec3 lunarSun;
uniform float moonPhase;
uniform float eclipseLight;

float altitudeFraction(float y) {
  return asin(clamp(y, 0.0, 1.0)) * (2.0 / 3.14159265);
}

// R is sky surface brightness in mag/arcsec². G, B and A hold fractions
// of the local radiance from moonlight, sunlight and artificial light.
vec2 skyUV(vec3 d) {
  vec2 size = vec2(textureSize(skyLight, 0));
  float bearing = dot(d.xz, d.xz) < 1e-12 ? 0.0 : atan(d.x, -d.z) / 6.2831853;
  return vec2(bearing, altitudeFraction(d.y) * (1.0 - 1.0 / size.y)) + 0.5 / size;
}

vec4 skyAt(vec3 d) {
  return texture2D(skyLight, skyUV(d));
}

// Interpolate excess luminance in linear space between fixed UTC samples.
// RG16F carries milliscale values shifted by 1024 to preserve faint bands.
float auroraMagnitude(vec3 d, float clearMag) {
  if (auroraWeights.x + auroraWeights.y == 0. || d.y<=0.) return clearMag;
  vec2 size=vec2(textureSize(auroraField,0));
  float az=dot(d.xz,d.xz)<1e-12 ? 0. : atan(d.x,-d.z)/6.2831853;
  vec2 uv=vec2(az,altitudeFraction(d.y)*(1.-1./size.y))+.5/size;
  float extra=dot(auroraWeights,texture2D(auroraField,uv).rg)/1024.;
  return clearMag-.75257499*log2(1.+extra*exp2(1.32877124*clearMag)/108065.);
}

// This field is independent of the cached sky. The atmospheric grid uses
// square-root elevation coordinates to resolve longer paths near the horizon.
vec4 flashAt(vec3 d) {
  vec2 size = vec2(textureSize(flashLight, 0));
  float bearing = dot(d.xz, d.xz) < 1e-12 ? 0.0 : atan(d.x, -d.z) / 6.2831853;
  vec2 uv = vec2(bearing, sqrt(altitudeFraction(d.y)) * (1.0 - 1.0 / size.y));
  return texture2D(flashLight, uv + 0.5 / size) * flashScale;
}

// log2((background + transient) / background) in linear luminance.
// Zero V mag/arcsec² corresponds to 108065 cd/m² in visibility/environment.ts.
float flashStops(float skyMag, float transient) {
  return log2(1.0 + transient * exp2(1.32877124 * skyMag) / 108065.0);
}

float sceneMagnitude(vec3 d) {
  float mag = auroraMagnitude(d,skyAt(d).r);
  if (flashScale <= 0.0) return mag;
  return mag - 0.75257499 * flashStops(mag, flashAt(d).a);
}

float lossAt(float y) {
  float size = float(textureSize(airLoss, 0).x);
  float u = (sqrt(altitudeFraction(y)) * (size - 1.0) + 0.5) / size;
  return texture2D(airLoss, vec2(u, 0.5)).r;
}

// Display approximation for the loss of contrast against a bright sky.
// The visual observer's perception probability never switches an object off.
float contrastGain(float skyMag) {
  float deficit = max(0.0, 21.6 - skyMag);
  return exp2(-1.32877 * deficit * (0.64 + 0.19 * smoothstep(5.0, 15.0, deficit)));
}

vec3 redden(float loss) {
  return exp2(vec3(0.0, -0.105, -0.25) * loss);
}
