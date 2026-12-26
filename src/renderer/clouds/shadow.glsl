// Low layer light paths, in km. Clip at the spherical boundary, or at a
// finite search radius for grazing beams. More samples near the receiver.
float pathDepth(vec2 xz,float level,vec3 src,float up,int taps,float reach){
  vec4 l=decks[0];
  float h=l.z+level*l.w;
  float r=siteRadius+h, b=up*r;
  // Evaluate the remaining thickness directly. Subtracting two absolute
  // altitudes at the top slice can produce a small negative chord.
  float dh=(1.-level)*l.w;
  float top=dh*(2.*r+dh);
  float bottom=level*l.w*(2.*r-level*l.w);
  float root=sqrt(max(0.,b*b+top));
  float span=min(reach,b>=0.?top/max(.0001,root+b):root-b);
  if(b<0. && b*b>bottom)span=min(span,bottom/max(.0001,-b+sqrt(b*b-bottom)));
  float last=0.,tau=0.;
  for(int i=1;i<=taps;i++){
    float u=float(i)/float(taps);
    float end=span*u*u,s=.5*(end+last);
    float delta=s*(2.*b+s);
    float z=level+delta/((sqrt(r*r+delta)+r)*l.w);
    tau+=density(0,xz+src.xz*s,clamp(z,0.,1.))*(end-last);
    last=end;
  }
  return tau*l.y/l.w;
}

// Atlas layout: twelve altitudes in four columns. Level 0 and 1 sit at
// slice centers. The extra border used during lookup stays within a slice.
uniform float gridRadius;
const vec2 tiles=vec2(4.,3.);
const float lastSlice=11.;
