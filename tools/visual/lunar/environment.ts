import { inject } from '../studyPlugin.ts'

// Keep the transfer on the immutable optical snapshot. The two independent
// light paths are scattered sky radiance and direct light at a receiver.
// Cloud fill uses the latter, and the stellar limit uses the former. The
// disk visibility probes remain measurements of weather alone.
export const environmentScripts: Record<string, (source: string) => string> = {
  'simulation/visibility/environment.ts': (source) => {
    const sampled = inject(
      source,
      'const moon = lunarAt(sky)',
      'const moon = lunarAt(sky)\n  const eclipseLight = moonlightFactor(sky.utcMs)',
    )
    const scattered = inject(
      sampled,
      'const moonGlow = lunar?.(ray, mass) ?? 0',
      'const moonGlow = (lunar?.(ray, mass) ?? 0) * eclipseLight',
    )
    return (
      "import { moonlightFactor } from '../../../tools/visual/lunar/display.ts'\n" +
      inject(
        scattered,
        '    moon,\n    altitudeOnly,',
        '    moon,\n    eclipseLight,\n    altitudeOnly,',
      )
    )
  },
  'simulation/surfaces/lighting.ts': (source) =>
    inject(
      source,
      'add(moon, mag, env.clouds?.moon ?? 1)',
      'add(moon, mag, (env.clouds?.moon ?? 1) * env.eclipseLight)',
    ),
}

// Phase B's lunar dome supplies normalized chromaticity. Its amount already
// comes from the attenuated sky grid. Only explicit phase-based sources in
// the receiver and the cloud volume need a corresponding GPU adjustment.
const uniform = 'uniform float eclipseLight;\n'
export const environmentShaders: Record<string, (source: string) => string> = {
  'clouds/light.frag.glsl': (source) =>
    uniform + inject(source, 'moonPhase*moonPhase*', 'moonPhase*moonPhase*eclipseLight*'),
  // With weather, receiver.glsl is prepended to the landscape fragment.
  // Declare the uniform exactly once, before its first use in either case.
  'clouds/receiver.glsl': (source) =>
    uniform + inject(source, 'phase*phase;', 'phase*phase*eclipseLight;'),
  'shaders/terrain.frag.glsl': (source) =>
    '#ifndef CLOUD_RECEIVER\n' +
    uniform +
    '#endif\n' +
    inject(source, 'moonPhase * moonPhase :', 'moonPhase * moonPhase * eclipseLight :'),
}
