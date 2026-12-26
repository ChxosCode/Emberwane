// One ray, two sources. Integrate the atmospheric column only once at
// each quadrature point. Nothing persists between fragments or frames.
struct AirPath {
  float km;
  vec3 pass;
  vec3 solar;
  vec3 lunar;
};
AirPath emptyPath(){
  return AirPath(0.,vec3(1.),vec3(0.),vec3(0.));
}
vec3 airSource(float h,float s,vec3 ds,float sourceUp,float cosine,bool multiple){
  float mu=clamp((groundRadius*sourceUp+cosine*s)/(groundRadius+h),-1.,1.);
  vec3 light=incidentLight(h,mu)*scatterSource(ds,cosine);
  if(multiple)light+=fillAt(h,mu)*(molecular*ds.x+singleAlbedo*aerosol*ds.y);
  return light;
}
// Keep the same quadratic nodes for a first or independent segment.
// Later occupied groups advance from the previous centroid. If the next
// layer overlaps and places a centroid nearer, recompute from the eye.
int transferAir(inout AirPath path,float up,float km,vec2 elevation,vec2 cosine,
                int steps,bvec2 activeSources,bool multiple,bool incremental){
  if(!incremental || km<path.km)path=emptyPath();
  float span=km-path.km;
  if(span<=0.)return 0;
  int count=path.km==0.?steps:max(2,int(ceil(float(steps)*sqrt(span/km))));
  float b=groundRadius*up,last=path.km;
  for(int i=1;i<=count;i++){
    float t=float(i)/float(count);
    float end=path.km+span*t*t,s=.5*(last+end);
    float h=heightOnRay(s*(2.*b+s));
    vec3 ds=airDensity(h)*(end-last);
    vec3 loss=extinctionRGB(ds);
    if(any(activeSources)){
      vec3 weight=path.pass*segmentWeight(loss);
      if(activeSources.x)path.solar+=weight*airSource(h,s,ds,elevation.x,cosine.x,multiple);
      if(activeSources.y)path.lunar+=weight*airSource(h,s,ds,elevation.y,cosine.y,multiple);
    }
    path.pass*=exp(-loss);
    last=end;
  }
  path.km=km;
  return count;
}
