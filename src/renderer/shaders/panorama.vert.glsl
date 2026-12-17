// Unproject the screen into world directions. The observer is always at the origin.
varying vec3 ray;

void main() {
  vec2 scale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
  ray = (vec4((position.xy + projectionMatrix[2].xy) / scale, -1.0, 0.0) * viewMatrix).xyz;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
