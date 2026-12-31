import { inject } from '../studyPlugin.ts'

// Both the clear sky and the cloud source reconstruction include lunar.glsl.
// The surface normal and shadow vectors use the same east/up/south frame.
// Keeping the wipe here makes each pixel use a single surface intersection.
const eclipse = `
uniform vec2 eclipseStyles;
uniform float eclipseCutPx;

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
  // Replace only the production tone mapping. Both passes keep the
  // shipping geometry, real surface intersection and glare behavior.
  const start = source.indexOf('vec3 eclipseTone(')
  const stop = source.indexOf('vec3 lunarDisk(')
  if (start < 0 || stop <= start) throw Error('Unexpected study integration point: eclipseTone')
  return inject(
    inject(source, source.slice(start, stop), eclipse),
    'sunlit *= eclipseTone(normal,scale);',
    'sunlit *= eclipseTone(normal);',
  )
}
