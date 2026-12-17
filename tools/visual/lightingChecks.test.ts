import { describe, expect, it } from 'vitest'
import { checkLighting } from './lightingChecks'

function samples(id = 'V15') {
  return [false, true].flatMap((prairie) =>
    [-200, 0, 100, 387, 517].map((offsetMs, i) => {
      const key = id + (prairie ? '-prairie' : '') + ['-rise', '', '-fade', '-shutter', '-after'][i]
      const pulse = [1, 3, 2, 0, 0][i]!
      // Nonzero controls, including at extinction, and a changing background.
      const direct = 10 - i * 2
      const images = ['directClassic', 'currentSky', 'glare'].map((variant) => {
        const both = variant === 'glare'
        return {
          variant,
          hash: pulse ? variant : key,
          measurements: {
            patches: {
              sky: direct + (variant === 'directClassic' ? 0 : pulse),
              ridge: id === 'V15' ? direct + (both ? 2 * pulse : 0) : null,
              foreground: id === 'V15' ? direct + (both ? pulse : 0) : null,
            },
          },
        }
      })
      return {
        shot: { key, prairie, offsetMs },
        meta: { opticalW: pulse },
        sky: { hash: 'empty' },
        images,
      }
    }),
  )
}

describe('environmental lighting in matched fireball views', () => {
  it('does not accept blanking the remaining wake or a neighboring crossing', () => {
    for (const key of ['V08-shutter', 'V08-prairie-after']) {
      const frames = samples('V08')
      frames.find((f) => f.shot.key === key)!.sky.hash = key
      expect(() => checkLighting('V08', frames)).toThrow('Missing direct light')
    }
  })
  it('checks both sites against the direct-only control, independently of order and sky residuals', () => {
    checkLighting('V01', [])
    checkLighting('V08', samples('V08').reverse())
    checkLighting('V15', samples().reverse())
    expect(() => checkLighting('V08', samples('V08').slice(0, 5))).toThrow('prairie')
  })
  it.each(['sky', 'ridge', 'foreground'] as const)(
    'isolates the sky-only treatment at the %s patch',
    (area) => {
      const frames = samples()
      const sky = frames[7]!.images[1]!.measurements.patches
      sky[area] = sky[area]! + 0.001
      checkLighting('V15', frames)
      sky[area] += 1
      expect(() => checkLighting('V15', frames)).toThrow('sky-only')
    },
  )
  it('requires a positive sky maximum and distinct, ordered terrain responses', () => {
    const near = samples('V08')
    for (const sample of near[1]!.images) sample.measurements.patches.sky = 2
    expect(() => checkLighting('V08', near)).toThrow('sky lighting')
    const far = samples()
    const terrain = far[5]!.images[2]!.measurements.patches
    terrain.foreground = terrain.ridge
    expect(() => checkLighting('V15', far)).toThrow('contrast')
    terrain.ridge = 30
    expect(() => checkLighting('V15', far)).toThrow('ridge lighting')
    terrain.ridge = null
    expect(() => checkLighting('V15', far)).toThrow('Missing')
  })
  it.each([3, 4, 8, 9])('requires an exact hash match at end control %i', (index) => {
    const frames = samples()
    const images = frames[index]!.images
    images[1]!.hash = 'residual'
    expect(() => checkLighting('V15', frames)).toThrow('Residual')
    images.splice(1, 1)
    expect(() => checkLighting('V15', frames)).toThrow('Missing')
  })
})
