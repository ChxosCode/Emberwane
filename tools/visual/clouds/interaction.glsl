// Shared sky and cloud fields. Never apply the weather multiplier twice.
// The ordinary flash map represents air, the second map radiance at the bank.
#define D2_INTERACTION 1
uniform bool weatherLit;
uniform float burstScale;
uniform sampler2D cloudBurst;
uniform vec3 curtainTint;

vec4 burstAt(vec3 d){
  if(burstScale<=0.)return vec4(0.);
  vec2 size=vec2(textureSize(cloudBurst,0));
  float bearing=dot(d.xz,d.xz)<1.e-12?0.:atan(d.x,-d.z)/6.2831853;
  vec2 uv=vec2(bearing,sqrt(altitudeFraction(d.y))*(1.-1./size.y));
  return texture2D(cloudBurst,uv+.5/size)*burstScale;
}

float weatherMagnitude(vec3 d,float T) {
  float mag=cloudSkyMag(d,T);
  float transient=flashScale>0.?max(0.,flashAt(d).a)*(.2+.8*T):0.;
  transient+=max(0.,burstAt(d).a)*(1.-T);
  return mag-.75257499*flashStops(mag,transient);
}

// Store the flash separately from steady fill. The volume can shade it
// using its own local folds without changing the photometric direction.
vec3 bankFlash;
vec3 bankAmbient(vec3 d,float night,float day,float city) {
  vec4 b=skyAt(d);
  float cityLight=clamp(city*b.a*(1.+cloudLight.z),0.,3.);
  vec3 dark=vec3(.00055,.00086,.0018)+vec3(.067,.040,.024)*cityLight;
  vec3 fill=mix(dark,vec3(.010,.016,.036)*(1.-day),1.-night);
  if(auroraWeights.x+auroraWeights.y>0.) {
    // Feather angular illumination across adjacent ribbons while preserving
    // the clear auroral structure in the background.
    vec3 across=normalize(vec3(-d.z,.001,d.x));
    float gain=.5*(b.r-auroraMagnitude(d,b.r));
    gain+=.25*(b.r-auroraMagnitude(normalize(d+.11*across),b.r));
    gain+=.25*(b.r-auroraMagnitude(normalize(d-.11*across),b.r));
    fill+=.006*curtainTint*min(4.,gain);
  }
  vec4 burst=burstAt(d);
  bankFlash=vec3(0.);
  if(burst.a>0.){
    float stops=flashStops(auroraMagnitude(d,b.r),burst.a);
    vec3 tint=clamp(burst.rgb/burst.a,.35,1.6);
    bankFlash=tint*min(.54,.048*stops);
  }
  // Air between the bank and the observer remains luminous. The rear
  // part of the atmospheric flash is already behind the cloud composite.
  if(flashScale>0.) {
    vec4 flash=flashAt(d);
    fill+=clamp(flash.rgb/max(flash.a,1.e-16),.4,1.5)*min(.10,.004*flashStops(b.r,max(flash.a,0.)));
  }
  return fill;
}
