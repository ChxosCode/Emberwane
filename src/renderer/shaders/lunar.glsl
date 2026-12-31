uniform mat3 worldToLunar;
uniform sampler2D lunarSurface;
uniform bool lunarMapped;

// The source is the display-referred LROC color mosaic, with (0°,0°)
// at its center. Use an angular footprint instead of longitude derivatives
// across the wrap, or implicit derivatives inside a tiny moving branch.
vec3 moonTone(vec3 normal, float pixelRadius, float limb) {
  if (!lunarMapped) return vec3(.91,.90,.88);
  vec3 p = worldToLunar * normal;
  float r = length(p.xy);
  vec2 uv = vec2(.5 + (r > 1.e-6 ? atan(p.y,p.x)/6.283185307 : 0.),
                 .5 + atan(p.z,r)/3.141592654);
  float footprint = float(textureSize(lunarSurface,0).x) * pixelRadius /
                    (6.283185307 * max(.13,limb) * max(.15,r));
  vec3 texel = textureLod(lunarSurface,uv,log2(max(1.,footprint))).rgb;
  float value = dot(texel,vec3(.212639,.715169,.072192));
  return vec3(.846) + 1.10 * (value-.645) + .33 * (texel-value);
}

vec3 lunarDisk(vec3 color, vec3 d, float pixel, float daylight, float skyMag) {
  if (moonRadius <= 0. || moon.y < -moonRadius) return color;
  float separation = distance(d,moon);
  float loss = lossAt(moon.y);
  vec3 transmitted = redden(loss) * exp2(-.598 * loss);
  // The physical sky grid already contains distributed moonlight. This
  // tight aureole belongs to display optics and never feeds sighting odds.
  float glare = pow(moonPhase,.72) * (1. - .95*daylight)
              * smoothstep(-moonRadius,.04,moon.y);
  float edge = separation - 2.*sin(.5*drawnMoon());
  float outside = max(0.,separation - 2.*sin(.5*moonRadius));
  // Separate the camera's few-pixel glare from the angular haze.
  vec3 tangent = d - moon * dot(moon,d);
  float facing = dot(tangent,lunarSun) / max(drawnMoon(),length(tangent));
  float brightSide = mix(smoothstep(-.18,.32,facing),1.,smoothstep(.64,.97,moonPhase));
  float optical = .24*brightSide*exp(-abs(edge) * max(190.,.55/pixel));
  vec3 halo = vec3(.76,.85,1.) * transmitted * glare *
              (optical + .085*exp(-outside*29.));
  if (edge >= pixel) return color + halo;

  // Re-intersect the real sphere at the corresponding angle inside
  // the enlarged limb so surface features and phase stay registered.
  vec3 surfaceRay = d;
  float factor = diskFactors().y;
  float r = length(tangent);
  if (factor != 1. && r > 1.e-7) {
    float angle = atan(r,dot(d,moon)) / factor;
    surfaceRay = moon*cos(angle) + tangent*(sin(angle)/r);
  }
  vec3 impact = (surfaceRay * dot(moon,surfaceRay) - moon) / sin(moonRadius);
  float limb = sqrt(max(0.,1. - dot(impact,impact)));
  vec3 normal = normalize(impact - limb*surfaceRay);
  float mu = dot(normal,lunarSun);
  float scale = pixel / drawnMoon();
  float width = max(.0001,.5 * scale / max(.28,limb));
  float lit = smoothstep(-width,width,mu);
  float incidence = max(0.,mu);
  // A Lommel-Seeliger term preserves the bright full Moon's limb.
  // The small diffuse term softens the transition to the terminator.
  float scatter = 2.*incidence / max(.001,incidence+limb);
  float direct = .82*scatter + .18*sqrt(incidence);
  float excess = max(0.,direct-.89);
  direct = min(.89,direct)+excess/(1.+6.*excess);
  vec3 surface = moonTone(normal,scale,limb);
  vec3 sunlit = vec3(1.061,1.035,.997) * direct;
  // A crescent has a nearly full Earth in its sky. Suppress the estimate
  // near conjunction, in daylight and under bright city skies.
  float earth = (1.-moonPhase)*(1.-moonPhase) * smoothstep(.002,.07,moonPhase)
              * smoothstep(14.,20.5,skyMag) * (1.-daylight);
  // The faint Earth-lit floor continues across the terminator. Fade it
  // only once direct light dominates, avoiding a dark line at grazing incidence.
  float shadow = 1.-smoothstep(.0,.40,direct*lit);
  vec3 reflected = vec3(.148,.169,.213)*earth*shadow + sunlit*lit;
  // Retain the diffuse haze across the dark hemisphere. Cutting off the
  // entire glow at the edge would leave a luminous ring around a crescent.
  vec3 disk = color + shadow*halo + transmitted * surface * reflected * max(vec3(.10),1.-color*1.03);
  float coverage = 1.-smoothstep(-.5*pixel,.5*pixel,edge);
  return mix(color + halo,disk,coverage);
}
