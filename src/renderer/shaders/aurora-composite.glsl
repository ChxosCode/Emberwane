uniform sampler2D aurora;
uniform vec2 canvasSize;
uniform float halo;
uniform float gain;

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
  vec3 field=textureLod(aurora,uv,.5).rgb*.38+shoulder(uv,halo-1.25)*.32+
    shoulder(uv,halo+.6)*.17+shoulder(uv,halo+2.2)*.13;
  float visible=smoothstep(0.,.09,d.y)*smoothstep(13.5,21.5,mag);
  vec3 energy=max(field,vec3(0.))*gain*visible;
  float brightness=dot(energy,vec3(.2126,.7152,.0722));
  return mix(vec3(brightness),energy,.79+.21*smoothstep(.003,.085,brightness));
}
