// 512² direction fields. R log surface brightness, G light-weighted age,
// B equal-release guides, A equal-beta guides. Never blend encoded intensities.
uniform sampler2D earlierDust, laterDust;
uniform float dustCoverage, dustBlend, dustGuide;
uniform vec2 reverseMotion, dustRadii;

vec4 material(sampler2D field,vec2 uv,float level,bool refine) {
  vec4 sampleMap=textureLod(field,uv,level);
  float raw=exp2(sampleMap.r*(255./9.))-1.;
  if(refine){
    // Resolve ridges against a broader envelope of the same releases.
    float wide=exp2(textureLod(field,uv,max(2.6,level)).r*(255./9.))-1.;
    float contrast=(raw-wide)/(raw+wide+1.);
    raw=raw*(.80+.66*contrast)+.20*wide;
  }
  return vec4(raw/8192.,sampleMap.g,sampleMap.ba);
}

vec3 projectedGrains(vec2 p,float r,float pixel,bool fan,bool neo,bool refine){
  if(dustCoverage<=0. || r>=dustCoverage)return vec3(0.);
  vec2 q=.48*p*inversesqrt(max(1e-10,r));
  // Both knots already share a head-centered, anti-solar frame.
  vec2 scale=inversesqrt(dustRadii);
  vec2 level=max(vec2(0.),log2(190.*pixel*inversesqrt(max(.00001,r))*scale));
  vec4 a=material(earlierDust,.5+q*scale.x,level.x,refine);
  vec4 b=material(laterDust,.5+q*scale.y,level.y,refine);
  a*=1.-smoothstep(.95,1.,r/dustRadii.x);
  b*=1.-smoothstep(.95,1.,r/dustRadii.y);
  vec4 field=mix(a,b,dustBlend);
  float age=mix(a.g*a.r,b.g*b.r,dustBlend)/max(1e-8,field.r);
  // Fixed exposure per apparition, never a per-date stretched histogram.
  float value=field.r*(fan?.38:neo?.34:1.55);
  float luminance=.34*pow(value,.43)*smoothstep(.0003,.005,value);
  luminance=luminance/(1.+1.13*luminance);
  float edge=smoothstep(0.,max(2.*pixel,.72*comaSigma.w),r);
  vec3 ivory=fan?vec3(1.,.862,.70):vec3(1.,.936,.822);
  if(dustGuide==1.) {
    // A logarithmic scale keeps recent releases legible. The gold midpoint
    // corresponds to 1/8 of the lookback (1 + 48/8 = sqrt(49)).
    age=log2(1.+48.*age)/log2(49.);
    ivory=mix(vec3(.11,.95,1.),vec3(1.,.72,.12),min(1.,2.*age));
    ivory=mix(ivory,vec3(1.,.13,.55),max(0.,2.*age-1.));
    luminance=1.2*pow(luminance,.62);
  }
  vec3 signal=ivory*luminance;
  if(dustGuide==2.)signal+=field.b*vec3(.05,.8,1.);
  if(dustGuide==3.)signal+=field.a*vec3(1.,.62,.07);
  if(dustGuide==4.){
    float width=max(.02,pixel);
    if(p.y>0.)signal+=softProfile(p.x/width)*vec3(.05,.8,1.);
    if(dot(p,reverseMotion)>0.)signal+=softProfile(dot(p,vec2(-reverseMotion.y,reverseMotion.x))/width)*vec3(1.,.42,.08);
  }
  return signal*edge;
}

// Separate plasma filaments. Branches diverge and thin downstream, with a
// traveling rarefaction. No pressure sorting or daughter grains here.
float refinedIon(vec2 p,float pixel){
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
  filaments+=.54*softProfile((x+(.53+fork)*(.8+.29*cos(.45*wave)))/sigma);
  filaments+=.44*softProfile((x-1.65*fork-.22*sin(.6*wave))/(1.28*sigma));
  float streamer=.33*softProfile(.62*x)+.23*filaments/sigma;
  float fade=1.-.46*fork*softProfile((sin(wave*.31)+.62)/.18);
  return fade*streamer*tailProfile.w*smoothstep(0.,.05,t)*exp(-1.25*t)*(1.-smoothstep(.58,1.18,t));
}

vec3 historicalLight(vec2 p,float r,float pixel,bool fan,bool neo,bool hale,bool refine){
  vec3 head=evolvingHead(p,r,pixel,hale,neo,refine);
  float plasmaLight=refine?refinedIon(p,pixel):ionLight(p,pixel);
  return head+projectedGrains(p,r,pixel,fan,neo,refine)+plasmaLight*vec3(.25,.65,1.);
}
