uniform vec4 tuning; // angular response, fill, shadow softness, penetration
uniform sampler2D shadowGrid;
uniform bool gridActive;
uniform vec3 nearAir;

vec2 sliceDepth(vec2 uv,float slice){
  vec2 cell=vec2(mod(slice,tiles.x),floor(slice/tiles.x));
  vec2 z=textureLod(shadowGrid,(cell+uv)/tiles,0.).rg;
  return z*z*24.;
}

float lowShadow(vec3 p,float level,vec3 src,float up,bool isMoon){
  float contact=localMass*decks[0].y*min(.55,(1.-level)/max(.15,up));
  #if defined(OPTIMIZATION_STUDY) && LIGHT_TRIAL == 1
  return mix(pathDepth(p.xz,level,src,up,shadows+3,12.),contact,.12);
  #elif defined(OPTIMIZATION_STUDY) && LIGHT_TRIAL == 2
  // Move continuously toward local extinction for distant, opaque
  // material. Protect thin edges and forward-scattering directions.
  float rim=smoothstep(.84,.98,dot(normalize(p),src));
  float farBank=smoothstep(6.,23.,length(p));
  float reduced=smoothstep(1.4,4.8,contact+1.6*farBank)*(1.-rim);
  if(reduced>=1.)return contact;
  float estimate=pathDepth(p.xz,level,src,up,shadows+3,12.);
  return mix(mix(estimate,contact,.12),contact,reduced);
  #else
  vec2 uv=p.xz*(.5/gridRadius)+.5;
  float radius=2.*max(abs(uv.x-.5),abs(uv.y-.5));
  float blend=gridActive && lightModel>=2 ? 1.-smoothstep(.76,.98,radius):0.;
  float broad=0.;
  if(blend>0.){
    vec2 margin=.5*tiles/vec2(textureSize(shadowGrid,0));
    uv=clamp(uv,margin,1.-margin);
    float z=level*lastSlice,n=min(floor(z),lastSlice-1.);
    vec2 depth=mix(sliceDepth(uv,n),sliceDepth(uv,n+1.),z-n);
    broad=isMoon?depth.y:depth.x;
  }
  // B uses only the broad field inside the grid. C restores shadow detail
  // around the sample. Both fade to the same local estimate at long range.
  if(lightModel==2 && blend>=1.)return broad;
  int count=shadows+3;
  #if defined(OPTIMIZATION_STUDY) && LIGHT_TRIAL == 4
  // Use the atlas for the long path and two close taps for relief. In
  // the small border band, fade to the regular path without a hard seam.
  if(blend>0.){
    float nearDepth=pathDepth(p.xz,level,src,up,2,min(1.25,decks[0].w));
    float local=mix(nearDepth,contact,.18);
    float estimate=mix(broad,local,.36);
    if(blend>=1.)return estimate;
    return mix(mix(pathDepth(p.xz,level,src,up,count,12.),contact,.12),estimate,blend);
  }
  #endif
  float path=pathDepth(p.xz,level,src,up,count,12.);
  float detail=mix(path,contact,.12);
  return mix(detail,broad,blend*(lightModel==3?.46:1.));
  #endif
}

// Scattering within the ice sheet and interception by ice above a lower
// sample. Measure the angle at the sheet rather than at the observer.
float iceDepth(vec3 p,float h,vec3 src,float up,int k){
  vec4 ice=decks[1];
  if(ice.y==0.)return 0.;
  float r=siteRadius+h;
  float dh=ice.z+.5*ice.w-h;
  float b=r*up,c=dh*(2.*r+dh);
  float mu=sqrt(max(0.,b*b+c))/(r+dh);
  float t=k==1?.22*ice.w/max(.17,abs(up)):sqrt(max(0.,b*b+c))-b;
  float rho=density(1,p.xz+src.xz*t,.5);
  return ice.y*(k==1?.5*mix(localMass,rho,.44):rho)/max(.12,mu);
}

void illuminate(vec3 p,float h,vec3 d,int k,float level,bool isMoon,
                inout vec3 direct,inout vec3 diffuse,inout float shadow){
  vec3 src=isMoon?moon:sun;
  float up=(siteRadius*src.y+dot(src,p))/(siteRadius+h);
  vec3 incoming=incidentLight(h,up);
  if(max(incoming.r,incoming.b)<.0001)return;
  #ifdef OPTIMIZATION_STUDY
  available+=incoming*(isMoon?lunar:1.);
  #endif
  float depth=iceDepth(p,h,src,up,k);
  if(k==0)depth+=lowShadow(p,level,src,up,isMoon);
  float tau=depth*mix(1.48,.52,tuning.z*.5);
  #ifdef OPTIMIZATION_STUDY
  maxDepth=max(maxDepth,tau);
  #endif
  float open=exp(-tau);
  shadow=max(shadow,1.-open);
  // Thin edges scatter strongly forward. Deeper contributions are
  // broader. Reduce angular contrast as light penetrates the interior.
  float thin=exp(-.65*localMass*decks[k].y);
  #if defined(OPTIMIZATION_STUDY) && (LIGHT_TRIAL==1 || LIGHT_TRIAL==2 || LIGHT_TRIAL==4)
  vec2 phase=cachedPhase(d,isMoon);
  float forward=phase.x,back=phase.y;
  #else
  float c=clamp(dot(d,src),-1.,1.);
  float forward=.054*phaseGlow(c,.79)+.13*phaseGlow(c,.48);
  float back=.26*phaseGlow(c,-.27);
  #endif
  float angular=mix(.32,back,.88)+.11+forward*tuning.x*(.65+.48*thin);
  float spread=exp(-.37*tau);
  float bounce=.40*spread+.17*exp(-.155*tau);
  vec3 power=isMoon?lunar*vec3(.072,.097,.146):
      mix(vec3(1.65,1.38,1.18),vec3(1.63,1.59,1.56),smoothstep(-.03,.23,up));
  direct+=incoming*power*angular*open;
  diffuse+=incoming*power*tuning.w*bounce*(.78+.28*thin);
}

vec3 advancedLight(vec3 p,vec3 d,int k,float level){
  vec4 l=decks[k];
  float h=l.z+level*l.w;
  float up=(siteRadius*sun.y+dot(sun,p))/(siteRadius+h);
  // Visible sky above the local cloud. Keep the probes in world space so
  // shading follows advancing formations, including hand-placed clouds.
  float mass=localMass;
  if(k==0){
    float z=mix(level,1.,.31);
    vec2 w=vec2(.16,.09)*l.w;
    #ifdef ARTISTIC_BANK
    if(shapeModel==5){
      // A wider view of the sky above low folds. The two existing fill
      // probes converge toward the top and follow the shared volume.
      w*=1.+.86*(1.-level);
      z=mix(level,1.,.42);
    }
    #endif
    #if defined(OPTIMIZATION_STUDY) && LIGHT_TRIAL==2
    float detail=1.-smoothstep(5.,20.,length(p));
    if(detail>0.)mass=mix(mass,.42*mass+.29*(density(k,p.xz+w,z)+density(k,p.xz-w,z)),detail);
    #else
    mass=.42*mass+.29*(density(k,p.xz+w,z)+density(k,p.xz-w,z));
    #endif
  }
  float openness=exp(-mass*l.y*(1.-level)*.23);
  float skyFill=.12+.34*level+.62*openness;
  vec3 diffuse=ambient*(.70+.24*openness+.2*(1.-level));
  vec3 direct=vec3(0.);
  float shadow=0.;
  if(airLit && sun.y>-.21){
    vec3 skyLight=fillAt(h,up);
    // Below the horizon, let the indirect table carry the dusk gradient.
    diffuse+=skyFill*(vec3(.19,.31,.52)*daylight+skyLight*2.6);
    diffuse+=vec3(.037,.035,.033)*daylight*(1.-level);
    illuminate(p,h,d,k,level,false,direct,diffuse,shadow);
  }
  if(airLit && lunar>.0001){
    diffuse+=lunar*vec3(.013,.022,.045)*skyFill;
    illuminate(p,h,d,k,level,true,direct,diffuse,shadow);
  }
  #ifdef D2_INTERACTION
  vec3 flash=vec3(0.);
  if(weatherLit) {
    // The flash grid describes broad incident light. Resolve shielding
    // inside each billow with the same local probes as the steady fill.
    // The march applies outgoing opacity once, independent of this gain.
    flash=bankFlash*mix(.76,1.29,openness);
    // Redistribute the broad sky response. Local incident probes still
    // decide whether the illuminated side of a bank sees a disk.
    float visibility=mix(cloudLight.y,cloudLight.x,daylight);
    float cover=1.-visibility;
    float lightLevel=clamp(daylight+lunar,0.,1.);
    diffuse*=1.-lightLevel*cover*.18*(1.-level);
    float rim=pow(max(0.,dot(d,daylight>.5?sun:moon)),38.);
    direct*=1.+rim*(.26*openness-.20*(1.-openness));
    diffuse+=vec3(.012,.019,.037)*lunar*rim*openness;
  }
  #endif
  diffuse*=tuning.y;
  #ifdef ARTISTIC_BANK
  if(k==0 && shapeModel==5){
    // Modulate bounced light only. Keep the soft underside tied to the
    // same drifting billows as the cloud edges, even during a long seek.
    float base=(1.-smoothstep(.12,.76,level))*(1.-smoothstep(7.,24.,length(p)));
    if(base>0.){
      vec3 q=vec3(p.xz*form[0].y+(level-.14)*shapeRoll.zw,.56*level)*.47;
      float broad=textureLod(billows,q+offsets[3],0.).r*artisticGain-.5;
      float fold=textureLod(billows,q*3.81+offsets[4],0.).r*artisticGain-.5;
      // Keep deep interiors cool. Thin edges retain their incident light.
      float core=daylight*(1.-openness);
      float relief=clamp(.79+.32*openness-.25*core-.60*broad-.18*fold,.39,1.18);
      #ifdef D2_INTERACTION
      if(weatherLit && burstScale>0.){
        // Sharpen only the transient component. Both octaves move with
        // the bank, so a replay has no frame history or screen-space grain.
        float folds=clamp(1.-.72*broad-.68*fold,.45,1.5);
        flash*=mix(1.,folds,base);
      }
      #endif
      // Blend a fifth of the way back to unmodulated fill in dense
      // interiors only. Keep the wider probes, thin rims and direct beam.
      float strength=base*(1.-.20*smoothstep(.25,.85,1.-openness));
      vec3 modulation=mix(vec3(1.),vec3(.98,1.,1.035)*relief,strength);
      diffuse*=modulation;
      #ifdef D2_INTERACTION
      flash*=modulation;
      #endif
    }
  }
  #endif
  #ifdef D2_INTERACTION
  diffuse+=flash*tuning.y;
  #endif
  #ifdef OPTIMIZATION_STUDY
  blocked=shadow;
  if(diagnostic==7)return available;
  if(diagnostic==8)return vec3(min(1.,maxDepth/8.));
  #endif
  if(diagnostic==3)return vec3(shadow);
  return diagnostic==1?direct:diagnostic==2?diffuse:direct+diffuse;
}

// Both new treatments work at each occupied group's distance. Only
// diffuse air belongs in front of the cloud. Disks, stars and meteors
// remain in the full-resolution background and get one direct beam.
vec3 interveningAir(vec3 d,float s,float h,vec3 source){
  vec4 sky=skyAt(d);
  float alt=altitudeFraction(d.y),haze=1.-exp(-.45*lossAt(d.y));
  vec3 night=nightAir(sky,alt,haze);
  vec3 oldSun=solarAir(d,alt,haze,smoothstep(-.095,.148,sun.y));
  vec3 air=sRGBTransferEOTF(vec4(clearAirColor(d,sky,night,oldSun),1.)).rgb;
  vec3 pass,veil;
  if(airModel==1){
    float tau=nearAir.x*(1.-exp(-h/8.))+nearAir.y*(1.-exp(-h/nearAir.z));
    pass=vec3(exp(-tau*s/max(h,.001)));
    veil=air*(1.-pass);
  }else{
    // Scale the finite diffuse integral to the Phase B sky response.
    // A weak source carries little directional information. Preserve
    // empirical night and twilight brightness as the tables fade out.
    bool solar=airLit && sun.y>-.21 && sky.b>0.;
    bool moonlit=airLit && lunar>.0001 && sky.g>0.;
    vec3 added;
    int steps=shadows>=5?18:7;
    #ifdef OPTIMIZATION_STUDY
    airWork+=float(steps)*(moonlit?2.:1.);
    #endif
    // Contributions overlap at dusk. Cross-fade with the sky fractions
    // instead of switching the dominant source at a single time.
    airSegment(d.y,s,sun.y,dot(d,sun),steps,solar,true,pass,added);
    vec3 fraction=1.-pass;
    if(solar){
      vec3 dome=fromDome(solarView,d,sun);
      vec3 share=clamp(added/max(dome,vec3(1.e-7)),0.,1.);
      float amount=sky.b*smoothstep(-.12,.025,sun.y);
      fraction+=(share-(1.-pass))*amount*smoothstep(vec3(0.),vec3(.0005),dome);
    }
    if(moonlit){
      vec3 unused;
      airSegment(d.y,s,moon.y,dot(d,moon),steps,true,true,unused,added);
      vec3 dome=fromDome(lunarView,d,moon);
      vec3 share=clamp(added/max(dome,vec3(1.e-7)),0.,1.);
      fraction+=(share-(1.-pass))*sky.g*smoothstep(vec3(0.),vec3(.0005),dome);
    }
    veil=air*clamp(fraction,0.,1.);
  }
  #ifdef OPTIMIZATION_STUDY
  if(diagnostic==9)return pass;
  #endif
  if(diagnostic==4)return veil;
  if(lightModel==0)return source*pass+veil;
  // Transfer the empirical air colour to the same exposure domain as the
  // advanced light estimate before the shared response at the end of the ray.
  return source*pass-log(max(vec3(.0001),1.-veil));
}

vec3 studyGroup(vec3 d,float s,int k,float level){
  if(diagnostic==5)return vec3(s);
  #ifdef OPTIMIZATION_STUDY
  lightWork+=1.;
  available=vec3(0.);
  maxDepth=0.;
  #endif
  vec3 source=lightModel==0?shadeCloud(d*s,d,k,level):advancedLight(d*s,d,k,level);
  // Inspect illumination at the cloud, before any foreground air.
  if((diagnostic>=1&&diagnostic<=3)||airModel==0)return source;
  #ifdef OPTIMIZATION_STUDY
  if(diagnostic==7||diagnostic==8)return source;
  #if AIR_TRIAL>=1 && AIR_TRIAL<=3
  return sharedAir(d,s,source,lunar,airLit,shadows>=5?18:7);
  #endif
  #endif
  return interveningAir(d,s,decks[k].z+level*decks[k].w,source);
}
