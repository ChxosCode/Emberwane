// Mirrors simulation/clouds/field.ts. East, up, south in local km.
// Profiles: cumulus, stratocumulus, stratus, cirrus, cirrostratus.
uniform highp sampler3D billows;
uniform sampler2D weatherMap;
uniform vec4 decks[2]; // coverage, depth, base, extent
uniform vec4 form[2];  // family, inverse scale, advancing front flag, position
uniform vec3 offsets[10];
uniform vec4 aim[8];   // direction and radius
uniform vec4 mods[8];  // drift, strength (+cloud, -gap), softness
uniform ivec2 ranges;  // first high region, end
uniform float siteRadius;

float distanceToLayer(float height,float up){
  float b=siteRadius*up, c=height*(2.*siteRadius+height);
  return c/(sqrt(b*b+c)+b);
}
float levelAt(float up,float s,vec4 layer){
  float c=s*(s+2.*siteRadius*up);
  float h=c/(sqrt(siteRadius*siteRadius+c)+siteRadius);
  return clamp((h-layer.z)/layer.w,0.,1.);
}
vec2 limits(int k,float up,float stopKm){
  vec4 l=decks[k];
  return vec2(distanceToLayer(l.z,up), min(stopKm,distanceToLayer(l.z+l.w,up)));
}
vec4 pattern(vec2 uv){return textureLod(weatherMap,uv,0.);}

// A rounding error in the warp moves every downstream sample. Interpolate
// this coordinate field explicitly to avoid platform filter quantization.
vec2 displacementMap(vec2 uv){
  ivec2 n=textureSize(weatherMap,0);
  vec2 q=fract(uv)*vec2(n)-.5;
  ivec2 p=ivec2(floor(q))+n;
  vec2 f=fract(q);
  vec2 a=mix(texelFetch(weatherMap,p & (n-1),0).rg,texelFetch(weatherMap,(p+ivec2(1,0)) & (n-1),0).rg,f.x);
  vec2 b=mix(texelFetch(weatherMap,(p+ivec2(0,1)) & (n-1),0).rg,texelFetch(weatherMap,(p+1) & (n-1),0).rg,f.x);
  return mix(a,b,f.y);
}

#ifdef MORPHOLOGY
// Mirror simulation/clouds/formation.ts. All coordinates are spatial or
// anchored to the simulation clock. Neither viewer orientation nor frame
// history participates in the generator.
uniform int shapeModel;
uniform vec4 shapeLow; // development, clustering, variation, erosion
uniform vec3 shapeEdge; // lifecycle, shear, fine frequency
uniform vec4 shapeIce; // length, curvature, definition, frequency
uniform vec3 shapeMotion; // high shear, variation, lifecycle
uniform vec3 shapeOffset[4]; // low and high body/detail pairs
uniform vec3 shapeLocal[8];
uniform vec4 shapeCells; // cell offsets and frequency
uniform vec4 shapeRoll; // roll offsets, shear
uniform vec3 shapeCycle; // low growth, secondary growth, ice growth

float growthPulse(float t){
  return smoothstep(.06,.90,1.-abs(2.*fract(t)-1.));
}

#ifdef ARTISTIC_STUDY
#define ARTISTIC_BANK 1
// D.1.5. Matches simulation/clouds/artistic.ts. Reuse the ordinary uniform
// slots for the five wrapped octaves and the finest 3D edge pattern.
// The original Phase A textures were normalized 8-bit (/255) instead of
// the /256 half floats shared with the CPU observer.
const float artisticGain=256./255.;
float artisticBank(vec2 xy,float h,float amount,float front){
  vec2 shift=displacementMap(xy*(.43/12.)+offsets[0].xy)*artisticGain-.5;
  vec4 cloud=pattern(xy/12.+offsets[1].xy+.024*shift)*artisticGain;
  float fine=pattern(xy*.225+offsets[2].xy+.0648*shift).b*artisticGain;
  float rank=cloud.r+.115*(fine-.5)+.055*(cloud.a-.5);
  float mask=smoothstep(1.-amount-.1364,1.-amount+.31,rank);
  mask=mix(mask,1.,smoothstep(.88,1.,amount))*(.64+.36*cloud.b)*smoothstep(0.,.1,amount);
  if(form[0].z>0.)mask*=1.-smoothstep(-3.,3.,front+4.*shift.x);
  if(mask<=.001)return 0.;
  vec3 q=vec3(xy,.56*h)*.47;
  float body=textureLod(billows,q+offsets[3],0.).r*artisticGain-.5;
  float tuft=textureLod(billows,q*3.81+offsets[4],0.).r*artisticGain-.5;
  if(shapeModel==4){
    float mass=body+.52*tuft;
    float bottom=mass*.2,cap=.25+.86*mask+.27*mass;
    float column=mask*smoothstep(bottom,bottom+.12,h)*(1.-smoothstep(cap-.29,cap,h));
    float lace=textureLod(billows,q*12.5+shapeOffset[0],0.).r*artisticGain;
    float erosion=(mass-.06)*.96+(lace-.53)*.27;
    return max(0.,column+erosion*min(1.,column*2.15))*1.46;
  }
  float base=max(0.,.085-.2*body-.077*tuft+.065*(fine-.5));
  float age=growthPulse(shapeCycle.x+cloud.r)-.5;
  float cap=.21+(.7+.39*shapeLow.x)*mask+(.29+.23*shapeLow.z)*body+
    .13*tuft+.13*shapeEdge.x*age;
  float profile=smoothstep(base,base+.115,h)*(1.-smoothstep(cap-.23,cap,h))*
    (1.-smoothstep(.91,1.,h));
  if(profile==0.)return 0.;
  float column=mask*profile;
  float margin=1.-smoothstep(.14,.58,column);
  float lace=margin>0.?margin*(textureLod(billows,q*12.5+shapeOffset[0],0.).r*artisticGain-.555):0.;
  float detail=.77*body+.35*tuft+shapeLow.w*(.39*lace+.13*(fine-.5)-.091);
  return max(0.,column+detail*min(1.,column*2.4))*1.54;
}
#endif

float crown(vec2 q){
  ivec2 cell=ivec2(floor(q));
  float height=0.;
  for(int a=0;a<4;a++){
    ivec2 p=cell+ivec2(a&1,a>>1);
    ivec2 address=ivec2(p.x*7+p.y*16,p.y*47-p.x*13);
    vec4 id=texelFetch(weatherMap,(address&31)*15+ivec2(3,2),0);
    vec2 jitter=id.xy-.5;
    vec2 r=q-vec2(p)-jitter*.36;
    float life=mix(1.,growthPulse(shapeCycle.x+id.z),shapeEdge.x);
    float size=(.47+.18*shapeLow.y+.11*id.w)*(.84+.16*life);
    float primary=max(0.,1.-dot(r,r)/(size*size));
    vec2 t=r+vec2(jitter.y,-jitter.x)*.64;
    float bud=max(0.,1.-8.*dot(t,t));
    float growth=life*(1.+shapeLow.z*(id.w-.5)*.95);
    float branch=.51+.37*growthPulse(shapeCycle.y+id.w);
    height=max(height,growth*max(primary*(1.75-.75*primary),branch*bud*(1.7-.7*bud)));
  }
  return height;
}

float iceCloud(int f,vec2 uv,vec2 bend,float fine){
  float curve=pattern(bend).a-.5;
  float bundle=displacementMap(bend*vec2(2.,5.)).r-.5;
  float local=sin(6.28318530718*(5.*bend.x+7.*bend.y+shapeCycle.z+.38*shapeMotion.y*bundle));
  float sweep=(.018+.049*shapeIce.y+.036*shapeMotion.x)*curve+
    (.005+.081*shapeIce.y*shapeIce.y+.02*shapeMotion.x)*local*(.67+1.2*shapeMotion.y*bundle);
  float wave=(.15+.85*shapeMotion.y)*shapeMotion.z*(growthPulse(shapeCycle.z+fine)-.5);
  float a=uv.y+sweep+wave*.006;
  float trail=pattern(vec2(uv.x,a)).r;
  float strand=pattern(vec2(uv.x+.135,a*2.+trail*.009)).g;
  float hook=shapeModel==3?shapeIce.y*(sweep*.48+.013*(strand-.5)):0.;
  float fibre=pattern(vec2(uv.x,2.*(uv.y+sweep+hook)+wave*.012)).b;
  float shape=smoothstep(.18,.85,.49*trail+.26*strand+.16*fibre+.09*fine+.22*shapeMotion.y*bundle);
  float contrast=(.64+.72*shapeIce.z)*(.92+.16*shapeMotion.y);
  float lace=mix(.70,1.65*shape+.33*(fibre-.5)-.025,contrast);
  return f==4?(.64+.25*lace+.14*fine+(shapeModel==3?.12*curve:0.)):
    max(0.,lace+.18*wave);
}

float bankDensity(int f,vec2 xy,float h,float mask,float broad,float fine){
  if(mask<=0.)return 0.;
  if(f>=3){
    float plumes=iceCloud(f,xy*vec2(shapeIce.w,.36)+shapeOffset[2].xy,xy*vec2(.039,.011)+shapeOffset[3].xy,fine);
    return f==3?mask*max(0.,plumes-.61*(1.-mask)):mask*plumes;
  }
  #ifdef PROFILE_VOLUME
  // A vanishing envelope cannot contribute. Placed formations have
  // already been evaluated separately before this generated-bank call.
  if(h<=.029 || h>=1.)return 0.;
  #endif
  float body=textureLod(billows,vec3(xy*.325,h*.295)+shapeOffset[0],0.).r-.5;
  float small=textureLod(billows,vec3(xy*shapeEdge.z,h*.79)+shapeOffset[1],0.).r-.5;
  float edge=.58*small+.42*(fine-.5);
  float cycle=growthPulse(shapeCycle.x+broad)-.5;
  float variation=(.20+.8*shapeLow.z)*(body+.25*cycle*shapeEdge.x);
  float rough=f==2?.15:f==1?.65:1.;
  float base=.062+rough*(.04*body+.025*small);
  float floorMass=smoothstep(base,base+.078,h);
  #ifdef PROFILE_VOLUME
  if(floorMass==0.)return 0.;
  #endif
  float erosion=shapeLow.w*rough*(.23*edge-.046);
  float knead=(.22+.52*shapeLow.y)*variation+.055*edge;
  float taper=smoothstep(.01,1.,mask+erosion);
  float top;
  if(f==0&&shapeModel>1){
    float cells=crown(xy*shapeCells.z+shapeCells.xy);
    top=.115+taper*(.225+(.26+.54*shapeLow.x)*cells+.12*shapeLow.x+knead*.52);
  }else if(f==1&&shapeModel==3){
    float rolls=pattern(vec2(.04*(xy.x*1.08+xy.y*.54),.235*(xy.y-.5*xy.x))+shapeRoll.xy).r;
    top=.19+taper*(.25+.27*shapeLow.x+.27*rolls+knead*.52);
  }else if(f==2){
    top=.34+taper*(.35+.32*shapeLow.x+knead*(shapeModel==3?.19:.36));
  }else{
    top=.118+taper*((f==0?.38:.41)+.43*shapeLow.x+rough*knead);
  }
  float ceiling=1.-smoothstep(max(.018,top-.17+erosion),max(.025,top+erosion),h);
  float envelope=floorMass*ceiling*(1.-smoothstep(.91,1.,h));
  float column=f==0?(shapeModel>1?2.34:2.16):f==1?1.94:1.56;
  float mass=(column+rough*(.86*variation+.36*edge))*mask;
  return envelope*max(0.,mass+erosion);
}

#ifndef GENERATED_ONLY
float placedDensity(int f,vec3 seed,vec2 xy,float h,float soft){
  if(f>=3){
    vec2 p=vec2(xy.x,xy.y+xy.x*(seed.z-.5)*.7);
    float radius=length(p*vec2(1.,f==3?1.+shapeIce.x*1.2:1.));
    float value=iceCloud(f,p*vec2(shapeIce.w,.28)+seed.xy,xy*vec2(.07,.035)+seed.zx,seed.z);
    return (1.-smoothstep(1.-soft,1.,radius))*(.27+.82*value);
  }
  vec2 p=xy+(h-.24)*shapeEdge.y*(seed.xy-.5);
  p.y+=xy.x*(seed.z-.5)*.83;
  float body=textureLod(billows,vec3(.28*p,h*.31)+seed,0.).r-.5;
  float tuft=textureLod(billows,vec3(shapeEdge.z*p,h*.69)+seed.yzx,0.).r-.5;
  float t=growthPulse(shapeCycle.x+seed.z)-.5;
  float radial=length(p*vec2(.85+.41*seed.x,.91+.42*seed.y))+.12*(h-.32)*(h-.32)-.48*body-.26*shapeLow.w*tuft;
  float envelope=1.-smoothstep(1.-soft,1.,radial);
  float lobes=shapeModel>1&&f!=2?crown(p*shapeCells.z*.56+4.*seed.xy):.47+body;
  float height=(f==2?.62:.27)+.32*shapeLow.x+.17*body+
    (f==2?.025:.13)*shapeEdge.x*t+(.36+.34*shapeLow.z)*lobes;
  float peak=height*(1.-.72*radial*radial)+.13*shapeLow.w*tuft;
  float base=.06+.033*body;
  return 1.55*envelope*smoothstep(base,base+.088,h)*(1.-smoothstep(peak-.13,peak+.04,h))*(1.-smoothstep(.92,1.,h));
}
#endif
#endif

float density(int k,vec2 p,float h){
  vec4 l=decks[k],profile=form[k];
  if(l.y<=0.)return 0.;
#ifdef UNIFORM_SLAB
  return 1.;
#endif
  float added=0.,opening=1.;
  #ifndef GENERATED_ONLY
  int start=k==0?0:ranges.x;
  int end=k==0?ranges.x:ranges.y;
  for(int n=start;n<end;n++){
    vec4 a=aim[n], b=mods[n];
    vec2 center=a.xz*distanceToLayer(l.z+(b.z<0.?h:.5)*l.w,a.y)+b.xy;
    vec2 local=(p-center)/a.w;
    float radial=length(local);
    if(radial>1.5)continue;
    #ifdef MORPHOLOGY
    if(b.z>0.){
      float fade=1.-smoothstep(1.35,1.5,radial);
      added=max(added,fade*b.z*placedDensity(int(profile.x),shapeLocal[n],local,h,b.w));
      continue;
    }
    #else
    if(b.z>0.){
      float body=textureLod(billows,vec3(.27*local+vec2(.14,.65),h*.42+.36),0.).r-.5;
      float tuft=textureLod(billows,vec3(.81*local+vec2(.15,.31),h*.73),0.).r-.5;
      radial+=.38*(h-.32)*(h-.32)-.42*body-.18*tuft;
      radial=max(radial,.8*h-.24-.47*body);
    }
    #endif
    float v=abs(b.z)*(1.-smoothstep(1.-b.w,1.,radial));
    if(b.z<0.)opening*=1.-v;
    else added=max(added,v);
  }
  #endif
  if(opening==0.||(added==0.&&l.x==0.))return 0.;
  int f=int(profile.x);
  #ifdef MORPHOLOGY
  if(l.x==0.)return opening*added;
  if(k==0)p+=(h-.14)*shapeRoll.zw/profile.y;
  #ifdef ARTISTIC_BANK
  if(shapeModel>=4 && k==0)
    return opening*max(added,artisticBank(p*profile.y,h,l.x,p.x-profile.w));
  #endif
  #endif
  vec2 xy=p*profile.y;
  if(f==3)xy=mat2(.8,.6,-.6,.8)*xy*vec2(.68,1.65);
  int j=5*k;
  vec2 warp=displacementMap(xy*.019+offsets[j].xy)-.5;
  vec4 map=pattern(xy*.074+offsets[j+1].xy+warp*.029);
  float fine=pattern(xy*.221+offsets[j+2].xy+warp*.062).b;
  float broad=k==1?map.g:map.r;
  float edge=f==2||f==4?.21:f==1?.135:.105;
  float mask=smoothstep(1.-l.x-edge,1.-l.x+edge,broad+.093*(fine-.5));
  float cover=mix(mask,1.,smoothstep(.90,1.,l.x))*smoothstep(0.,.08,l.x);
  if(profile.z>0.)cover*=1.-smoothstep(-3.,3.,p.x-profile.w+4.*warp.x);
  #ifdef MORPHOLOGY
  if(f==3){
    float margin=smoothstep(.66-l.x,1.34-l.x,broad)*smoothstep(0.,.08,l.x);
    cover=mix(cover,margin,shapeModel==3?.96:.6);
  }
  return opening*max(added,bankDensity(f,xy,h,cover,broad,fine));
  #else
  cover=max(cover,added);
  if(cover<=0.)return 0.;
  if(k==1)return opening*cover*(f==3?.19+.8*fine+.21*broad:.68+.22*broad+.15*fine);
  float mass=textureLod(billows,vec3(xy*.19,h*.235)+offsets[j+3],0.).r-.5;
  float detail=textureLod(billows,vec3(xy*.79,h*.68)+offsets[j+4],0.).r-.5;
  float lobes=mass+.39*detail;
  float rough=f==2?.18:f==1?.68:1.;
  float bottom=.055+rough*lobes*.093;
  float top=(f==2?.94:f==1?.65+.26*cover:.32+.56*cover)+rough*(.46*lobes+.21*(broad-.5));
  float shape=cover*smoothstep(bottom,bottom+.098,h)*(1.-smoothstep(top-.245,min(1.,top),h));
  return opening*max(0.,shape+rough*(lobes*.98+.32*(fine-.5))*min(1.,shape*2.2))*1.48;
  #endif
}

float depthAlong(int k,vec3 d,float stopKm,int steps){
  vec4 l=decks[k];
  if(l.y==0.)return 0.;
  vec2 range=limits(k,d.y,stopKm);
  if(range.y<=range.x)return 0.;
  int count=k==1?1:steps;
  float stride=(range.y-range.x)/float(count),sum=0.;
  for(int i=0;i<count;i++){
    float s=range.x+(float(i)+.5)*stride;
    sum+=density(k,s*d.xz,levelAt(d.y,s,l));
  }
  return sum*l.y*stride/l.w;
}

float beamAt(vec3 d,float stopKm,int steps){
  return exp(-depthAlong(0,d,stopKm,steps)-depthAlong(1,d,stopKm,1));
}
