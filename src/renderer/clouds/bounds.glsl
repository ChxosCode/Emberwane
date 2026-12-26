// Low layer only. A false return reserves the entire interval for the
// marcher. No probe of a single density value can certify an empty span.
uniform highp sampler2D broadMax;
uniform float warpSlope;

// The rectangle of generated coordinates includes height-dependent lean.
// Bound its warp using the maximum periodic change per input texel. Since
// the warp is bilinear, directional derivatives cannot exceed that bound
// even between texels. Clamp the excursion to the full displacement range.
bool emptyFootprint(vec2 center,vec2 extent,float threshold,vec3 rates,float gain,float margin){
  int size=textureSize(weatherMap,0).x;
  float n=float(size);
  vec2 warp=displacementMap(center*rates.x+offsets[0].xy)*gain-.5;
  float change=min(1.,warpSlope*gain*n*rates.x*(extent.x+extent.y)+.0001);
  vec2 base=(center*rates.y+offsets[1].xy+warp*rates.z)*n-.5;
  vec2 radius=(extent*rates.y+change*rates.z)*n+.05;
  // Include both neighbors of every possible broad lookup. Keep unwrapped
  // coordinates until choosing a block size, including across negative UVs.
  ivec2 lo=ivec2(floor(base-radius)),hi=ivec2(floor(base+radius))+1;
  ivec2 diff=hi-lo;
  int width=max(diff.x,diff.y);
  if(width>=size)return false;
  int mip=int(log2(float(width)+.25));
  if((2<<mip)<=width||(2<<mip)>size)return false;
  // Blocks span 2^(mip+1) source texels, so at most two per dimension.
  ivec2 a=(lo&(size-1))>>(mip+1),b=(hi&(size-1))>>(mip+1);
  float peak=max(max(texelFetch(broadMax,a,mip).r,texelFetch(broadMax,b,mip).r),
                 max(texelFetch(broadMax,ivec2(a.x,b.y),mip).r,
                     texelFetch(broadMax,ivec2(b.x,a.y),mip).r));
  return peak+margin<threshold;
}

bool emptySpan(vec3 d,float startKm,float endKm,bool hierarchy){
  #ifdef UNIFORM_SLAB
  return false;
  #endif
  vec4 l=decks[0],profile=form[0];
  // The height and coverage bounds below apply only to upward low-deck
  // rays and the three current liquid families.
  if(d.y<0.||profile.x<0.||profile.x>2.||endKm<startKm)return false;
  vec2 a=d.xz*startKm,b=d.xz*endKm;
  float h1=levelAt(d.y,endKm,l);
  // The artistic banks may occupy the very bottom of the layer.
  // Earlier models have positive minima, including placed formations.
  #ifdef ARTISTIC_BANK
  if(shapeModel<4 && h1<.029)return true;
  #elif defined(MORPHOLOGY)
  if(h1<.029)return true;
  #else
  if(h1<.008)return true;
  #endif
  #ifndef GENERATED_ONLY
  // Additions are tested before generated weather. Their exact density
  // (and any overlapping clearing) is still evaluated inside this envelope.
  vec2 delta=b-a;
  for(int i=0;i<ranges.x;i++){
    vec4 m=mods[i];
    if(m.z<=0.)continue;
    vec4 r=aim[i];
    vec2 p=r.xz*distanceToLayer(l.z+.5*l.w,r.y)+m.xy-a;
    float t=clamp(dot(p,delta)/max(1.e-12,dot(delta,delta)),0.,1.);
    vec2 q=p-delta*t;
    float radius=1.5*r.w+.002;
    if(dot(q,q)<=radius*radius)return false;
  }
  #endif
  if(l.x<=0.)return true;
  vec2 center=.5*(a+b),extent=.5*abs(b-a)+.002;
  #ifdef MORPHOLOGY
  float h0=levelAt(d.y,startKm,l);
  vec2 lean=shapeRoll.zw/profile.y;
  center+=(.5*(h0+h1)-.14)*lean;
  extent+=.5*abs(h1-h0)*abs(lean);
  #endif
  // The front is zero past +3 km with at most 2 km warp in either direction.
  if(profile.z>0. && center.x-extent.x>profile.w+5.)return true;
  #ifdef ARTISTIC_BANK
  if(shapeModel>=4){
    // Phase A fills the mask past 88% and samples a /255 warp. Account for
    // both extra channels in rank, whose maximum contribution is .085.
    if(!hierarchy||warpSlope<0.||l.x>=.88)return false;
    return emptyFootprint(center*profile.y,extent*profile.y,1.-l.x-.1364,
                          vec3(.43/12.,1./12.,.024),artisticGain,.09);
  }
  #endif
  // Beyond 90% coverage the mask fills independently of its broad texels.
  if(!hierarchy||warpSlope<0.||l.x>=.90)return false;
  float edge=profile.x==2.?.21:profile.x==1.?.135:.105;
  // fine is at most one, so .093*(fine-.5) adds at most .0465.
  return emptyFootprint(center*profile.y,extent*profile.y,1.-l.x-edge,
                        vec3(.019,.074,.029),1.,.05);
}
