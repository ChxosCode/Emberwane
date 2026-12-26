// Single previous diffuse cloud image. The camera has no translation.
// Alpha is transmission, RGB is premultiplied cloud + foreground light.
uniform sampler2D previousCloud;
uniform mat4 previousClip;
uniform vec2 previousLimits;
uniform float temporalWeight;
uniform vec4 temporalWind;
uniform bool temporalMoving;
uniform int temporalMap;

vec4 readCloud(vec2 uv,vec2 size){
  if(storeLinear)return textureLod(previousCloud,uv,0.);
  // Decode each byte texel before interpolation, including across a
  // translucent edge. Transmission is linear on both formats.
  vec2 p=uv*size-.5;
  ivec2 i=ivec2(floor(p)),end=ivec2(size)-1;
  vec2 f=fract(p);
  vec4 v=vec4(0.);
  for(int k=0;k<4;k++){
    ivec2 o=ivec2(k&1,k>>1);
    vec4 q=texelFetch(previousCloud,clamp(i+o,ivec2(0),end),0);
    vec2 w=mix(1.-f,f,vec2(o));
    v+=w.x*w.y*vec4(q.rgb*q.rgb,q.a);
  }
  return v;
}

float maximumChannel(vec4 v){return max(max(v.r,v.g),max(v.b,v.a));}

float reuseCloud(vec3 d,float lowBeam,vec4 fresh,out vec4 old){
  old=fresh;
  if(temporalWeight<=0.||fresh.a>=.9999)return 0.;
  float low=1.-lowBeam,high=lowBeam-fresh.a;
  // Moving decks share one image. Avoid assigning a common velocity
  // where both contribute appreciably, even on the camera-only trial.
  if(temporalMoving && min(low,high)>.025)return 0.;
  // Retain the independent full-resolution disk and compact source glow.
  if((sunRadius>0. && distance(d,sun)<.06)||
     (moonRadius>0. && distance(d,moon)<.03))return 0.;
  vec3 prior=d;
  vec2 drift=low>=high?temporalWind.xy:temporalWind.zw;
  if(dot(drift,drift)>0.){
    vec4 l=low>=high?decks[0]:decks[1];
    float km=distanceToLayer(l.z+.5*l.w,d.y);
    prior.xz-=drift/max(km,.001);
  }
  vec4 clip=previousClip*vec4(prior,0.);
  if(clip.w<=0.)return 0.;
  vec2 uv=.5+.5*clip.xy/clip.w;
  vec2 size=vec2(textureSize(previousCloud,0)),pixel=uv*size;
  if(dot(drift,drift)>0.){
    vec4 still=previousClip*vec4(d,0.);
    if(still.w<=0. || length((uv-.5-.5*still.xy/still.w)*size)>1.5)return 0.;
  }
  // Every bilinear neighbor must be backed by the previous scissor.
  if(pixel.x<previousLimits.x+.5||pixel.x>previousLimits.y-.5||
     pixel.y<.5||pixel.y>size.y-.5)return 0.;
  old=readCloud(uv,size);
  if(old.a>=.9999)return 0.;
  vec4 delta=abs(old-fresh);
  float opacity=1.-smoothstep(.04,.28,delta.a);
  float color=1.-smoothstep(.025,.18,maximumChannel(vec4(delta.rgb,0.)));
  return temporalWeight*opacity*color;
}

vec4 resolveCloud(vec3 d,float lowBeam,vec4 fresh){
  vec4 old;
  float weight=reuseCloud(d,lowBeam,fresh,old);
  vec4 result=mix(fresh,old,weight);
  if(temporalMap!=0){
    float value=temporalMap==1?weight:temporalMap==2?(weight>0.?0.:1.):
        min(1.,10.*maximumChannel(abs(result-fresh)));
    return vec4(vec3(value),1.);
  }
  if(!storeLinear)result.rgb=sqrt(max(vec3(0.),result.rgb));
  return result;
}
