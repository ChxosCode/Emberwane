// Project both ends and expand only the visible streak to a screen-space strip.
// Clip the centerline first so a tail behind the camera never flips across the sky.
uniform vec3 head;
uniform vec3 tail;
uniform vec2 resolution;
uniform float pixelScale;
varying vec2 point;
varying float lengthPx;
varying float startT;
varying float endT;

void main() {
  vec4 a = projectionMatrix * viewMatrix * vec4(head, 1.0);
  vec4 b = projectionMatrix * viewMatrix * vec4(tail, 1.0);
  if (max(a.w, b.w) < 0.1) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  startT = a.w < 0.1 ? (0.1 - a.w) / (b.w - a.w) : 0.0;
  endT = b.w < 0.1 ? (a.w - 0.1) / (a.w - b.w) : 1.0;
  vec4 nearHead = mix(a, b, startT);
  vec4 nearTail = mix(a, b, endT);
  vec2 halfSize = 0.5 * resolution / pixelScale;
  vec2 origin = nearHead.xy / nearHead.w * halfSize;
  vec2 delta = nearTail.xy / nearTail.w * halfSize - origin;
  lengthPx = max(length(delta), 0.001);
  vec2 axis = delta / lengthPx;
  point = vec2(mix(-42.0, lengthPx + 1.0, uv.x), position.y * 42.0);
  vec2 offset = axis * point.x + vec2(-axis.y, axis.x) * point.y;
  gl_Position = vec4((origin + offset) / halfSize, 0.0, 1.0);
}
