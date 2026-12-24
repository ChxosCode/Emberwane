// Ground-relative km. Sources use unit incident irradiance. All returned
// radiances are per steradian. No exposure, observer settings or display gain.
uniform sampler2D airColumns;
uniform vec3 molecular, aerosol, ozone;
uniform float groundRadius, scaleHeight, asymmetry, singleAlbedo;
uniform vec2 passSize;
const float invSphere = 0.07957747154594767;

vec2 texelUV(vec2 q, ivec2 n) {
  vec2 size = vec2(n);
  return (clamp(q,0.,1.)*(size-1.)+.5)/size;
}
vec3 extinctionRGB(vec3 path) {
  return molecular*path.x + aerosol*path.y + ozone*path.z;
}
vec3 airDensity(float h) {
  return vec3(exp(-h/8.),exp(-h/scaleHeight),max(0.,1.-abs(h-25.)/15.));
}
vec3 incidentLight(float h,float up) {
  vec2 uv = vec2(.5+.5*sign(up)*sqrt(abs(up)),sqrt(max(h,0.)*.01));
  vec4 value = textureLod(airColumns,texelUV(uv,textureSize(airColumns,0)),0.);
  // Shadow nodes have zero columns. Interpolate only the lit portion.
  return value.a*exp(-extinctionRGB(value.rgb/max(.0001,value.a)));
}
vec3 scatterSource(vec3 layer,float c) {
  float g=asymmetry;
  float f=max(.0001,1.+g*g-2.*g*c);
  return invSphere*(molecular*layer.x*.75*(1.+c*c)
      + aerosol*layer.y*singleAlbedo*(1.-g*g)/(f*sqrt(f)));
}
// Exact segment integral for a constant source, including zero loss.
vec3 segmentWeight(vec3 loss) {
  return mix(vec3(1.)-.5*loss,(1.-exp(-loss))/max(loss,vec3(.00001)),step(.001,loss));
}
float heightOnRay(float delta) {
  return max(0.,delta/(sqrt(groundRadius*groundRadius+delta)+groundRadius));
}
// Fourth-root encoding protects dim twilight and works on byte-only targets.
vec4 packLight(vec3 value) { return vec4(sqrt(sqrt(clamp(.25*value,0.,1.))),1.); }
vec3 unpackLight(vec3 encoded) { vec3 t=encoded*encoded; return 4.*t*t; }
