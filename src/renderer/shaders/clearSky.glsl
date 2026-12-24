// Directional radiance, entirely independent of display controls.
// The reference sky remains intact outside the enabled viewport interval.
uniform vec2 airRange;
uniform sampler2D solarView;
uniform sampler2D lunarView;

vec3 fromDome(sampler2D dome,vec3 d,vec3 source) {
  vec2 size=vec2(textureSize(dome,0));
  float c=dot(d.xz,d.xz)<1e-10 || dot(source.xz,source.xz)<1e-10 ? 1. :
     dot(normalize(d.xz),normalize(source.xz));
  vec2 uv=sqrt(vec2(acos(clamp(c,-1.,1.))/3.14159265,clamp(d.y,0.,1.)));
  vec3 q=textureLod(dome,(uv*(size-1.)+.5)/size,0.).rgb;
  q*=q;
  return 4.*q*q;
}

vec3 clearAirColor(vec3 d,vec4 light,vec3 night,vec3 originalSun) {
  if(moonRadius>0. && moon.y>0. && light.g>0.){
    // Preserve the empirical lunar luminance and phase. Use only the
    // normalized chromaticity of scattered light for its diffuse tint.
    vec3 L=fromDome(lunarView,d,moon);
    vec3 tint=L/max(.000001,dot(L,vec3(.213,.715,.072)));
    night*=mix(vec3(1.),sqrt(clamp(tint,.35,1.8)),.54*light.g);
  }
  if(light.b<=0.)return night;
  vec3 sky=originalSun;
  if(sun.y>-.21) {
    vec3 L=fromDome(solarView,d,sun);
    float day=smoothstep(-.025,.38,sun.y);
    float golden=1.-smoothstep(.03,.21,abs(sun.y));
    float facing=max(0.,dot(d,sun));
    // Adapt to the astronomical clock rather than the camera's exposure
    // history. Ease into the measured twilight regime at deep depression.
    float exposure=mix(15.,10.,day)*(1.+8.*smoothstep(.0,.115,-sun.y));
    // Display white balance, independent of the linear light tables.
    vec3 tint=mix(vec3(.67,.92,1.34),vec3(1.18,.78,.72),golden*pow(facing,5.));
    vec3 mapped=1.-exp(-L*exposure*tint);
    float luma=dot(mapped,vec3(.213,.715,.072));
    mapped=clamp(mix(vec3(luma),mapped,1.1+.17*golden),0.,1.);

    vec3 twilight=sRGBTransferEOTF(vec4(originalSun,1.)).rgb;
    float weight=smoothstep(-.21,-.03,sun.y)*(1.-.34*golden*smoothstep(.0,.04,-sun.y));
    sky=sRGBTransferOETF(vec4(mix(twilight,mapped,weight),1.)).rgb;
  }
  vec3 base=sRGBTransferEOTF(vec4(night,1.)).rgb;
  vec3 solar=sRGBTransferEOTF(vec4(sky,1.)).rgb;
  return sRGBTransferOETF(vec4(mix(base,solar,light.b),1.)).rgb;
}
