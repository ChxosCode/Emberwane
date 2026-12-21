varying vec3 ray;

vec3 sheet(vec2 horizontal, float y, float layer){
  vec2 radial = horizontal - lean*y;
  float d = max(length(radial),1e-5);
  if (d < .0001) return vec3(0.);
  float angle = atan(radial.x, radial.y);
  if (layer>2.5 || (air.y>0. && layer>1.5)) angle = atan(-radial.x,-radial.y);
  vec3 path = footprint(angle, layer);
  float height = path.x * y / d + .00784*sq(path.x);
  return emission(angle,height,layer,path.x);
}

void main(){
  vec3 dir=normalize(ray);
  if(dir.y<=0.) discard;
  vec2 local=vec2(dot(dir.xz,vec2(-bearing.y,bearing.x)),dot(dir.xz,bearing));
  vec3 light=sheet(local,dir.y,0.);
  if(air.x<.5){
    light+=sheet(local,dir.y,1.)+sheet(local,dir.y,2.);
    if(air.y+air.z>0.)light+=sheet(local,dir.y,3.);
  }
  gl_FragColor=vec4(light,1.);
}
