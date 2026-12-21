// Finite upper atmosphere strips. Positions in ENU kilometres.
attribute vec2 path;
attribute vec3 excitation;
varying vec2 parcel;
varying vec3 energy;
void main() {
  parcel = path;
  energy = excitation;
  vec3 world = vec3(position.x, position.z, -position.y) * .01;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}
