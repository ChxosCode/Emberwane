// Coordinates are full drawing pixels relative to the viewport center.
// Only the sampling grid is reduced for wide, well-resolved parcels.
attribute vec4 endpoints;
attribute vec3 covariance;
attribute vec4 radiance;
attribute vec3 sourceRay;
uniform vec2 resolution;
uniform vec3 sigma;
uniform float storeScale;
varying vec2 offsetPx;
varying float lengthPx;
varying vec3 alongSigma;
varying vec3 acrossSigma;
varying vec3 shear;
varying vec4 light;

void main() {
  vec2 a = endpoints.xy;
  vec2 b = endpoints.zw;
  lengthPx = length(b - a);
  vec2 axis = lengthPx > 1.e-4 ? (b-a) / lengthPx : vec2(1., 0.);
  vec2 normal = vec2(-axis.y, axis.x);

  // Convolution with the optical PSF adds isotropic variance. Factor the
  // resulting covariance into transverse and conditional along-track terms.
  vec3 xx = sigma * sigma + covariance.x;
  vec3 yy = sigma * sigma + covariance.z;
  shear = covariance.y / yy;
  acrossSigma = sqrt(yy);
  alongSigma = sqrt(max(vec3(1.e-6), xx - shear * covariance.y));
  vec2 radius = 4.5 * vec2(sqrt(xx.z), acrossSigma.z);
  offsetPx = position.xy * (radius + vec2(0.5 * lengthPx, 0.));
  vec2 corner = 0.5 * (a+b) + axis*offsetPx.x + normal*offsetPx.y;
  gl_Position = vec4(2.0 * corner / resolution, 0., 1.);
  light = radiance * (storeScale * contrastGain(sceneMagnitude(normalize(sourceRay))));
}
