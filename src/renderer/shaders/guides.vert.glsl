attribute vec4 bounds;
attribute vec3 style;
uniform vec2 viewport;
varying vec3 ray;
varying vec3 stroke;
varying vec3 distances;

void main(){
  vec2 delta = bounds.zw-bounds.xy;
  float span = length(delta);
  vec2 normal = vec2(-delta.y,delta.x)/span;
  float across = position.y*2.;
  vec2 point = mix(bounds.xy,bounds.zw,position.x)+normal*across;
  vec2 clip = (point/viewport-.5)*vec2(2.,-2.);
  vec2 scale = vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  ray = (vec4((clip + projectionMatrix[2].xy) / scale, -1., 0.) * viewMatrix).xyz;
  float t = position.x*span;
  stroke = style;
  distances = vec3(t,span-t,across);
  gl_Position = vec4(clip,0.,1.);
}
