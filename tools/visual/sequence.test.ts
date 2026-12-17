import { describe, expect, it } from 'vitest'
import { checkSequence } from './sequence'

function fireball() {
  return [-200, 0, 100].map((offsetMs, t) => ({
    shot: { offsetMs },
    meta: { opticalW: t === 1 ? 20 : 10 },
    images: ['glare', 'currentSpectral'].map((variant) => ({
      variant,
      measurements: {
        fireball: { centerXPx: 12, centerYPx: 30 + t, singleChannelPixels: 0 },
        train: null,
      },
    })),
  }))
}

function train() {
  return [-30000, 0, 60000].map((offsetMs, t) => {
    const upper = { centroidXPx: 100 + t, widthPx: 10 + t, peakDelta: 50 - t }
    const lower = { ...upper, centroidXPx: 100 - t }
    return {
      shot: { offsetMs },
      meta: { opticalW: null },
      images: [{ variant: 'glare', measurements: { fireball: null, train: { upper, lower } } }],
    }
  })
}

describe('matched visual sequences', () => {
  it('uses only the specified samples in time order', () => {
    const close = {
      shot: { offsetMs: 0, closeUp: 'erosion' },
      meta: { opticalW: null },
      images: [],
    }
    checkSequence('V10', [close, ...train().reverse()])
    checkSequence('V08', [...fireball().reverse(), { ...close, shot: { offsetMs: 500 } }])
    checkSequence('V09', [])
    expect(() => checkSequence('V10', [close, ...train().slice(0, 1)])).toThrow('0 ms')
  })

  it.each([0, 1])('requires a moving fireball core in variant %i', (index) => {
    const frames = fireball()
    frames[1]!.images[index]!.measurements.fireball.centerYPx = 32
    expect(() => checkSequence('V08', frames)).toThrow('center Y')
    frames[1]!.images.splice(index, 1)
    expect(() => checkSequence('V08', frames)).toThrow('Missing')
  })

  it('requires the middle sample to have uniquely highest optical power', () => {
    for (const opticalW of [null, 20, 30]) {
      const [first, ...rest] = fireball()
      expect(() => checkSequence('V08', [{ ...first!, meta: { opticalW } }, ...rest])).toThrow(
        'power',
      )
    }
  })

  it.each(['upper', 'lower'] as const)(
    'requires %s drift, widening and fading at each step',
    (side) => {
      for (const field of ['centroidXPx', 'widthPx', 'peakDelta'] as const) {
        const frames = train()
        frames[1]!.images[0]!.measurements.train[side][field] = 100
        expect(() => checkSequence('V10', frames)).toThrow(side)
      }
    },
  )
})
