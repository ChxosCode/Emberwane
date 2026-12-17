// One interval, one emitting branch. Keep the midpoint's original ray for
// the optical atmosphere even when a tracked shutter reprojects the path.
attribute vec3 sourceRay;
attribute vec3 startRay;
attribute vec3 endRay;
attribute vec3 energy;
attribute vec4 emission;
uniform vec2 resolution;
uniform float radius;
varying vec2 offsetPx;
varying float lengthPx;
varying vec3 light;
varying vec4 tint;

// Clip before perspective division. A head outside the image can still
// illuminate its edge. Leave the complete profile radius on both sides.
bool clipPlane(float a, float b, inout vec2 span) {
  if (a < 0.0 && b < 0.0) return false;
  if (a < 0.0) span.x = max(span.x, a / (a - b));
  if (b < 0.0) span.y = min(span.y, a / (a - b));
  return span.y > span.x;
}

void main() {
  vec4 p = projectionMatrix * viewMatrix * vec4(startRay, 1.0);
  vec4 q = projectionMatrix * viewMatrix * vec4(endRay, 1.0);
  vec2 span = vec2(0.0, 1.0);
  vec2 margin = 1.0 + 2.0 * radius / resolution;
  if (!clipPlane(p.w - 1.e-6, q.w - 1.e-6, span) ||
      !clipPlane(p.w * margin.x + p.x, q.w * margin.x + q.x, span) ||
      !clipPlane(p.w * margin.x - p.x, q.w * margin.x - q.x, span) ||
      !clipPlane(p.w * margin.y + p.y, q.w * margin.y + q.y, span) ||
      !clipPlane(p.w * margin.y - p.y, q.w * margin.y - q.y, span)) {
    gl_Position = vec4(2., 2., 0., 1.);
    return;
  }
  vec4 start = mix(p,q,span.x);
  vec4 finish = mix(p,q,span.y);
  vec2 a = 0.5 * resolution * start.xy / start.w;
  vec2 b = 0.5 * resolution * finish.xy / finish.w;
  lengthPx = length(b - a);
  vec2 along = lengthPx > 1.e-4 ? (b - a) / lengthPx : vec2(1., 0.);
  vec2 across = vec2(-along.y, along.x);
  offsetPx = position.xy * vec2(radius + 0.5 * lengthPx, radius);
  vec2 corner = 0.5 * (a + b) + along * offsetPx.x + across * offsetPx.y;
  gl_Position = vec4(2.0 * corner / resolution, 0., 1.);
  vec3 d = normalize(sourceRay);
  light = energy * contrastGain(sceneMagnitude(d));
  light.xy *= span.y - span.x;
  tint = emission.w > 0.0 ? emission : vec4(redden(lossAt(d.y)), 0.0);
}
