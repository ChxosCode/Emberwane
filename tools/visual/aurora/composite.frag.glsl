varying vec3 ray;
uniform sampler2D backdrop;
uniform sampler2D aurora;
uniform float auroraPower;
uniform vec2 canvasSize;
uniform float halo;

// Sample a broad shoulder around the thin rays. Make its size follow
// angular resolution rather than the device's CSS pixel density.
vec3 shoulder(vec2 uv,float level) {
  vec2 radius = .43*exp2(level)/vec2(textureSize(aurora,0));
  return .25 * (textureLod(aurora,uv+radius,level).rgb +
                textureLod(aurora,uv-radius,level).rgb +
                textureLod(aurora,uv+vec2(-radius.x,radius.y),level).rgb +
                textureLod(aurora,uv+vec2(radius.x,-radius.y),level).rgb);
}

void main(){
  vec4 base = texelFetch(backdrop,ivec2(gl_FragCoord.xy),0);
  vec3 d = normalize(ray);
  if (d.y<=0.) { gl_FragColor=base;return; }
  vec3 linear=sRGBTransferEOTF(base).rgb;
  float mag = skyAt(d).r;
  if (auroraPower>0.) {
    vec2 uv=gl_FragCoord.xy/canvasSize;
    vec3 field=textureLod(aurora,uv,.5).rgb*.38 + shoulder(uv,halo-1.25)*.32 +
      shoulder(uv,halo+.6)*.17 + shoulder(uv,halo+2.2)*.13;
    float visible=smoothstep(0.,.09,d.y)*smoothstep(13.5,21.5,mag);
    vec3 energy=max(field,vec3(0.))*auroraPower*visible;
    float brightness=dot(energy, vec3(.2126,.7152,.0722));
    energy=mix(vec3(brightness),energy,.79+.21*smoothstep(.003,.085,brightness));
    linear=1.-(1.-linear)*exp(-energy);
  }
  if(flashScale>0.){
    vec4 flash=flashAt(d);
    if(flash.a>0.){
      vec3 tint=flash.rgb/flash.a;
      float lo=min(tint.r,min(tint.g,tint.b));
      tint=mix(vec3(1.),tint,.65/max(1.,1.-lo));
      linear=1.-(1.-linear)*exp2(-.021*flashStops(mag,flash.a)*tint);
    }
  }
  gl_FragColor=sRGBTransferOETF(vec4(linear,1.));
}
