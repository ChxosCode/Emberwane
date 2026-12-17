import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultAppearance, exposurePresets } from '../../src/simulation/appearance'
import { opticalProfile, sweptKernel } from '../../src/simulation/appearance/optics'
import { bindProbe, bloomProfile, probePlugin, setProbe } from './probes'

const moduleId = '/src/renderer/flights.ts'
const source = readFileSync('.' + moduleId, 'utf8')
const shaderId = '/src/renderer/shaders/light.frag.glsl'
const glsl = readFileSync('.' + shaderId, 'utf8')

describe('capture-only renderer probes', () => {
  it('switches one probe at a time and clears the temporary exposure on return to control', () => {
    const binding = bindProbe(true, { fragmentShader: glsl, needsUpdate: false })
    const settings = { ...defaultAppearance, exposure: exposurePresets.instant }
    setProbe('control', settings)
    expect(binding.lens).toBe(settings)
    for (const mode of ['shoulder', 'limited', 'bloom', 'control'] as const) {
      setProbe(mode)
      expect(binding.mode).toBe(mode)
      if (mode === 'control' || mode === 'bloom')
        expect(binding.material.fragmentShader).toEqual(glsl)
      else expect(binding.material.fragmentShader).not.toEqual(glsl)
      expect(binding.lens).toBeUndefined()
    }
    expect(defaultAppearance.exposure).toBe(exposurePresets.observation)
  })

  it('rejects unsupported probes instead of silently measuring the byte fallback', () => {
    const binding = bindProbe(false, { fragmentShader: glsl, needsUpdate: false })
    for (const mode of ['shoulder', 'limited', 'bloom'] as const) {
      expect(() => setProbe(mode)).toThrow('floating-point')
    }
    expect(binding.mode).toBe('control')
  })

  it('widens the existing lobe without adding light or truncating the new wings', () => {
    const noGlare = opticalProfile({ ...defaultAppearance, glare: 0 })
    expect(bloomProfile(noGlare)).toBe(noGlare)
    for (const dpr of [1, 2]) {
      const base = opticalProfile(defaultAppearance, dpr)
      const wide = bloomProfile(base)
      expect(wide.sigma).toEqual([base.sigma[0], base.sigma[1], 1.6 * base.sigma[2]])
      expect(wide.weight).toEqual(base.weight)
      expect(sweptKernel(wide, 0, base.radius + 1)).toBeGreaterThan(0)
      expect(sweptKernel(wide, 0, wide.radius)).toBe(0)
      const length = 7 * dpr
      const r = Math.ceil(wide.radius + length / 2)
      let sum = 0
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) sum += sweptKernel(wide, x + 0.17, y + 0.3, length)
      expect(sum).toBeCloseTo(1, 3)
    }
  })

  it('patches only the layer and the meteor composite and checks the order of operations', () => {
    const plugin = probePlugin()
    expect(plugin.transform(source, '/src/observer/flights.ts')).toBeUndefined()
    expect(plugin.transform(glsl, '/src/renderer/shaders/stars.frag.glsl?raw')).toBeUndefined()
    const layer = plugin.transform(source, moduleId)!
    expect(layer).toContain('bindProbe(floating, composite.material)')
    expect(layer).toContain('appearance: trial.lens')
    expect(layer).toContain('bloomProfile(base)')
    const { shoulder: fragment, limited } = bindProbe(true, {
      fragmentShader: glsl,
      needsUpdate: false,
    }).shaders
    expect(fragment).toContain('hasMeteor && refined && trainFactor <= 0.0')
    expect(fragment).toMatch(/displayPower.*gray > 0\.72/)
    expect(limited).toMatch(/energy \/= energy\.a;.*displayPower/)
    expect(fragment.slice(fragment.indexOf('vec3 tint ='))).toEqual(
      glsl.slice(glsl.indexOf('vec3 tint =')),
    )
    expect(() => plugin.buildEnd(undefined)).not.toThrow()
  })

  it('fails if an injection point disappears or becomes ambiguous', () => {
    const plugin = probePlugin()
    expect(() => plugin.transform('', moduleId)).toThrow('renderer anchor')
    expect(() => bindProbe(true, { fragmentShader: glsl + glsl, needsUpdate: false })).toThrow(
      'renderer anchor',
    )
    expect(() => plugin.buildEnd(undefined)).toThrow('reach the renderer')
  })
})
