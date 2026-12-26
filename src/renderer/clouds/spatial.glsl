// C.5.4.4a only. RGB already carries opacity. Alpha stores remaining
// transmission. Every operation below uses the same convex weights for
// all four channels. Never filter the sky, a sharp source or a prior frame.
#if defined(PROFILE_SOLO) || defined(PROFILE_FILTER)
const int spatialView=0;
#else
uniform int spatialView;
#endif
uniform vec4 spatialLeft,spatialRight; // method, strength, sensitivity, reserved

vec4 cloudTap(sampler2D tex,vec2 uv,int encoding){
  vec4 tap=textureLod(tex,uv,0.);
  if(encoding==2){
    ivec2 size=textureSize(tex,0);
    tap.rgb=decodedBilinear(tex,uv*vec2(size)-.5,size-1);
  }
  return tap;
}
float separation(vec4 a,vec4 b){
  vec4 diff=abs(a-b);
  return max(diff.a,dot(diff.rgb,vec3(.213,.715,.072)));
}
float affinity(vec4 a,vec4 b,float t,float scale){
  float delta=scale*max(abs(a.a-t),.4*separation(a,b));
  return 1./(1.+delta*delta);
}
vec4 spatialLayer(sampler2D tex,vec2 uv,float radius,int encoding,vec4 settings,vec3 direction,
                  out vec2 guide){
  guide=vec2(0.);
  vec2 size=vec2(textureSize(tex,0));
  if(spatialView==1||spatialView==5){
    vec4 raw=texelFetch(tex,min(ivec2(uv*size),ivec2(size)-1),0);
    if(encoding==2)raw.rgb*=raw.rgb;
    return raw;
  }
  int filterId=int(settings.x);
  if((filterId==0||settings.y==0.) && spatialView!=4)
    return filteredLayer(tex,uv,radius,encoding);
  vec2 r=radius/size;
  vec4 a=cloudTap(tex,uv+r,encoding),b=cloudTap(tex,uv-r,encoding);
  vec4 c=cloudTap(tex,uv+vec2(-r.x,r.y),encoding);
  vec4 e=cloudTap(tex,uv+vec2(r.x,-r.y),encoding);
  vec4 base=.25*(a+b+c+e);
  float low=min(min(a.a,b.a),min(c.a,e.a));
  float high=max(max(a.a,b.a),max(c.a,e.a));
  guide.x=high-low;
  if(spatialView==4||filterId==0||settings.y==0.)return base;
  float change=max(high-low,max(separation(a,b),separation(c,e)));
  float threshold=mix(.32,.035,settings.z);
  if(change==0.)return base;
  if(filterId==1){
    // A broad, balanced cross reduces independent sampling error. Fade
    // back to the inner footprint on a coherent edge. Opposite-corner
    // disagreement is evidence of noise rather than a consistent slope.
    float slope=max(separation(a+c,b+e),separation(a+e,b+c))*.5;
    float noise=.5*separation(a+b,c+e);
    float edge=smoothstep(.35*threshold,2.*threshold,max(0.,slope-noise));
    vec2 crossRadius=2.45*r;
    vec2 x=vec2(crossRadius.x,0.),y=vec2(0.,crossRadius.y);
    vec4 wide=.25*(cloudTap(tex,uv+x,encoding)+cloudTap(tex,uv-x,encoding)+
                   cloudTap(tex,uv+y,encoding)+cloudTap(tex,uv-y,encoding));
    float varied=smoothstep(0.,.04,change);
    return mix(base,wide,settings.y*varied*mix(.68,.22,edge));
  }
  #if defined(PROFILE_FILTER) || defined(PROFILE_SOLO)
  return base;
  #else
  vec4 center=cloudTap(tex,uv,encoding);
  low=min(low,center.a);
  high=max(high,center.a);
  float edge=smoothstep(.15*threshold,threshold,max(change,high-low));
  float t=center.a;
  if(filterId==3 && high-low>threshold){
    // Only a material transition earns a short independent trace. Its
    // transmission guides the weights, never replaces the sharp beam.
    guide.y=settings.y*smoothstep(threshold,threshold+.25,high-low);
    float target=beamAt(direction,1e5,32);
    t=mix(t,clamp(target,low,high),guide.y);
  }
  float scale=mix(3.,18.,settings.z);
  float wc=2.*affinity(center,center,t,scale);
  vec4 w=vec4(affinity(a,center,t,scale),affinity(b,center,t,scale),
              affinity(c,center,t,scale),affinity(e,center,t,scale));
  vec4 filtered=(wc*center+w.x*a+w.y*b+w.z*c+w.w*e)/(wc+dot(w,vec4(1.)));
  return mix(base,filtered,settings.y*edge);
  #endif
}
