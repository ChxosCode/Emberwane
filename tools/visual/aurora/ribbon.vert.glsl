varying vec4 samplePoint;
varying float weight;
void main(){
  float u=position.x, layer=position.z;
  vec3 path=footprint(u,layer);
  weight=path.z;
  float a=u+path.y;
  float h=position.y;
  float z=h-.00784*sq(path.x);
  vec2 horizontal=vec2(sin(a),cos(a))*path.x;
  if(layer>2.5 || (air.y>0. && layer>1.5)) horizontal=-horizontal;
  horizontal += z*lean;
  vec2 xz=bearing*horizontal.y + vec2(-bearing.y,bearing.x)*horizontal.x;
  samplePoint=vec4(u,h,layer,path.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(xz.x,z,xz.y,1.);
}
