// Solo timing trial only. Apply Adaptive once per cloud texel, then
// upscale with one bilinear read. Keep RGB and transmission together.
uniform sampler2D unfiltered;
uniform vec2 filterRadius;
uniform ivec2 filterModes;
void main(){
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(unfiltered,0)),guide;
  vec4 v=spatialLayer(unfiltered,uv,filterRadius.x,filterModes.x,spatialLeft,vec3(0.,1.,0.),guide);
  if(filterModes.x==2)v.rgb=sqrt(max(vec3(0.),v.rgb));
  gl_FragColor=v;
}
