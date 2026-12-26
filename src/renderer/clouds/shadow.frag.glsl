uniform float sliceSize;
float trace(vec3 src,vec3 p,float h,float level){
  float up=(siteRadius*src.y+dot(src,p))/(siteRadius+h);
  if(up<-.06)return 0.;
  return pathDepth(p.xz,level,src,up,7,16.);
}

void main(){
  vec2 cell=gl_FragCoord.xy/sliceSize;
  float level=dot(floor(cell),vec2(1.,tiles.x))/lastSlice;
  vec2 xz=(2.*fract(cell)-1.)*gridRadius;
  float h=decks[0].z+level*decks[0].w;
  float r=siteRadius+h;
  vec3 p=vec3(xz.x,h-dot(xz,xz)/(r+sqrt(r*r-dot(xz,xz))),xz.y);
  vec2 depth=vec2(0.);
  if(sunRadius>0.)depth.x=trace(sun,p,h,level);
  if(moonRadius>0. && moon.y>0. && sun.y<.04)depth.y=trace(moon,p,h,level);
  // Square root encoding gives the byte fallback precision in thin areas.
  gl_FragColor=vec4(sqrt(clamp(depth/24.,0.,1.)),0.,1.);
}
