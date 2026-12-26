// Mirrors simulation/clouds/environment.ts. The clear sky table already
// contains the atmospheric column. T is the additional cloud transmission.
// Inputs: visible Sun fraction, visible lit Moon fraction, artificial
// return, disk light redistributed into cloud luminance in cd/m².
uniform vec4 cloudLight;

float cloudVeil(float T){
  return T+(1.-T)*(.08+.18*sqrt(sqrt(T)));
}

vec4 cloudComponents(vec3 d,float T){
  float q=sqrt(sqrt(T)), cover=1.-T;
  float scattered=T+cover*(.35+.45*q);
  float foreground=.28*(1.-max(d.y,0.));
  return vec4(
    T+cover*(.45+.32*q),
    scattered*mix(.56+foreground,1.,cloudLight.y),
    scattered*mix(.72+foreground,1.,cloudLight.x),
    1.+cloudLight.z*cover
  );
}

float cloudSkyMag(vec3 d,float T){
  vec4 b=skyAt(d);
  float clearMag=auroraMagnitude(d,b.r);
  if(cloudLight.z==0. && cloudLight.w==0. && T==1.)return clearMag;
  float base=108065.*exp2(-1.32877124*b.r);
  float extra=max(0.,108065.*exp2(-1.32877124*clearMag)-base);
  float natural=max(0.,1.-dot(b.gba,vec3(1.)));
  float light=base*dot(vec4(natural,b.gba),cloudComponents(d,T));
  light+=extra*cloudVeil(T)+cloudLight.w*(1.-T)*(.20+.80*sqrt(sqrt(T)));
  return -.75257499*log2(max(1.e-15,light/108065.));
}

// Crumey point limit with the same joins as visibility/environment.ts.
// The caller adds the 0.20 mag reference column for apparent flux.
float cloudStellarLimit(float mag){
  float L=108064.73*exp2(-1.32877124*mag);
  if(L>.005 && L<5.){
    // pointLimit(.005,true) and pointLimit(5.,false) on a log scale.
    return mix(5.37850543,2.50362023,log2(L/.005)/log2(1000.));
  }
  float t=sqrt(sqrt(L));
  float v=t*(L<=.005 ? 6.505e-4-8.461e-4*t : 1.772e-4+7.167e-5*t);
  return -.75257499*log2(1.4*v*v/2.54e-6);
}
