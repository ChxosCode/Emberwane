varying vec3 ray;
uniform sampler2D noiseMap;
uniform mat3 worldToGalactic;
uniform bool mapMode;
uniform bool milkyWay;
uniform bool detailed;
uniform float surveyBlend;
uniform sampler2D surveyLight;
uniform sampler2D surveyColor;

// The two channels carry independent noise for dust and dark lanes.
// Sampling the unit direction keeps detail fixed during a pan across north.
vec2 dustNoise(vec2 p) {
  vec2 sum = vec2(0.0);
  float weight = 0.46;
  for (int i = 0; i < 8; i++) {
    sum += weight * (texture2D(noiseMap, p / 256.0).rg - 0.5);
    p = mat2(1.76, 1.11, -1.11, 1.76) * p;
    weight *= 0.69;
  }
  return sum;
}

vec3 illustrativeGalaxy(vec3 d) {
  // Parametrize around the belt's own equator to avoid stretching at high altitudes.
  vec3 pole = normalize(vec3(-0.62, 0.803, 0.65));
  vec3 center = normalize(vec3(0.0, pole.z, -pole.y));
  vec3 gal = mapMode ? worldToGalactic * d : vec3(dot(d, center), dot(d, cross(center, pole)), dot(d, pole));
  float latitude = gal.z;
  if (abs(latitude) > 0.5) return vec3(0.0);
  float longitude = atan(gal.y, gal.x);
  // Wrap the galactic equator around a ring so the procedural texture
  // crosses the longitude seam continuously near the Galactic anticenter.
  vec2 p = mapMode ? normalize(gal.xy) * (1.0 + latitude) : vec2(longitude, latitude);
  p *= 16.0;
  vec2 cloud = dustNoise(p);
  vec2 fine = dustNoise(p * 5.8 + 24.3);
  float dist = abs(latitude + 0.115 * cloud.g + 0.029 * fine.r);
  float band = exp(-dist * dist * 74.0);
  float dust = exp(-dist * dist * 610.0) * clamp(0.98 + fine.g, 0.25, 1.0);
  float density = max(0.0, 0.56 + cloud.r * 1.2 + fine.r * 0.91);
  float core = exp(-9.0 * pow(abs(longitude + (mapMode ? 0.0 : 0.63)), 2.0));
  vec3 tint = mix(vec3(0.36, 0.43, 0.74), vec3(1.0, 0.66, 0.61),
                  clamp(0.82 * core + fine.g + cloud.g + 0.05, 0.0, 1.0));
  float wisps = texture2D(noiseMap, p * 0.37).r;
  float light = density * (0.29 + core * 0.39) * band * (1.0 - dust);
  return tint * light * (0.5 + wisps) + vec3(0.067, 0.080, 0.145) * sqrt(band) * density;
}

vec3 demoSky(vec3 d, float h) {
  // Art-directed display colors for the demo, without a photographic tone mapper.
  vec3 color = vec3(0.006, 0.015, 0.047);
  color += vec3(0.040, 0.103, 0.252) * exp(-h * 3.0);
  color += vec3(0.39, 0.37, 0.40) * exp(-h * 9.0);
  float west = smoothstep(-0.3, 0.6, -d.x);
  color += vec3(0.90, 0.38, 0.028) * exp(-h * (33.0 - 15.0 * west));
  color.b *= 0.64 + 0.36 * smoothstep(0.0, 0.09, h);
  return color + illustrativeGalaxy(d) * smoothstep(0.0, 0.2, h);
}

// NASA SVS Galactic plate carrée. Longitude increases left. The EXR
// decoder delivered south-first rows. Use an angular pixel footprint for
// mip selection so a +/-pi seam never appears as a screen-wide derivative.
vec3 surveyedGalaxy(vec3 d, float pixel) {
  vec3 g = worldToGalactic * d;
  float radius = length(g.xy);
  if (radius < 1e-6) return vec3(0.0);
  vec2 uv = vec2(0.5 - atan(g.y,g.x)/6.283185307,
                 0.5 + atan(g.z,radius)/3.141592654);
  float footprint = pixel * float(textureSize(surveyLight,0).x) / 6.283185307;
  float lod = log2(max(1.0,footprint/max(radius,.125)));
  float light = textureLod(surveyLight,uv,lod).r;
  vec2 tint = textureLod(surveyColor,uv,max(0.0,lod-2.0)).rg;
  vec2 ratio = exp2((tint-.5)/.42);
  vec3 hue = vec3(ratio.x,1.0,ratio.y);
  hue /= dot(hue,vec3(.212639,.715169,.072192));
  float chroma = (detailed ? .66 : .31) * smoothstep(.05,.65,light);
  vec3 silver = mix(vec3(.81,.90,1.12),vec3(.95,.98,1.04),light);
  float value = detailed ? .36 * light : .245 * light;
  return value * silver * mix(vec3(1.0),hue,chroma);
}

vec3 localSky(vec3 d, float h) {
  float pixel = max(length(dFdx(d)), length(dFdy(d)));
  vec4 light = skyAt(d);
  float day = smoothstep(-.095,.148,sun.y);
  float loss = lossAt(h);
  float haze = 1.-exp(-.45*loss);
  vec3 color = nightAir(light,h,haze);
#ifdef CLEAR_SKY
  if(gl_FragCoord.x>=airRange.x && gl_FragCoord.x<airRange.y){
    vec3 legacy=light.b>0. ? solarAir(d,h,haze,day) : color;
    color=clearAirColor(d,light,color,legacy);
  } else
#endif
  if (light.b>0.) color = mix(color, solarAir(d,h,haze,day),light.b);
  color = sunDisk(color,d,pixel);

  // This is a display term over the existing sky, independent of the
  // numerical observer. A dark lunar limb must occult Galactic structure.
  float background = contrastGain(light.r) * pow(10.0, -0.18 * loss);
  background *= smoothstep(16.9,20.4,light.r);
  if (moonRadius > 0.0)
    background *= smoothstep(drawnMoon()-.5*pixel,drawnMoon()+.5*pixel,distance(d,moon));
  if (milkyWay && background > .0001 && d.y > 0.0) {
    // Preserve both endpoints. Avoid procedural noise once the survey has
    // settled, and never sample survey textures before both are installed.
    vec3 band;
    if (surveyBlend >= 1.0) band = surveyedGalaxy(d,pixel);
    else if (surveyBlend <= 0.0) band = illustrativeGalaxy(d);
    else band = mix(illustrativeGalaxy(d), surveyedGalaxy(d,pixel), smoothstep(0.0,1.0,surveyBlend));
    color += band * background * redden(loss);
  }
  color = cometLight(color, d, pixel, light.r, loss);
  return lunarDisk(color, d, pixel, day, light.r);
}

void main() {
  vec3 d = normalize(ray);
  float h = max(d.y, 0.0);
  vec3 color = mapMode ? localSky(d, h) : demoSky(d, h);
  float grain = texture2D(noiseMap, gl_FragCoord.xy / 256.0).r - 0.5;
  float strength = 0.014 + color.b * 0.036;
  if (mapMode) strength = .009 + .006*clamp(color.b,0.,1.);
  gl_FragColor = vec4(color + grain * strength, 1.0);
}
