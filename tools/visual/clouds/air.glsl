uniform sampler2D columns;
uniform float hazeAmount;
// All lengths in km. Three broad spectral samples for display only.
const vec3 rayleigh=vec3(.00580,.01356,.03310);
const vec3 ozoneAbsorption=vec3(.00065,.00188,.000085);
const float radius=6371.;
const float pi=3.14159265;

float distanceToHeight(float up,float h){
  float b=radius*up,s=h*(2.*radius+h);
  return s/(sqrt(b*b+s)+b);
}
float heightAt(vec3 p){
  // Avoid subtracting two near-equal radii at a low cloud base.
  float n=2.*radius*p.y+dot(p,p);
  return n/(sqrt(radius*radius+n)+radius);
}
vec3 airLossRGB(vec3 lengths){
  return lengths.x*rayleigh+vec3(.067,.071,.077)*hazeAmount*lengths.y+ozoneAbsorption*lengths.z;
}
vec3 incident(float h,float mu){
  vec2 size=vec2(textureSize(columns,0));
  vec2 xy=vec2(.5+.5*sign(mu)*sqrt(abs(mu)), sqrt(clamp(.01*h,0.,1.)));
  vec4 optical=textureLod(columns,(xy*(size-1.)+.5)/size,0.);
  return optical.a*exp(-airLossRGB(optical.rgb/max(optical.a,.001)));
}
float hg(float c,float g){
  float f=1.+g*g-2.*g*c;
  return (1.-g*g)/(f*sqrt(f));
}
