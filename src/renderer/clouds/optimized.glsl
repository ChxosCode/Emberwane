// Dedicated C.5.4.3 diagnostics. Each counter records the actual work
// performed by this fragment, including the separate high sheet.
float lightWork=0.,airWork=0.,blocked=0.,maxDepth=0.;
vec3 available=vec3(0.);
vec2 directionCosine;
vec2 phaseSun,phaseMoon;
vec4 fractions;
vec3 airColor,sunDome,moonDome;
bvec2 activeLight;
AirPath accumulated;
bool readyAir=false;
bool haveSun=false,haveMoon=false;
float phaseGlow(float c,float g);

// The two phase lobes depend only on the eye and source directions.
vec2 lobes(float c){
  c=clamp(c,-1.,1.);
  return vec2(.054*phaseGlow(c,.79)+.13*phaseGlow(c,.48),.26*phaseGlow(c,-.27));
}
vec2 cachedPhase(vec3 d,bool isMoon){
  if(isMoon){
    if(!haveMoon)phaseMoon=lobes(dot(d,moon));
    haveMoon=true;
    return phaseMoon;
  }
  if(!haveSun)phaseSun=lobes(dot(d,sun));
  haveSun=true;
  return phaseSun;
}
void preparePath(vec3 d,float lunarGain,bool lit){
  if(readyAir)return;
  accumulated=emptyPath();
  fractions=skyAt(d);
  directionCosine=vec2(dot(d,sun),dot(d,moon));
  activeLight=bvec2(lit && sun.y>-.21 && fractions.b>0.,
                    lit && lunarGain>.0001 && fractions.g>0.);
  float alt=AIR_TRIAL==3?d.y:altitudeFraction(d.y);
  float haze=1.-exp(-.45*lossAt(d.y));
  vec3 night=nightAir(fractions,alt,haze);
  vec3 oldSun=solarAir(d,alt,haze,smoothstep(-.095,.148,sun.y));
  airColor=sRGBTransferEOTF(vec4(clearAirColor(d,fractions,night,oldSun),1.)).rgb;
  if(activeLight.x)sunDome=fromDome(solarView,d,sun);
  if(activeLight.y)moonDome=fromDome(lunarView,d,moon);
  readyAir=true;
}
vec3 differential(vec3 sum,vec3 dome,vec3 loss,float amount){
  vec3 share=clamp(sum/max(dome,vec3(1.e-7)),0.,1.);
  return (share-loss)*amount*smoothstep(vec3(0.),vec3(.0005),dome);
}
vec3 sharedAir(vec3 d,float s,vec3 source,float lunarGain,bool lit,int count){
  preparePath(d,lunarGain,lit);
  airWork+=float(transferAir(accumulated,d.y,s,vec2(sun.y,moon.y),directionCosine,
                  count,activeLight,true,AIR_TRIAL==2));
  vec3 pass=accumulated.pass,loss=1.-pass;
  if(diagnostic==9)return pass;
  vec3 fraction=loss;
  if(activeLight.x)fraction+=differential(accumulated.solar,sunDome,loss,
                                       fractions.b*smoothstep(-.12,.025,sun.y));
  if(activeLight.y)fraction+=differential(accumulated.lunar,moonDome,loss,fractions.g);
  fraction=clamp(fraction,0.,1.);
  #if AIR_TRIAL == 3
  // Only the excess directional veil is eligible. Interpolate toward
  // the local loss where the cloud itself receives little direct light.
  // This display estimate does not trace a shadow at each point in air.
  float day=fractions.b*smoothstep(-.08,.16,sun.y);
  float moonlit=activeLight.y?fractions.g:0.;
  float shade=clamp(.50*day+.72*moonlit,0.,.72)*(.35+.65*blocked);
  fraction-=shade*max(fraction-loss,vec3(0.));
  #endif
  vec3 veil=airColor*fraction;
  if(diagnostic==4)return veil;
  return source*pass-log(max(vec3(.0001),1.-veil));
}
