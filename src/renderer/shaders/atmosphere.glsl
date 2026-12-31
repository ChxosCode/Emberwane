// Display colors for an unobstructed ray. The sampled sky brightness and
// contributions come from the shared linear-radiance model. None of this
// display response is fed back into that model.
vec3 nightAir(vec4 light, float h, float haze) {
  float horizon = exp(-5.5*h);
  float veil = exp(-2.4*h);
  vec3 color = vec3(.009,.016,.036) + vec3(.058,.078,.135)*veil;
  color += vec3(.068,.078,.086)*horizon*horizon;
  float glow = 1. - exp(-.19*max(0.,22.-light.r));
  vec3 city = mix(vec3(.356,.340,.360),vec3(.485,.362,.277),haze);
  color += light.a*glow*(city + vec3(.26,.148,.055)*horizon);
  vec3 lunar = mix(vec3(.147,.227,.367),vec3(.352,.398,.486),haze);
  color += light.g*glow*lunar;
  return color;
}

vec3 solarAir(vec3 d, float h, float haze, float day) {
  float toward = clamp(.5 + .5*dot(d.xz,sun.xz),0.,1.);
  float low = exp(-4.0*h);
  float twilight = smoothstep(-.309,-.066,sun.y);
  vec3 zenith = mix(vec3(.016,.031,.076),vec3(.070,.183,.374),twilight);
  vec3 horizon = mix(vec3(.048,.077,.153),vec3(.436,.554,.718),twilight);
  vec3 dusk = mix(zenith,horizon,low);
  // A broad cool arch and a narrower peach band face the true Sun.
  // Let the warm lobe expand upward as the Sun approaches the horizon.
  float warm = smoothstep(-.288,-.034,sun.y)*(1.-smoothstep(.0,.19,sun.y));
  float reach = mix(12.,4.6,warm);
  float arch = pow(toward,3.)*exp(-h*reach);
  float nearSun = pow(toward,12.)*exp(-h*reach*.48);
  dusk += warm*(arch*vec3(.47,.115,-.145)+nearSun*vec3(.226,.090,-.036));
  // Pink antisolar arch over the rising or setting shadow of Earth.
  float belt = h+sun.y-.033;
  float opposite = (1.-toward)*(1.-toward);
  float shadow = smoothstep(-.224,-.093,sun.y)*(1.-smoothstep(-.052,.01,sun.y));
  dusk += opposite*shadow*(exp(-275.*belt*belt)*vec3(.159,.044,.061)
                        - exp(-17.*h)*vec3(.184,.183,.148));
  vec3 blue = mix(vec3(.149,.371,.692),vec3(.812,.872,.931),
                  clamp(.46*haze+.69*low,0.,1.));
  vec3 sky = mix(dusk,blue,day);
  float separation = distance(d,sun);
  sky += day*exp(-1.8*separation*separation)*vec3(.26,.197,.126);
  return sky;
}

// Display radii belong to the sky and sharp cloud composite only. Whole-sky
// scattering, eclipse/contact geometry and shadowing use physical radii.
uniform vec2 diskScale;
uniform float diskGlare;
vec2 diskFactors() { return diskScale; }
float drawnSun() { return sunRadius * diskFactors().x; }
float drawnMoon() { return moonRadius * diskFactors().y; }
float glareWeight() { return diskGlare; }

// Compress only the brightest channels near the solar disk. Preserve more
// gold near sunset and keep a narrow, luminous shoulder at the enlarged limb.
vec3 solarShoulder(vec3 base,float separation) {
  vec3 ceiling = mix(vec3(1.,.970,.805),vec3(.928,.970,1.),smoothstep(.10,.30,sun.y));
  float crown = .017 * exp(-32.*max(0.,separation-drawnSun()));
  vec3 span = min(vec3(1.),ceiling+crown) - .765;
  vec3 excess = max(vec3(0.),base-.765);
  return base-excess + span*(1.-exp(-excess/span));
}

vec3 sunDisk(vec3 color,vec3 d,float pixel) {
  if (sunRadius<=0. || sun.y < -sunRadius) return color;
  float separation = distance(d,sun);
  float disk = 1. - smoothstep(drawnSun()-.5*pixel,drawnSun()+.5*pixel,separation);
  float halo = .69*exp(-31.*separation) + .21*exp(-4.*separation);
  float enhancement = glareWeight();
  // The cloud pass requests the direct source on black. Grading it here
  // would apply the glare adjustment twice.
  if (enhancement > 0. && separation < .38 && any(greaterThan(color,vec3(0.)))) {
    vec3 transmission = redden(lossAt(sun.y));
    vec3 base = color + transmission * halo * smoothstep(-sunRadius,.045,sun.y);
    vec3 mapped = solarShoulder(base,separation);
    float weight = enhancement*(1.-smoothstep(.12,.38,separation));
    // Mix fractional coverage after clipping to preserve the white limb.
    vec3 limb = mix(mapped,min(vec3(1.),mapped+2.*transmission),disk);
    return mix(min(vec3(1.),base+2.*disk*transmission),limb,weight);
  }
  return color + redden(lossAt(sun.y))*(2.*disk+halo*smoothstep(-sunRadius,.045,sun.y));
}
