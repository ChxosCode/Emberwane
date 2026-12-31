// Directional clear-air loss is in V magnitudes. Use the shared Phase B
// vertical RGB depth ratios for tint. Green retains the V transmission.
// The coma and diffuse tails have different intrinsic normalizations.
uniform vec3 cometExtinction;
uniform bool cometWet;
uniform int cometBeamMode;

vec3 integratedLight(vec3 base,vec3 d,float pixel,float cloud) {
  float z=dot(d,cometAxis);
  if(cometStrength<=0. || d.y<=0. || z<cos(radians(max(34.,dustCoverage))))return base;
  vec2 q=vec2(dot(d,cometRight),dot(d,cometUp));
  float v=length(q);
  float r=degrees(atan(v,z));
  vec2 p=q*(r/max(v,1.e-7));
  float footprint=degrees(pixel);
  bool neo=cometKind<.5, fan=cometKind>1.5, hale=!neo&&!fan;
  float openRay=smoothstep(0.,max(pixel,1.e-6),d.y);
  if(moonRadius>0.)openRay*=smoothstep(drawnMoon()-.5*pixel,drawnMoon()+.5*pixel,distance(d,moon));
  if(sunRadius>0.)openRay*=smoothstep(drawnSun()-.5*pixel,drawnSun()+.5*pixel,distance(d,sun));
  if(openRay<=0.)return base;

  float localBeam=clamp(cloud,0.,1.);
  float headBeam=localBeam;
  #ifdef COMET_WEATHER
    // Only the compact concentration needs the sharper cloud column.
    // Replace the reconstructed beam here. Never multiply the two.
    float core=max(3.*comaSigma.y,1.5*footprint);
    if(cometBeamMode==2 && r<=6.*(comaSigma.w+footprint)){
      // High-cost validation control for the entire resolved coma.
      headBeam=beamAt(d,1.e5,320);
    }else if(cometBeamMode==1 && r<2.*core){
      float sharp=beamAt(d,1.e5,96);
      headBeam=mix(sharp,localBeam,smoothstep(core,2.*core,r));
    }
  #endif
  if(max(headBeam,localBeam)<=0.)return base;
  vec3 throughAir=exp2(-1.32877124*max(0.,lossAt(d.y))*cometExtinction);
  vec3 beam=throughAir*localBeam;
  vec3 dust=projectedGrains(p,r,footprint,fan,neo,true,dustGuide!=1.,beam,false);
  float ion=refinedIon(p,footprint,true);
  float density=comaDensity(p,r,footprint,hale,neo,true);
  if(density==0. && ion==0. && dot(dust,dust)==0.)return base;

  #ifdef COMET_WEATHER
    float skyMag=weatherLit?weatherMagnitude(d,localBeam):sceneMagnitude(d);
  #else
    float skyMag=sceneMagnitude(d);
  #endif
  // A smooth display adaptation to the local background. Do not use the
  // point-source threshold, a minimum daylight contribution or a sighting
  // probability. Compact structure survives longer than diffuse material.
  float deficit=max(0.,20.4-skyMag);
  // Let diffuse light approach inverse background contrast in daylight.
  // Otherwise a sub-code-level pedestal survives across the whole fan.
  float daylight=1.-smoothstep(6.,12.,skyMag);
  float extended=exp2(-.40*deficit-.85*daylight*max(0.,12.-skyMag));
  float compact=exp2(-.21*deficit);
  vec3 exposure=.023*density*throughAir*headBeam;
  vec3 head=comaTint(r,neo)*sqrt(exposure)*smoothstep(.00007,.0019,exposure.g);
  // Compare the incident coma density per square degree with the V sky.
  // This guards against a bright pixel in daylight. The numerical reading
  // uses angular apertures and is independent of the display footprint.
  float ratio=density*throughAir.g*headBeam*exp2(1.32877124*skyMag)/12960000.;
  head*=compact*smoothstep(.003,.08,ratio);
  vec3 plasma=vec3(.25,.65,1.)*ion*sqrt(beam);
  vec3 signal=openRay*(head+extended*(dust+plasma));
  return base+max(vec3(0.),1.-base)*(1.-exp(-1.58*signal));
}
