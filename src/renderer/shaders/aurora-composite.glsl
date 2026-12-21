uniform sampler2D aurora;
uniform vec2 canvasSize;
uniform float halo;
uniform float gain;
uniform float glow;
uniform float saturation;

// Filter shoulders on both sides of each sample. A fixed angular footprint
// keeps softness stable across screen densities and inspection view offsets.
vec3 shoulder(vec2 uv,float level) {
  vec2 radius=.43*exp2(level)/vec2(textureSize(aurora,0));
  return .25*(textureLod(aurora,uv+radius,level).rgb+
              textureLod(aurora,uv-radius,level).rgb+
              textureLod(aurora,uv+vec2(-radius.x,radius.y),level).rgb+
              textureLod(aurora,uv+vec2(radius.x,-radius.y),level).rgb);
}

vec3 auroralLight(vec3 d, float mag) {
  vec2 uv=gl_FragCoord.xy/canvasSize;
  vec3 core=textureLod(aurora,uv,.5).rgb;
  vec3 field=core;
  if (glow>0.) {
    float level=halo+max(0.,glow-1.);
    vec3 soft=shoulder(uv,level-1.25)*.32+
      shoulder(uv,level+.6)*.17+shoulder(uv,level+2.2)*.13;
    field=mix(core,core*.38+soft,min(1.,glow));
  }
  float visible=smoothstep(0.,.09,d.y)*smoothstep(13.5,21.5,mag);
  vec3 energy=max(field,vec3(0.))*gain*visible;
  float brightness=dot(energy,vec3(.2126,.7152,.0722));
  return max(vec3(0.),mix(vec3(brightness),energy,saturation*(.79+.21*smoothstep(.003,.085,brightness))));
}
