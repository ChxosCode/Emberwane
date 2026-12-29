// R original surface brightness, G physical age or the selected guide.
// B and A carry the candidate's primary and fragment light separately.
uniform sampler2D earlierDust, laterDust;
uniform float dustCoverage, dustBlend, dustGuide;
uniform vec2 reverseMotion, dustRadii;

float shapeDust(sampler2D field,vec2 uv,float level,vec2 layers,bool fan,bool neo,bool primaryOnly) {
  // A softer field from the same map joins the narrow releases. Decode
  // each component before adding it. No independent tail length or clock.
  vec2 fine=exp2(layers*(255./9.))-1.;
  vec2 broad=exp2(textureLod(field,uv,max(level,neo?3.65:3.1)).ba*(255./9.))-1.;
  if(fan){
    float primary=mix(fine.x,broad.x,.27);
    if(primaryOnly)return primary;
    return primary+mix(fine.y,broad.y,.23);
  }
  // Feather across the plume, preserving the longitudinal taper. The
  // transverse footprint narrows continuously as it approaches the coma.
  vec2 delta=uv-.5;
  vec2 side=vec2(-delta.y,delta.x)*(neo?.081:.069);
  float lod=max(3.4,level);
  vec2 edges=vec2(textureLod(field,uv+side,lod).b,textureLod(field,uv-side,lod).b);
  vec2 shoulders=exp2(edges*(255./9.))-1.;
  float envelope=.50*broad.x+.25*(shoulders.x+shoulders.y);
  return mix(fine.x,envelope,neo?.53:.47);
}

vec2 material(sampler2D field,vec2 uv,float level,bool refine,bool second,bool fan,bool neo,bool primaryOnly) {
  vec4 sampleMap=textureLod(field,uv,level);
  float raw=exp2(sampleMap.r*(255./9.))-1.;
  if(second){
    raw=shapeDust(field,uv,level,sampleMap.ba,fan,neo,primaryOnly);
  }else if(refine){
    // Resolve ridges against a broader envelope of the same releases.
    float wide=exp2(textureLod(field,uv,max(2.6,level)).r*(255./9.))-1.;
    float contrast=(raw-wide)/(raw+wide+1.);
    raw=raw*(.80+.66*contrast)+.20*wide;
  }
  return vec2(raw/8192.,sampleMap.g);
}

vec3 projectedGrains(vec2 p,float r,float pixel,bool fan,bool neo,bool refine,bool second,vec3 beam,bool primaryOnly){
  if(dustCoverage<=0. || r>=dustCoverage)return vec3(0.);
  vec2 q=.48*p*inversesqrt(max(1e-10,r));
  // Both knots already share a head-centered, anti-solar frame.
  vec2 scale=inversesqrt(dustRadii);
  vec2 level=max(vec2(0.),log2(190.*pixel*inversesqrt(max(.00001,r))*scale));
  vec2 a=material(earlierDust,.5+q*scale.x,level.x,refine,second,fan,neo,primaryOnly);
  vec2 b=material(laterDust,.5+q*scale.y,level.y,refine,second,fan,neo,primaryOnly);
  a*=1.-smoothstep(.95,1.,r/dustRadii.x);
  b*=1.-smoothstep(.95,1.,r/dustRadii.y);
  vec2 field=mix(a,b,dustBlend);
  float age=mix(a.g*a.r,b.g*b.r,dustBlend)/max(1e-8,field.r);
  // Fixed exposure per apparition, never a per-date stretched histogram.
  float value=field.r*(fan?.38:neo?.34:1.55);
  if(second && neo) value*=mix(.30,.88,smoothstep(.004,.26,value));
  vec3 received=value*beam;
  vec3 luminance=.34*pow(received,vec3(.43))*smoothstep(.0003,.005,received.g);
  luminance=luminance/(1.+1.13*luminance);
  float edge=smoothstep(0.,max(2.*pixel,.72*comaSigma.w),r);
  if(second) {
    float core=max(1.35*comaSigma.w,2.*pixel);
    edge=smoothstep(0.,core,r);
  }
  vec3 ivory=fan?vec3(1.,.862,.70):vec3(1.,.936,.822);
  if(dustGuide==1.) {
    // A logarithmic scale keeps recent releases legible. The gold midpoint
    // corresponds to 1/8 of the lookback (1 + 48/8 = sqrt(49)).
    age=log2(1.+48.*age)/log2(49.);
    ivory=mix(vec3(.11,.95,1.),vec3(1.,.72,.12),min(1.,2.*age));
    ivory=mix(ivory,vec3(1.,.13,.55),max(0.,2.*age-1.));
    luminance=1.2*pow(luminance,vec3(.62));
  }
  vec3 signal=ivory*luminance;
  if(dustGuide==2.)signal+=field.g*vec3(.05,.8,1.);
  if(dustGuide==3.)signal+=field.g*vec3(1.,.62,.07);
  if(dustGuide==4.){
    float width=max(.02,pixel);
    if(p.y>0.)signal+=softProfile(p.x/width)*vec3(.05,.8,1.);
    if(dot(p,reverseMotion)>0.)signal+=softProfile(dot(p,vec2(-reverseMotion.y,reverseMotion.x))/width)*vec3(1.,.42,.08);
  }
  return signal*edge;
}

// Separate plasma filaments. Branches diverge and thin downstream, with a
// traveling rarefaction. No pressure sorting or daughter grains here.
float refinedIon(vec2 p,float pixel,bool second){
  float y=p.y, extent=tailProfile.y;
  if(y<=0. || y>=1.18*extent)return 0.;
  float t=y/extent;
  float wave=1.21*y-ionPhase;
  float width=.026+.022*y+.028*t;
  float axis=.20*sin(.57*wave)+.18*sin(.73*wave+1.9)+.12*sin(2.1*wave);
  float x=p.x/width-axis;
  float fork=smoothstep(.065,.46,t);
  float sigma=sqrt(.058+pow(.48*pixel/width,2.));
  float filaments=softProfile(x/sigma)*(.81+.19*cos(wave));
  float left=.54*softProfile((x+(.53+fork)*(.8+.29*cos(.45*wave)))/sigma);
  float right=.44*softProfile((x-1.65*fork-.22*sin(.6*wave))/(1.28*sigma));
  if(second){
    // Keep a continuous spine. Short secondary threads thin independently
    // as rarefactions travel outward on the same appearance clock.
    left*= (1.-smoothstep(.24,.89,t))*(.76+.24*cos(.51*wave+.7));
    right*=smoothstep(.02,.18,t)*(1.-smoothstep(.43,1.02,t))*
      (.25+.67*smoothstep(-.85,.4,cos(.81*wave-1.1)));
  }
  filaments+=left;
  filaments+=right;
  float streamer=.33*softProfile(.62*x)+.23*filaments/sigma;
  float fade=1.-.46*fork*softProfile((sin(wave*.31)+.62)/.18);
  return fade*streamer*tailProfile.w*smoothstep(0.,.05,t)*exp(-1.25*t)*(1.-smoothstep(.58,1.18,t));
}

vec3 historicalLight(vec2 p,float r,float pixel,bool fan,bool neo,bool hale,bool refine,bool second){
  vec3 head=evolvingHead(p,r,pixel,hale,neo,refine);
  float plasmaLight=refine?refinedIon(p,pixel,second):ionLight(p,pixel);
  // Report the common physical age distribution, before II's display weights.
  bool styled=second && dustGuide!=1.;
  return head+projectedGrains(p,r,pixel,fan,neo,refine,styled,vec3(1.),dustGuide==5.)+plasmaLight*vec3(.25,.65,1.);
}
