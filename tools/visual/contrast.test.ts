import { describe, expect, it } from 'vitest'
import { checkContrast, contrastReading, type SkyContrast } from './contrast'

function frame(moonlight: boolean, contrast: SkyContrast, maxDelta = 0) {
  return {
    shot: { moonlight },
    images: [{ variant: 'glare', measurements: { contrast, difference: { maxDelta } } }],
  }
}

describe('fixed-field sky contrast', () => {
  it.each([
    [160, 100],
    [46, 100],
    [320, 200],
  ])('keeps the lane and stellar samples registered at %i × %i', (width, height) => {
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    const size = height / 25
    for (let i = 0; i < 100; i++) {
      const x = width / 2 + ((i % 10) - 5) * size
      const y = height / 2 + (Math.floor(i / 10) - 5) * size
      const base = i === 53 ? 39 : i === 54 ? 30 : i === 55 ? 47 : 31
      for (let j = 0; j < size; j++) {
        const start = 4 * ((y + j) * width + x)
        pixels.fill(base, start, start + 4 * size)
      }
      const peak = 4 * (y * width + x)
      pixels.fill(base + i + 1, peak, peak + 3)
    }
    expect(contrastReading(width, height, pixels, 'V14')).toEqual({
      background: 31,
      starDelta: 90,
      laneDelta: 13,
    })
    expect(contrastReading(width, height, pixels, 'V01')?.laneDelta).toBeNull()
    expect(contrastReading(width, height, pixels, 'V06')?.starDelta).toBeNull()
  })

  it('rejects a blank star field even if a single hot pixel remains', () => {
    const pixels = new Uint8ClampedArray(100 * 100 * 4).fill(13)
    pixels[4 * 5050 + 1] = 255
    const reading = contrastReading(100, 100, pixels, 'V01')
    expect(reading).toEqual({ background: 13, starDelta: 0, laneDelta: null })
    expect(() => checkContrast('V01', [frame(true, reading)])).toThrow('stellar')
    checkContrast('V01', [frame(true, { background: 13, starDelta: 79, laneDelta: null })])
  })

  it('requires a dark lane even when stars and overall background are unchanged', () => {
    const center = { background: 31, starDelta: 129, laneDelta: 13 }
    checkContrast('V14', [frame(true, center)])
    for (const laneDelta of [null, NaN, -13, 0, 24])
      expect(() => checkContrast('V14', [frame(true, { ...center, laneDelta })])).toThrow('lane')
  })

  it('checks both local sky brightness and the matched meteor contrast under Moonlight', () => {
    const sky = (background: number) => ({ background, starDelta: null, laneDelta: null })
    const dark = frame(false, sky(12), 232)
    const lit = frame(true, sky(47), 101)
    checkContrast('V06', [dark, lit])
    expect(() => checkContrast('V06', [lit])).toThrow('off')
    expect(() => checkContrast('V06', [dark, frame(true, sky(12), 101)])).toThrow('background')
    for (const peak of [0, 232, NaN])
      expect(() => checkContrast('V06', [frame(true, sky(47), peak), dark])).toThrow('ratio')
  })

  it('requires full RGBA input and an available view for every relevant scene', () => {
    const pixels = new Uint8ClampedArray(20 * 100 * 4)
    expect(() => contrastReading(46, 100, pixels, 'V14')).toThrow(RangeError)
    expect(contrastReading(20, 100, pixels, 'V14')).toBeNull()
    expect(contrastReading(20, 100, pixels, 'V08')).toBeNull()
    expect(() => checkContrast('V01', [frame(true, null)])).toThrow('Missing')
    checkContrast('V08', [])
  })
})
