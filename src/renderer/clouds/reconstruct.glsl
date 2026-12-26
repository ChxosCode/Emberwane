// The footprint is identical on both sides. Alpha is always reconstructed
// with the original four hardware-filtered taps, including on RGBA8.
vec4 reconstruct(sampler2D tex,vec2 uv,float radius){
  vec2 r=vec2(radius)/vec2(textureSize(tex,0));
  return .25*(textureLod(tex,uv+r,0.)+textureLod(tex,uv-r,0.)+
    textureLod(tex,uv+vec2(-r.x,r.y),0.)+textureLod(tex,uv+vec2(r.x,-r.y),0.));
}

#ifdef RECONSTRUCTION_STUDY
vec3 decodeTexel(sampler2D tex,ivec2 at,ivec2 last){
  vec3 encoded=texelFetch(tex,clamp(at,ivec2(0),last),0).rgb;
  return encoded*encoded;
}

// Decoding the output of textureLod would still blend four square roots.
// Decode each neighbor first, matching the texture's clamp-to-edge rule.
vec3 decodedBilinear(sampler2D tex,vec2 p,ivec2 last){
  ivec2 at=ivec2(floor(p));
  vec2 f=fract(p);
  vec3 lo=mix(decodeTexel(tex,at,last),decodeTexel(tex,at+ivec2(1,0),last),f.x);
  vec3 hi=mix(decodeTexel(tex,at+ivec2(0,1),last),decodeTexel(tex,at+ivec2(1),last),f.x);
  return mix(lo,hi,f.y);
}

vec4 filteredLayer(sampler2D tex,vec2 uv,float radius,int method){
  vec4 layer=reconstruct(tex,uv,radius);
  if(method==0)layer.rgb*=layer.rgb;
  if(method==2){
    ivec2 size=textureSize(tex,0),last=size-1;
    vec2 p=uv*vec2(size)-.5;
    vec2 r=vec2(radius),other=vec2(-radius,radius);
    layer.rgb=.25*(decodedBilinear(tex,p+r,last)+decodedBilinear(tex,p-r,last)+
      decodedBilinear(tex,p+other,last)+decodedBilinear(tex,p-other,last));
  }
  return layer;
}
#endif
