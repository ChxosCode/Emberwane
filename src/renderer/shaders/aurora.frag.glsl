varying vec2 parcel;
varying vec3 energy;
uniform sampler2D turbulence;
uniform vec4 evolution;
uniform float activity;
uniform float detail;
uniform float storageScale;
uniform float quiet;
uniform float edgeWidth;
uniform float rayDensity;
uniform float rayDefinition;
uniform bool customPalette;
uniform vec3 primaryTint;
uniform vec3 upperTint;
uniform vec3 lowerTint;

float sq(float x) { return x*x; }
vec4 noiseAt(float x, float y) {
  vec2 p = vec2(x,y);
  vec2 f = fract(p);
  return textureLod(turbulence, (floor(p)+f*f*(3.-2.*f)+.5)/256., 0.);
}

void main() {
  // The entire oval spans 64 material units. All noise frequencies are
  // multiples of four so there is no texture seam around magnetic north.
  float u=parcel.x;
  float width=length(vec2(dFdx(u),dFdy(u)));
  float cover=1.-smoothstep(.018,.09,width);
  if(cover==0. || dot(energy,vec3(1.))<.00004) discard;
  vec4 drift=noiseAt(8.*u,evolution.x);
  vec4 island=noiseAt(4.*u+drift.b,evolution.x+37.);
  float h=parcel.y;
  float z=h-(100.+7.*(island.g-.5)+4.*(drift.r-.5));
  // Coherent ray bundles. Fine strands ride the larger moving folds and
  // fade towards their mean when the camera or transport cannot resolve them.
  float q=u+.041*drift.a+.021*island.g+.000058*z*(drift.b-.5);
  vec4 column=noiseAt(32.*q,evolution.y);
  vec4 pleat=noiseAt(104.*q+.92*column.b,evolution.z);
  vec4 strand=noiseAt(332.*q+1.3*pleat.a,evolution.w);
  vec4 hair=noiseAt(732.*q+1.85*strand.b,evolution.w+79.);
  float fine=detail*(1.-smoothstep(.0009,.007,width));
  // Blend octaves instead of scaling the domain. Both ends of the oval
  // still agree when the user stops halfway between two densities.
  float comb=1.34*sq(strand.r)+.71*sq(hair.g);
  if(rayDensity>1.) {
    float thread=noiseAt(1288.*q+hair.r,evolution.w+104.).g;
    comb=mix(comb,1.1*sq(hair.g)+.94*sq(thread),rayDensity-1.);
  }
  float filament=mix(.62,comb,fine);
  float rays=.10+1.34*sq(.58*pleat.g+.42*column.r)+(.38+1.25*pleat.a)*filament;
  float beam=smoothstep(.36,.97,.48*column.a+.30*pleat.b+.22*strand.b);
  rays*=1.+activity*(.66*beam+.49*sq(strand.a)-.22);
  rays=max(0.,mix(1.,rays,(.42+.58*detail)*(1.-quiet)*min(rayDensity,1.)*rayDefinition));
  float lengthScale=9.+13.*drift.g+10.*column.g+18.*beam+7.*pleat.g;
  float edge=(mix(7.,2.4,drift.b)+4.*quiet)*edgeWidth;
  float green=smoothstep(-edge,edge,z+2.)*exp(-max(0.,z)/lengthScale)*
    (.80+.38*smoothstep(0.,9.,z))+.32*exp(-sq((z-1.)/6.))+.05*exp(-sq((z-16.)/29.));
  float textureGain=mix(.70+.52*column.b,rays,smoothstep(-3.,12.,z));
  float rim=exp(-sq((z+2.)/4.8))*(.23+.77*column.g);
  float red=smoothstep(140.,203.,h)*exp(-sq((h-260.)/85.));
  vec3 greenTint=mix(vec3(.13,1.,.14),vec3(.035,.84,.69),island.a*.54+smoothstep(4.,82.,z)*.46);
  vec3 color=(customPalette?primaryTint:greenTint)*energy.x*green*textureGain+
    (customPalette?primaryTint:vec3(.13,.92,.57))*energy.x*exp(-sq((z-48.)/(31.+17.*beam)))*(.10+.9*beam)*rays*(.015+.22*activity)+
    lowerTint*energy.y*rim+
    upperTint*energy.z*red;
  float fade=smoothstep(80.,90.,h)*(1.-smoothstep(333.,420.,h));
  gl_FragColor=vec4(color*cover*fade*storageScale,1.);
}
