varying vec3 ray;
uniform sampler2D original;
uniform sampler2D dome;
uniform sampler2D layerLeft;
uniform sampler2D layerRight;
uniform vec2 imageSize;
uniform float divider;
uniform bool leftOriginal;
uniform bool rightOriginal;
uniform bool showAir;
uniform bool hasCloud;

// The native backdrop contains the real disks, stars, aurora and flight.
// Substitute just its broad solar color term, then combine weather in linear
// display light. This visual study does not alter flight photometry.
vec3 solarStudy(vec3 d,float h){
  float az=dot(d.xz,d.xz)<1e-9||dot(sun.xz,sun.xz)<1e-9?0.:
    acos(clamp(dot(normalize(d.xz),normalize(sun.xz)),-1.,1.))/3.14159265;
  vec2 size=vec2(textureSize(dome,0));
  return texture2D(dome,(sqrt(vec2(az,h))*(size-1.)+.5)/size).rgb;
}
// A narrow reconstruction filter also limits sparkle from thin
// silhouettes in the distance. Keep it inside the comparison scissor.
vec4 filtered(sampler2D layer,vec2 uv){
  vec2 r=vec2(.67)/vec2(textureSize(layer,0));
  return .25*(texture2D(layer,uv+r)+texture2D(layer,uv-r)
           +texture2D(layer,uv+vec2(-r.x,r.y))+texture2D(layer,uv+vec2(r.x,-r.y)));
}
void main(){
  vec2 uv=gl_FragCoord.xy/imageSize;
  vec4 nativeSky=texelFetch(original,ivec2(gl_FragCoord.xy),0);
  bool right=uv.x>=divider;
  if(right?rightOriginal:leftOriginal){gl_FragColor=nativeSky;return;}
  vec3 d=normalize(ray);
  float h=max(0.,d.y);
  vec4 background=skyAt(d);
  vec3 diffuse=nightAir(background,h,1.-exp(-.45*lossAt(h)));
  if(showAir && sun.y>-.19){
    float influence=smoothstep(-.19,-.04,sun.y)*background.b;
    vec3 legacy=solarAir(d,h,1.-exp(-.45*lossAt(h)),smoothstep(-.095,.148,sun.y));
    vec3 study=solarStudy(d,h);
    nativeSky.rgb=clamp(nativeSky.rgb+influence*(study-legacy),0.,1.);
    diffuse=mix(diffuse,mix(legacy,study,smoothstep(-.19,-.04,sun.y)),background.b);
  }
  if(!hasCloud||d.y<=0.){gl_FragColor=nativeSky;return;}
  vec4 cloud=right?filtered(layerRight,uv):filtered(layerLeft,uv);
  // Air in front of the cloud remains visible. With a grazing sightline
  // the cloudy region merges into the hazy background at the horizon.
  float fade=1.-exp(-.048/max(.001,h));
  float proximity=1.-smoothstep(.035,.18,h);
  fade=mix(fade,1.,proximity*.55);
  vec3 clear=sRGBTransferEOTF(nativeSky).rgb;
  vec3 light=clear*cloud.a+mix(cloud.rgb*cloud.rgb,sRGBTransferEOTF(vec4(diffuse,1.)).rgb*(1.-cloud.a),fade);
  gl_FragColor=sRGBTransferOETF(vec4(light,1.));
}
