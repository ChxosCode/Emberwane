varying vec3 ray;
#ifdef TEMPORAL_STUDY
uniform bool showHistory;
#endif
uniform mat4 projectionMatrix;
uniform sampler2D original;
#ifdef INTEGRATED_STUDY
uniform bool separateDirect;
#else
const bool separateDirect=false;
#endif
uniform sampler2D layerLeft;
uniform sampler2D layerRight;
uniform vec2 imageSize;
uniform vec2 filterRadius;
uniform float divider;
uniform ivec2 modes;
#ifdef PROFILE_SOLO
const int sampleView=0;
#elif defined(ADAPTIVE_STUDY)
uniform int sampleView;
#endif
#ifdef RECONSTRUCTION_STUDY
uniform ivec2 filterModes;
#endif
#ifdef LIGHT_STUDY
uniform ivec2 treatments;
#ifdef PROFILE_SOLO
const int diagnostic=0;
#else
uniform int diagnostic;
#endif
#endif
uniform vec3 nearAir; // effective vertical depths of molecules and aerosols, scale height


vec3 adjacent(ivec2 p){
  return texelFetch(original,clamp(p,ivec2(0),ivec2(imageSize)-1),0).rgb;
}
#ifdef COMET_WEATHER
float cometCloudT=1.;
void compositeWeather(){
#else
void main(){
#endif
  vec3 d=normalize(ray);
  #ifdef OPTIMIZATION_STUDY
  float pixel=max(length(dFdx(d)),length(dFdy(d)));
  #endif
  ivec2 xy=ivec2(gl_FragCoord.xy);
  vec4 inputColor=texelFetch(original,xy,0);
  #ifdef PROFILE_SOLO
  const bool first=true;
  // Ablations keep the terrain in place. The normal solo program always
  // includes source detection, the direct ray and the optical highlight.
  #if PROFILE_SOLO == 1
  gl_FragColor=inputColor;return;
  #endif
  #else
  bool first=gl_FragCoord.x<divider*imageSize.x;
  #endif
  int mode=first?modes.x:modes.y;
  if(mode==0||d.y<0.){ gl_FragColor=inputColor; return; }
  #ifdef OPTIMIZATION_STUDY
  #ifdef PROFILE_SOLO
  const int highlight=2;
  #else
  int highlight=first?highlights.x:highlights.y;
  #endif
  if(diagnostic==14){gl_FragColor=inputColor;return;}
  if(diagnostic==15){gl_FragColor=vec4(diskGlow(d,pixel),1.);return;}
  #endif
  vec2 uv=gl_FragCoord.xy/imageSize;
  #ifdef INTEGRATED_STUDY
  if(sampleView==1){
    // Read the actual ray's count before any diffuse reconstruction.
    ivec2 size=first?textureSize(layerLeft,0):textureSize(layerRight,0);
    ivec2 at=min(ivec2(uv*vec2(size)),size-1);
    float count=first?texelFetch(layerLeft,at,0).r:texelFetch(layerRight,at,0).r;
    if((first?filterModes.x:filterModes.y)==2)count*=count;
    gl_FragColor=vec4(vec3(count),1.);
    return;
  }
  if(diagnostic==16 && decks[0].y==0. && decks[1].y==0.){
    gl_FragColor=vec4(0.,0.,0.,1.);return;
  }
  #endif
  #ifdef TEMPORAL_STUDY
  if(showHistory){
    float map=first?textureLod(layerLeft,uv,0.).r:textureLod(layerRight,uv,0.).r;
    gl_FragColor=vec4(vec3(map),1.);
    return;
  }
  #endif
#ifdef RECONSTRUCTION_STUDY
  #ifdef SPATIAL_STUDY
  glowProfile=first?solarProfiles.x:solarProfiles.y;
  vec2 guide;
  vec4 layer;
  #ifdef PROFILE_PREFILTER
  layer=cloudTap(layerLeft,uv,filterModes.x);
  #else
  if(first)layer=spatialLayer(layerLeft,uv,filterRadius.x,filterModes.x,spatialLeft,d,guide);
  else layer=spatialLayer(layerRight,uv,filterRadius.y,filterModes.y,spatialRight,d,guide);
  #endif
  if(spatialView==1){gl_FragColor=sRGBTransferOETF(vec4(layer.rgb,1.));return;}
  if(spatialView>1 && spatialView<=6){
    float value=layer.a;
    if(spatialView==3)value=min(1.,4.*abs(value-beamAt(d,1e5,256)));
    if(spatialView==4)value=guide.x;
    if(spatialView==5)value=layer.r;
    if(spatialView==6)value=guide.y;
    gl_FragColor=vec4(vec3(value),1.);
    return;
  }
  #else
  vec4 layer=first?filteredLayer(layerLeft,uv,filterRadius.x,filterModes.x)
                  :filteredLayer(layerRight,uv,filterRadius.y,filterModes.y);
  #endif
  vec3 diffuse=layer.rgb;
#else
  vec4 layer=first?reconstruct(layerLeft,uv,filterRadius.x):reconstruct(layerRight,uv,filterRadius.y);
  vec3 diffuse=layer.rgb*layer.rgb;
#endif
  #ifdef COMET_WEATHER
  cometCloudT=layer.a;
  #endif
  if(mode==3){gl_FragColor=vec4(vec3(layer.a),1.);return;}
#ifdef ADAPTIVE_STUDY
  if(sampleView!=0){
    gl_FragColor=vec4(sampleView==5?vec3(layer.a):diffuse,1.);
    return;
  }
#endif
#ifdef LIGHT_STUDY
  int airMode=first?treatments.x:treatments.y;
  if(diagnostic>0 && diagnostic!=10 && diagnostic!=16 && (airMode!=0 || diagnostic!=4)){
    #ifdef OPTIMIZATION_STUDY
    if(diagnostic>=8){gl_FragColor=vec4(diffuse,1.);return;}
    #endif
    gl_FragColor=sRGBTransferOETF(vec4(diffuse,1.));
    return;
  }
  if(diagnostic==4 && layer.a>=1.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
#endif
  #ifdef OPTIMIZATION_STUDY
  float sunRange=distance(d,sun),moonRange=distance(d,moon);
  bool resolveDisk=highlight==2 && ((sunRadius>0. && sunRange<.38)||
                  (moonRadius>0. && moonRange<drawnMoon()+pixel));
  bool rolloff=highlight==1 && sunRadius>0. && sunRange<.38;
  // The disk can be covered even when this ray sees the open sky.
  // Use the same background transfer inside and outside the glare radius.
  if(layer.a>=1. && dot(layer.rgb,layer.rgb)==0. && !resolveDisk && !rolloff
    #ifdef D2_INTERACTION
    && !weatherLit
    #endif
    ){
    if(diagnostic==16){gl_FragColor=vec4(0.,0.,0.,1.);return;}
    gl_FragColor=diagnostic==10?saturated(inputColor):inputColor;
    return;
  }
  #else
  if(layer.a>=1. && dot(layer.rgb,layer.rgb)==0.){gl_FragColor=inputColor;return;}
  #endif

  // Preserve sharp source extinction separately from the cheaper, diffuse
  // field. Sample a local diffuse floor away from isolated disk/star cores.
  vec3 clear=sRGBTransferEOTF(inputColor).rgb;
  bool disk=(moonRadius>0.&&distance(d,moon)<drawnMoon()*1.2)||
            (sunRadius>0.&&distance(d,sun)<drawnSun()*1.2);
  #ifdef OPTIMIZATION_STUDY
  if(resolveDisk)disk=(moonRadius>0.&&moonRange<drawnMoon()+pixel)||
                       (sunRadius>0.&&sunRange<drawnSun()+.5*pixel);
  #endif
  vec3 floorLight=clear;
  // A large gradient near the setting Sun is not a star. Resolve only
  // the actual disk and narrow sources above the surrounding sky.
  #if defined(PROFILE_SOLO) && PROFILE_SOLO==2
  gl_FragColor=sRGBTransferOETF(vec4(clear*layer.a+diffuse,1.));
  return;
  #endif
  vec3 local=inputColor.rgb;
  if(disk){
    int stepPx=max(4,int(max(drawnMoon(),drawnSun())*imageSize.y*projectionMatrix[1][1]*.8));
    local=min(min(adjacent(xy+ivec2(stepPx,0)),adjacent(xy-ivec2(stepPx,0))),
              min(adjacent(xy+ivec2(0,stepPx)),adjacent(xy-ivec2(0,stepPx))));
  #ifdef PROFILE_SOLO
  // A nonnegative local floor cannot lift a dim pixel over the threshold.
  }else if(!separateDirect && sun.y<-.04 && dot(inputColor.rgb,vec3(.213,.715,.072))>.045){
  #else
  }else if(!separateDirect && sun.y<-.04){
  #endif
    local=.5*(adjacent(xy+ivec2(2,2))+adjacent(xy-ivec2(2,2)));
  }
  float direct=layer.a;
  bool retrace=disk||dot(inputColor.rgb-local,vec3(.213,.715,.072))>.045;
  #ifdef OPTIMIZATION_STUDY
  if(diagnostic==16){gl_FragColor=vec4(vec3(retrace?1.:0.),1.);return;}
  #endif
  if(retrace){
    floorLight=min(clear,sRGBTransferEOTF(vec4(local,1.)).rgb);
    #if defined(PROFILE_SOLO) && PROFILE_SOLO==3
    // Keep the detector observable without tracing the beam.
    direct=1.;
    #else
    // D.1 receives only diffuse sky and extended disks here. Stars,
    // planets, meteor samples and trains are already handled at source.
    direct=beamAt(d,1e5,separateDirect?96:64);
    #endif
  }
  #ifdef OPTIMIZATION_STUDY
  // All optimization variants already integrated air at the occupied
  // distances. No layer-base estimate is needed in this composite.
  vec3 sky=floorLight*layer.a+(clear-floorLight)*direct+diffuse;
  #if !defined(PROFILE_SOLO) || PROFILE_SOLO>=5
  if(rolloff){
    float amount=(1.-smoothstep(.16,.38,sunRange))*smoothstep(drawnSun(),drawnSun()*2.,sunRange);
    sky=mix(sky,shoulder(sky),amount);
  }
  if(resolveDisk)sky=resolveSource(d,pixel,layer.a,direct,diffuse,sky,clear,sunRange,moonRange);
  #ifdef D2_INTERACTION
  if(weatherLit){
    // Reduce broad glare in open sightlines when a cloud covers the
    // source elsewhere. Disk pixels keep their own single beam.
    vec4 b=skyAt(d);
    float shadow=dot(b.gb,vec2(.44,.28)*(1.-cloudLight.yx));
    sky=max(vec3(0.),sky-min(sky,floorLight*layer.a)*shadow);
  }
  #endif
  #endif
  #else
  vec3 foreground=floorLight;
  if(sun.y<-.065){
    vec3 night=nightAir(skyAt(d),altitudeFraction(d.y),1.-exp(-.45*lossAt(d.y)));
    foreground=mix(min(floorLight,sRGBTransferEOTF(vec4(night,1.)).rgb),floorLight,smoothstep(-.19,-.065,sun.y));
  }
  vec3 point=clear-floorLight;
  // An estimate of intervening diffuse air, with an effective chord for
  // the curvature near the horizon. No extinction is applied to the
  // already attenuated Phase B background a second time.
  float h=decks[0].y>0.?decks[0].z:decks[1].z;
  float chord=distanceToLayer(h,d.y);
  float tau=nearAir.x*(1.-exp(-h/8.))+nearAir.y*(1.-exp(-h/nearAir.z));
  float front=1.-exp(-tau*chord/h);
  vec3 sky=floorLight*layer.a+foreground*front*(1.-layer.a)+point*direct+diffuse*(1.-front);
#ifdef LIGHT_STUDY
  if(airMode!=0)sky=floorLight*layer.a+point*direct+diffuse;
  else if(diagnostic==4)sky=foreground*front*(1.-layer.a);
#endif
  #endif
  gl_FragColor=sRGBTransferOETF(vec4(sky,1.));
  #ifdef OPTIMIZATION_STUDY
  if(diagnostic==10)gl_FragColor=saturated(gl_FragColor);
  #endif
}

// In weather the initial sky omits the comet. Resolve it once against
// the reconstructed local background, including open-ray early returns.
#ifdef COMET_WEATHER
void main(){
  vec3 d=normalize(ray);
  float angularPixel=max(length(dFdx(d)),length(dFdy(d)));
  compositeWeather();
  gl_FragColor.rgb=weatherComet(gl_FragColor.rgb,d,angularPixel,cometCloudT);
}
#endif
