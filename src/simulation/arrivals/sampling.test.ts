import { describe, expect, it } from 'vitest'
import {
  arrivalFractions,
  blockStreams,
  massFractionAbove,
  randomStream,
  sampleMass,
  validateMass,
} from './sampling'

describe('addressable random streams', () => {
  it('preserves generator v1 words when reusing shower, population and UTC keys', () => {
    const gem = blockStreams('GEM.1.v1.837294', 'stream', Date.UTC(2026, 11, 14, 8, 1, 20))
    const per = blockStreams('PER.1.v1.837294', 'stream', Date.UTC(2026, 7, 13, 8, 18, 20))
    const old = blockStreams('GEM.1.v1.-9007199254740991', 'dust', Date.UTC(1900, 0, 1))
    const words = (draw: () => number) =>
      Array.from({ length: 4 }, () => Math.floor(draw() * 2 ** 32))
    expect(words(gem(1, 11, 'time'))).toEqual([2994567189, 3515770761, 2441841474, 4138162287])
    expect(words(per(-38, -4, 1, 'mass'))).toEqual([4290326296, 998359115, 148039815, 1990031897])
    expect(words(old(0, -17, 4, 'radiant'))).toEqual([
      3084698729, 3649919458, 2115545982, 3490458924,
    ])
  })

  it('keeps repeated and interleaved draws identical to the full key sequence', () => {
    for (const utc of [-2208988800000, -10000, 0, 1786586400000]) {
      const keys = ['PER.1.v1.837294', 'stream', utc] as const
      const block = blockStreams(...keys)
      for (const [x, y] of [
        [-38, -4],
        [0, 0],
        [1, 11],
      ] as const) {
        const time = block(x, y, 'time')
        const reference = randomStream(...keys, x, y, 'time')
        for (const property of ['position', 'radiant', 'velocity', 'mass']) {
          const event = block(x, y, 0, property)
          const full = randomStream(...keys, x, y, 0, property)
          const first = full()
          expect(event()).toBe(first)
          expect(time()).toBe(reference())
          expect(block(x, y, 0, property)()).toBe(first)
          expect(event()).toBe(full())
        }
      }
    }
  })

  it('replays fixed 32-bit words regardless of draws from a sibling stream', () => {
    const mass = randomStream('GEM', 0, -2, 8400000000000, 'mass')
    const speed = randomStream('GEM', 0, -2, 8400000000000, 'speed')
    const words = Array.from({ length: 5 }, () => {
      speed()
      return Math.floor(mass() * 2 ** 32)
    })
    expect(words).toEqual([2091173374, 3279047259, 2216056676, 1146408855, 2776270462])
  })

  it('distinguishes typed keys, labels and times beyond the low 32 bits', () => {
    const keys = [
      [1],
      ['1'],
      [-1],
      [2 ** 32 - 1],
      [2 ** 32 + 1],
      [1.25],
      ['1.25'],
      ['x', 'yz'],
      ['xy', 'z'],
      ['xyz'],
      ['xyz', ''],
    ]
    const draws = keys.map((tuple) => randomStream(...tuple)())
    expect(new Set(draws).size).toBe(keys.length)
    expect(draws.every((value) => value > 0 && value < 1)).toBe(true)
    expect(() => randomStream(NaN)).toThrow(RangeError)
  })
})

describe('linear Poisson arrivals', () => {
  it('handles empty intervals and rejects impossible rates and degenerate uniforms', () => {
    expect(arrivalFractions(0, 0, randomStream())).toEqual([])
    for (const value of [-1, NaN, Infinity]) {
      expect(() => arrivalFractions(value, 0, randomStream())).toThrow(RangeError)
    }
    expect(() => arrivalFractions(3, 3, () => 1)).toThrow(RangeError)
  })

  it('matches the Poisson mean, variance and probability of inactivity across seeded cells', () => {
    const n = 50000
    let sum = 0,
      squares = 0,
      quiet = 0
    for (let i = 0; i < n; i++) {
      const count = arrivalFractions(3, 3, randomStream('GEM', 1, 28982102112 + i, 'times')).length
      sum += count
      squares += count ** 2
      if (!count) quiet++
    }
    expect(Math.abs(sum / n - 3)).toBeLessThan(0.04)
    expect(Math.abs(squares / n - (sum / n) ** 2 - 3)).toBeLessThan(0.12)
    expect(Math.abs(quiet / n - Math.exp(-3))).toBeLessThan(0.005)
  })

  it.each([
    [0, 40000],
    [40000, 0],
    [20000, 20000],
  ])('recovers unit exponential gaps for intensity %i to %i', (start, end) => {
    const times = arrivalFractions(start, end, randomStream('gaps'))
    let previous = 0,
      short = 0,
      long = 0
    for (const t of times) {
      const intensity = start * t + ((end - start) * t * t) / 2
      const gap = intensity - previous
      if (gap < 0.1) short++
      if (gap > 3) long++
      previous = intensity
    }
    expect(times.length).toBeGreaterThan(19000)
    expect(times.length).toBeLessThan(21000)
    expect(times.every((t, i) => t >= 0 && t < 1 && (!i || t > times[i - 1]!))).toBe(true)
    expect(Math.abs(short / times.length - (1 - Math.exp(-0.1)))).toBeLessThan(0.012)
    expect(Math.abs(long / times.length - Math.exp(-3))).toBeLessThan(0.01)
  })
})

describe('bounded differential mass law', () => {
  const mass = { minMg: 0.2, maxMg: 1000000, index: 1.7 }

  it('matches the analytic fraction above a second mass threshold', () => {
    const draw = randomStream('GEM', 'mass')
    let large = 0
    const n = 50000
    for (let i = 0; i < n; i++) {
      const mg = sampleMass(mass, draw)
      if (mg >= 1) large++
    }
    const expected = (1 - mass.maxMg ** -0.7) / (mass.minMg ** -0.7 - mass.maxMg ** -0.7)
    expect(massFractionAbove(mass, 1)).toBeCloseTo(expected, 12)
    expect(Math.abs(large / n - expected)).toBeLessThan(0.01)
    expect(massFractionAbove(mass, mass.minMg)).toBe(1)
    expect(massFractionAbove(mass, mass.maxMg)).toBe(0)
  })

  it.each([0.7, 1 - 1e-9, 1, 1 + 1e-9, 1.7])('inverts the normalized CDF for index %f', (index) => {
    const dist = { ...mass, index }
    for (const p of [1e-9, 0.2, 0.5, 0.97, 1 - 1e-9]) {
      const mg = sampleMass(dist, () => p)
      expect(mg).toBeGreaterThanOrEqual(dist.minMg)
      expect(mg).toBeLessThanOrEqual(dist.maxMg)
      expect(massFractionAbove(dist, mg)).toBeCloseTo(1 - p, 9)
    }
  })

  it('rejects nonpositive masses, reversed bounds and invalid exponents', () => {
    for (const bad of [
      { minMg: 0 },
      { maxMg: Infinity },
      { maxMg: 0.1 },
      { index: NaN },
      { index: -1 },
    ]) {
      expect(() => validateMass({ ...mass, ...bad })).toThrow(RangeError)
    }
  })
})
