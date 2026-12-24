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
    if(b.z>0.){
      float body=textureLod(billows,vec3(.27*local+vec2(.14,.65),h*.42+.36),0.).r-.5;
      float tuft=textureLod(billows,vec3(.81*local+vec2(.15,.31),h*.73),0.).r-.5;
      radial+=.38*(h-.32)*(h-.32)-.42*body-.18*tuft;
      radial=max(radial,.8*h-.24-.47*body);
    }
    float v=abs(b.z)*(1.-smoothstep(1.-b.w,1.,radial));
    if(b.z<0.)opening*=1.-v;
    else added=max(added,v);
  }
  #endif
  if(opening==0.||(added==0.&&l.x==0.))return 0.;
  int f=int(profile.x);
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
