// The sky capture already contains display-referred disks. Only rebuild
// the immediate neighborhood of a known source, from the same astronomy,
// Phase B dome and lunar mosaic as the sky pass. No HDR screen allocation.
uniform ivec2 highlights;
uniform float solarVisibility;
#ifdef SPATIAL_STUDY
uniform ivec2 solarProfiles;
int glowProfile;
#endif
vec3 shoulder(vec3 value){
  vec3 excess=max(value-.68,vec3(0.));
  return min(value,vec3(.68))+.32*excess/(.32+excess);
}
vec3 diskGlow(vec3 d,float pixel){
  vec3 sunPart=sunDisk(vec3(0.),d,pixel);
  return lunarDisk(sunPart,d,pixel,smoothstep(-.095,.148,sun.y),skyAt(d).r);
}
// Separate the reconstructed soft background from the sharp disk. The
// latter uses the independent high-resolution cloud beam exactly once.
vec3 resolveSource(vec3 d,float pixel,float beam,float direct,vec3 diffuse,vec3 composed,vec3 captured,
                   float sunRange,float moonRange){
  bool solar=sunRadius>0. && sun.y>0. && sunRange<.38;
  bool lunarHere=moonRadius>0. && moon.y>=-moonRadius && moonRange<drawnMoon()+pixel;
  if(!solar&&!lunarHere)return composed;
  vec4 light=skyAt(d);
  float day=smoothstep(-.095,.148,sun.y);
  float haze=1.-exp(-.45*lossAt(d.y));
  vec3 base=clearAirColor(d,light,nightAir(light,d.y,haze),solarAir(d,d.y,haze,day));
  float mask=0.;
  vec3 disk=vec3(0.),extra=vec3(0.);
  if(solar){
    float edge=1.-smoothstep(drawnSun()-.5*pixel,drawnSun()+.5*pixel,sunRange);
    vec3 tint=redden(lossAt(sun.y));
    vec3 sunPart=sunDisk(vec3(0.),d,pixel);
    vec3 halo=max(vec3(0.),sunPart-2.*edge*tint);
    // Preserve visible contributions above the modeled sky and disk,
    // e.g. a bright flash. Saturated channels have no recoverable excess.
    float enhancement=glareWeight();
    vec3 backdrop=enhancement>0. ? sunDisk(base,d,pixel) : base+sunPart;
    vec3 expected=sRGBTransferEOTF(vec4(min(vec3(1.),backdrop),1.)).rgb;
    extra=max(captured-expected,vec3(0.));
    // The narrow optical glare follows disk visibility. Keep the broad
    // atmospheric tint and roll off its brightest values gradually.
    float glare=mix(.12,.82,solarVisibility);
    #ifdef D2_INTERACTION
    if(weatherLit)glare=mix(.04,.68,solarVisibility);
    #endif
    base+=halo*glare;
    // Adjust only the sky behind the weather. The cloud's own radiance,
    // direct beam and light from eclipsing clouds remain independent.
    if(enhancement>0.)base=mix(base,solarShoulder(base,sunRange),
                                enhancement*(1.-smoothstep(.12,.38,sunRange)));
    disk=edge*2.*tint;
    // At sunset the central ray crosses the horizon before the limb.
    // Hand the last few degrees back to Phase B without flashing the
    // glare when the terrestrial shadow probe switches to the Moon.
    mask=(1.-smoothstep(.16,.38,sunRange))*smoothstep(0.,.045,sun.y);
  }
  if(lunarHere){
    vec3 full=lunarDisk(base,d,pixel,day,light.r);
    disk+=max(vec3(0.),sRGBTransferEOTF(vec4(full,1.)).rgb-
                           sRGBTransferEOTF(vec4(base,1.)).rgb);
    mask=1.-smoothstep(drawnMoon(),drawnMoon()+pixel,moonRange);
  }
  vec3 sky=sRGBTransferEOTF(vec4(base,1.)).rgb*beam+diffuse;
  if(solar){
    sky=shoulder(sky);
    // A compact aureole keeps the disk luminous without lifting the
    // entire bright bank. It fades with the visible central beam.
    float peak=.90,falloff=38.;
    #ifdef SPATIAL_STUDY
    if(glowProfile==1){peak=.96;falloff=30.;}
    if(glowProfile==2){peak=.99;falloff=21.;}
    #endif
    float glow=peak*solarVisibility;
    #ifdef D2_INTERACTION
    if(weatherLit) {
      // Restore up to 12% of the remaining headroom at a passing edge.
      // The extra glow vanishes at full coverage and on a clear disk.
      float partialDisk=4.*solarVisibility*(1.-solarVisibility);
      glow=.84*glow+.12*partialDisk;
      falloff*=1.22;
    }
    #endif
    sky+=max(vec3(0.),1.-sky)*(glow*exp(-falloff*sunRange));
  }
  sky+=(disk+extra)*direct;
  return mix(composed,sky,mask);
}
vec4 saturated(vec4 value){
  // Match rounding in the final 8-bit attachment.
  bvec3 clipped=greaterThanEqual(value.rgb,vec3(254.5/255.));
  vec3 tint=all(clipped)?vec3(1.,.08,.03):any(clipped)?vec3(1.,.68,.10):
    vec3(dot(value.rgb,vec3(.213,.715,.072))*.34);
  return vec4(tint,1.);
}
