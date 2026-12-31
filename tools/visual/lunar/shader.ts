import { inject } from '../studyPlugin.ts'

// Both the clear sky and the cloud source reconstruction include lunar.glsl.
// The surface normal and shadow vectors use the same east/up/south frame.
// Keeping the wipe here makes each pixel use a single surface intersection.
const eclipse = `
uniform vec3 eclipseOffset; // shadow axis to center of Moon, km
uniform vec3 eclipseAxis;   // unit vector away from the Sun
uniform vec2 eclipseRadii;  // umbra, penumbra, km (0,0 when bypassed)
uniform float eclipseLight; // integrated fraction of uneclipsed moonlight
uniform vec2 eclipseStyles;
uniform float eclipseCutPx;

float axisDistanceKm(vec3 n) {
  vec3 inPlane = n - eclipseAxis * dot(n,eclipseAxis);
  return length(eclipseOffset + 1737.4 * inPlane);
}

// Visible area of a finite solar disk. Work in solar radii, using the
// two segments cut by the common chord. atan avoids acos sensitivity at
// grazing contact. No division by distance inside a fully shaded umbra.
float directSolarFraction(float radiusKm) {
  if (radiusKm <= eclipseRadii.x) return 0.;
  if (radiusKm >= eclipseRadii.y) return 1.;
  float solar = .5 * (eclipseRadii.y - eclipseRadii.x);
  float earth = .5 * (eclipseRadii.y + eclipseRadii.x) / solar;
  float d = radiusKm / solar;
  float x = clamp(.5 * (d*d + 1. - earth*earth) / d,-1.,1.);
  float y = sqrt(max(0.,1. - x*x));
  float blocked = atan(y,x) + earth*earth*atan(y,d-x) - d*y;
  return clamp(1. - blocked/3.141592654,0.,1.);
}

// Three display responses to the same source. The faint residual is
// strongest near the umbral boundary. As the last bright sliver disappears,
// recover gradually more detail in the dark tones. The controls never alter
// the integrated light used by the sky, terrain, clouds or star threshold.
vec3 eclipseTone(vec3 n) {
  float radiusKm = axisDistanceKm(n);
  float direct = directSolarFraction(radiusKm);
  if (direct >= 1.) return vec3(1.);
  float depth = radiusKm / eclipseRadii.x;
  float rim = min(1., depth);
  float residual = .000006 + .0013 * pow(rim,6.);
  float recovery = 1. / (1. + 170. * eclipseLight);
  float style = gl_FragCoord.x < eclipseCutPx ? eclipseStyles.x : eclipseStyles.y;
  vec3 indirect;
  if (style < .5) {
    // Natural: low exposure with subdued brown-red shadows.
    vec3 tint = mix(vec3(.78,.26,.15),vec3(.89,.53,.34),rim*rim);
    indirect = tint * pow(residual/.001306,.29) * mix(.13,.98,recovery);
  } else if (style < 1.5) {
    // Cinematic: longer exposure, stronger copper and a luminous amber limb.
    indirect = mix(vec3(.53,.105,.038),vec3(1.31,.91,.49),
                   pow(vec3(rim),vec3(1.03,1.85,2.65)));
    indirect *= mix(.27,1.,recovery);
  } else {
    // Atmospheric: dark chestnut interior, rust and amber toward the
    // brighter side, with a small cool contribution at the shadow edge.
    indirect = mix(vec3(.185,.052,.035),vec3(1.21,.78,.395),
                   pow(vec3(rim),vec3(1.30,1.65,2.1)));
    float cool = smoothstep(.925,1.045,depth) * (1.-smoothstep(.01,.23,direct));
    indirect = mix(indirect,vec3(.65,.79,.92),cool*.70);
    indirect *= mix(.14,1.,recovery);
  }
  // Keep the remaining sunlit sliver legible as the umbra deepens.
  // This curve fixes both endpoints and only changes lunar contrast.
  float shoulder = 3.5 + 74.*recovery*recovery;
  float response = (1.+shoulder)*direct / (1.+shoulder*direct);
  return sqrt(mix(indirect*indirect,vec3(1.),response));
}
`

export function transformLunar(source: string) {
  // The broad glow follows total flux. Let the tight optical fringe
  // disappear *locally* on the shaded side of a partially eclipsed Moon.
  const halo = '  vec3 halo = vec3(.76,.85,1.) * transmitted * glare *'
  const adjusted = inject(
    source,
    halo,
    `  if (eclipseRadii.x > 0.) {
    glare *= pow(clamp(eclipseLight,0.,1.),.65);
    if (optical > .0001) {
      vec3 rim = tangent / max(length(tangent),1.e-7);
      optical *= smoothstep(eclipseRadii.x,eclipseRadii.y,axisDistanceKm(rim));
    }
  }
` + halo,
  )
  const sunlight = '  vec3 sunlit = vec3(1.061,1.035,.997) * direct;'
  return (
    eclipse +
    inject(
      adjusted,
      sunlight,
      sunlight + '\n  if (eclipseRadii.x > 0.) sunlit *= eclipseTone(normal);',
    )
  )
}
