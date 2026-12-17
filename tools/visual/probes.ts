import type { Plugin } from 'vite'
import type { AppearanceSettings } from '../../src/simulation/appearance'
import type { OpticalProfile } from '../../src/simulation/appearance/optics'

export type Probe = 'control' | 'shoulder' | 'bloom' | 'limited'

interface Material {
  fragmentShader: string
  needsUpdate: boolean
}
interface Binding {
  floating: boolean
  material: Material
  shaders: Record<Probe, string>
  mode: Probe
  lens: AppearanceSettings | undefined
}

let current: Binding | undefined

// The driver can round even an unmodified branch differently when a runtime
// uniform changes optimization. Compile the original string for all controls.
export function bindProbe(floating: boolean, material: Material) {
  const control = material.fragmentShader
  const level = 'float gray = 1.48 * displayPower(energy.a * detectorScale);'
  const head = 'hasMeteor && refined && trainFactor <= 0.0'
  const shaders = {
    control,
    bloom: control,
    shoulder: once(
      control,
      level,
      level +
        ' if (' +
        head +
        ' && gray > 0.72) gray = 0.72 + 0.22 * (1.0 - exp(-(gray - 0.72) / 0.22));',
    ),
    limited: once(
      control,
      level,
      'if (' + head + ' && energy.a > 1.0) energy /= energy.a; ' + level,
    ),
  }
  const binding: Binding = { floating, material, shaders, mode: 'control', lens: undefined }
  current = binding
  return binding
}

export function setProbe(probe: Probe, lens?: AppearanceSettings) {
  if (!current) {
    if (probe === 'control' && !lens) return
    throw Error('The comparison requires a capture build with probePlugin()')
  }
  if (probe !== 'control' && !current.floating)
    throw Error('Meteor probes require floating-point WebGL accumulation')
  const { material, shaders } = current
  if (material.fragmentShader !== shaders[probe]) {
    material.fragmentShader = shaders[probe]
    material.needsUpdate = true
  }
  current.mode = probe
  current.lens = lens
}

// Spreading the same linear light during the sweep avoids adding another
// blurred copy. Both the CPU mask and the vertex shader need wider support.
export function bloomProfile(base: OpticalProfile): OpticalProfile {
  if (base.weight[2] === 0) return base
  const width = 1.6 * base.sigma[2]
  return { sigma: [base.sigma[0], base.sigma[1], width], weight: base.weight, radius: 4.5 * width }
}

function once(source: string, anchor: string, replacement: string) {
  if (!source.includes(anchor) || source.indexOf(anchor) !== source.lastIndexOf(anchor))
    throw Error('Expected one renderer anchor for visual comparison: ' + anchor)
  return source.replace(anchor, () => replacement)
}

/** Capture-only Vite transform. Production imports no study code. */
export function probePlugin() {
  let layer = false
  return {
    name: 'emberwane-visual-probes',
    apply: 'build',
    enforce: 'pre',
    transform(source: string, id: string) {
      if (!id.endsWith('/src/renderer/flights.ts')) return
      const anchor = 'composite.frustumCulled = false'
      const lens = 'const lens = frame?.appearance'
      let code = once(
        source,
        anchor,
        anchor + '\n  const trial = bindProbe(floating, composite.material)',
      )
      code = once(
        code,
        lens,
        'if (frame && trial.lens) frame = {...frame, appearance: trial.lens}\n    ' + lens,
      )
      code = once(
        code,
        'const profile = opticalProfile(lens, dpr)',
        "const base = opticalProfile(lens, dpr)\n      const profile = trial.mode === 'bloom' ? bloomProfile(base) : base",
      )
      layer = true
      return "import {bindProbe,bloomProfile} from '../../tools/visual/probes'\n" + code
    },
    buildEnd(error: Error | undefined) {
      if (!error && !layer) throw Error('Visual comparison did not reach the renderer')
    },
  } satisfies Plugin
}
