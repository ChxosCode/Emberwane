import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { transformLunar } from './shader'

const source = readFileSync('src/renderer/shaders/lunar.glsl', 'utf8')
const lunar = transformLunar(source)

it('shades the physical lunar normal after undoing disk enlargement', () => {
  const stages = [
    'if (edge >= pixel) return color + halo;',
    'float angle = atan(r,dot(d,moon)) / factor;',
    'vec3 normal = normalize(impact - limb*surfaceRay);',
    'vec3 surface = moonTone(normal,scale,limb);',
    'if (eclipseRadii.x > 0.) sunlit *= eclipseTone(normal);',
    'transmitted * surface * reflected',
    'return mix(color + halo,disk,coverage);',
  ]
  let previous = -1
  for (const stage of stages) {
    const at = lunar.indexOf(stage)
    expect(at, stage).toBeGreaterThan(previous)
    previous = at
  }
  expect(lunar).toContain('n - eclipseAxis * dot(n,eclipseAxis)')
  expect(lunar).toContain('eclipseOffset + lunarKm * inPlane')
})

it('keeps the split confined to surface color and the optical glow common to both sides', () => {
  const disk = lunar.slice(lunar.indexOf('vec3 lunarDisk('))
  expect(disk).not.toContain('eclipseStyles')
  expect(disk).not.toContain('eclipseCutPx')
  expect(disk).toContain('glare *= pow(clamp(eclipseLight,0.,1.),.65)')
  expect(disk).toContain('axisDistanceKm(rim)')
  expect(lunar).toContain('gl_FragCoord.x < eclipseCutPx ? eclipseStyles.x : eclipseStyles.y')
  expect(lunar).toContain('if (direct >= 1.) return vec3(1.)')
})

it('refuses a missing or duplicate integration point', () => {
  expect(() => transformLunar('')).toThrow('Unexpected study integration point')
  expect(() => transformLunar(source + source)).toThrow('Unexpected study integration point')
})
