// Receiver normals are ENU, celestial uniforms east/up/south.
uniform bool weatherLit;
uniform float eclipseLight;
// Local direct losses (Sun, Moon), diffuse ratio, auroral ratio.
// The sky above a sheltered valley still sees the unmasked disk fractions.
uniform vec4 terrainWeather;
vec3 weatherSurface(vec3 base,vec3 n,float access,vec3 solar,vec3 lunar,float phase,float city){
  float day=smoothstep(-.10,.24,solar.y);
  float moonlit=(1.-day)*smoothstep(.0,.15,lunar.y)*phase*phase*eclipseLight;
  float sunward=max(0.,dot(n,vec3(solar.x,-solar.z,solar.y)));
  float moonward=max(0.,dot(n,vec3(lunar.x,-lunar.z,lunar.y)));
  float sunWeight=day*smoothstep(0.,.12,solar.y)*(.34+.39*sunward);
  float moonWeight=moonlit*(.26+.36*moonward);
  float loss=sunWeight*terrainWeather.x+moonWeight*terrainWeather.y;
  float diffuse=clamp(terrainWeather.z,.16,2.4)-1.;
  vec3 fill=mix(vec3(1.),vec3(1.2,.88,.68),city*(1.-day));
  float material=.44+.56*access;
  vec3 response=vec3(1.-material*loss)+fill*(material*diffuse*(1.-sunWeight-moonWeight)*.56);
  return base*sqrt(clamp(response,vec3(.11),vec3(2.)));
}
