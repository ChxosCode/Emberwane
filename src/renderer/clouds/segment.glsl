// A finite version of the Phase B dome integral. Use the same local vertical,
// species, Earth shadow, segment weights and column lookup as the full ray.
// The probe can isolate single scattering before any display response.
uniform sampler2D indirect;
vec3 fillAt(float height,float up){
  vec2 coord=texelUV(vec2(.5+.5*sign(up)*sqrt(abs(up)),sqrt(.01*height)),textureSize(indirect,0));
  return unpackLight(textureLod(indirect,coord,0.).rgb);
}

void airSegment(float up,float km,float sourceUp,float cosine,int steps,bool illuminated,
                bool multiple,out vec3 pass,out vec3 added){
  float b=groundRadius*up,last=0.;
  pass=vec3(1.);
  added=vec3(0.);
  for(int i=1;i<=steps;i++){
    float t=float(i)/float(steps);
    float end=km*t*t,s=.5*(last+end);
    float h=heightOnRay(s*(2.*b+s));
    vec3 ds=airDensity(h)*(end-last);
    vec3 loss=extinctionRGB(ds);
    if(illuminated){
      float mu=clamp((groundRadius*sourceUp+cosine*s)/(groundRadius+h),-1.,1.);
      vec3 light=incidentLight(h,mu)*scatterSource(ds,cosine);
      if(multiple)light+=fillAt(h,mu)*(molecular*ds.x+singleAlbedo*aerosol*ds.y);
      added+=pass*segmentWeight(loss)*light;
    }
    pass*=exp(-loss);
    last=end;
  }
}
