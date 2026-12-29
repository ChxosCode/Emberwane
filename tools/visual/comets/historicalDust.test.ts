import { expect, it } from 'vitest'
import { cometCatalog, type CometId } from '../../../src/astronomy/comets'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { DEG } from '../../../src/astronomy/frames'
import {
  emitDust,
  population,
  projection,
  type Grain,
} from '../../../src/astronomy/comets/dustDynamics'
import {
  historyDays,
  dustSize,
  dustFrameBytes,
  type DustRequest,
} from '../../../src/astronomy/comets/dustProtocol'
import {
  characterWeight,
  coordinates,
  reconstructDust,
  texelArea,
  withGuide,
} from '../../../src/astronomy/comets/historicalDust'
import { references } from './reference'
import { settings, sides } from './bridge'
import { dustInterval } from '../../../src/astronomy/comets/dustGrid'

const mark = { 'hale-bopp': references.H1, neowise: references.N4, mcnaught: references.M2 }
function at(id: CometId, utcMs = Date.parse(mark[id].utc)): DustRequest {
  return { id, utcMs, site: mark[id].site }
}

it.each(cometCatalog)(
  'keeps $name launch history inside support at both catalog boundaries',
  (a) => {
    for (const utcMs of [a.startUtcMs, a.untilUtcMs - 1]) {
      const frame = projection(at(a.id, utcMs))
      expect(frame.epoch).toBeLessThan(utcMs)
      const { x, y, r } = frame.project(frame.nucleus)
      expect(Math.hypot(x, y, r)).toBe(0)
      expect(frame.guide(historyDays[a.id], 1.63).r).toBeGreaterThan(0)
    }
    expect(() => projection(at(a.id, a.untilUtcMs))).toThrow()
  },
)

it('represents both signs and integrates the solid angle of a 100° cap', () => {
  const positive = coordinates({ x: 3, y: -4, r: 5 }, 100)
  const negative = coordinates({ x: -3, y: 4, r: 5 }, 100)
  expect(positive.x + negative.x).toBeCloseTo(dustSize - 1)
  expect(positive.y + negative.y).toBeCloseTo(dustSize - 1)
  const center = (dustSize - 1) / 2
  let area = 0
  for (let x = 0; x < dustSize; x++)
    for (let y = 0; y < dustSize; y++)
      if ((x - center) ** 2 + (y - center) ** 2 < (0.48 * dustSize) ** 2)
        area += texelArea(x, y, 100)
  expect((area * DEG ** 2) / (2 * Math.PI * (1 - Math.cos(100 * DEG)))).toBeCloseTo(1, 2)
})

it('sorts sub- and super-unity beta grains and preserves the NEOWISE trough', () => {
  const frame = projection(at('neowise'))
  expect(frame.guide(5, 1.63).r).toBeGreaterThan(frame.guide(5, 0.42).r)
  for (const beta of [0.42, 1.63])
    expect(population('neowise', beta)).toBeGreaterThan(population('neowise', 1) * 5)
  const moved = projection({ ...at('neowise'), site: references.M2.site })
  expect(moved.guide(12, 0.42).r).not.toEqual(frame.guide(12, 0.42).r)
})

it('tracks identical dated McNaught releases across seeks, with older resolved striae', () => {
  function example(delta: number) {
    const f = projection(at('mcnaught', at('mcnaught').utcMs + delta))
    const groups = new Map<number, Grain>()
    emitDust(f, (g) => {
      if (g.daughter && g.ageDays > 3 && !groups.has(g.release)) groups.set(g.release, g)
    })
    return groups
  }
  const first = example(0),
    second = example(MS_PER_DAY)
  const cohort = Array.from(first.values()).find((g) => g.ageDays > 7 && g.ageDays < 9)!
  expect(second.get(cohort.release)?.beta).toBe(cohort.beta)
  expect(second.get(cohort.release)?.r).not.toEqual(cohort.r)
  expect(example(0).get(cohort.release)).toEqual(cohort)
})

it.each(cometCatalog)(
  'checks $name against a longer release history at the reference date',
  ({ id }) => {
    const frame = projection(at(id))
    function sum(scale: number) {
      let outer = 0
      emitDust(
        frame,
        (g) => {
          if (g.r > 1) outer += g.flux
        },
        historyDays[id] * scale,
      )
      return outer
    }
    expect(sum(1) / sum(1.25)).toBeGreaterThan(0.98)
  },
)

it('reconstructs NEOWISE without fragment light after a distant seek and bounds late loss', () => {
  const map = reconstructDust(at('neowise'))
  const late = reconstructDust(at('neowise', Date.parse('2020-08-16T12:00Z')))
  expect(late.coverageDeg).toBeGreaterThan(map.coverageDeg)
  expect(late.clippedFraction).toBeLessThan(0.001)
  const channels = [0, 1, 2, 3].map((k) => map.data.some((v, i) => v > 0 && i % 4 === k))
  expect(channels).toEqual([true, true, true, false])
  expect(Buffer.compare(map.data, reconstructDust(at('neowise')).data)).toBe(0)
})

it('isolates primary light, fragment light and overlays without overwriting a cached field', () => {
  const map = reconstructDust(at('mcnaught'))
  expect(map.data.byteLength).toEqual(dustFrameBytes)
  const frozen = map.data.slice()
  const ages = withGuide(map, 'synchrones')
  const responses = withGuide(map, 'syndynes')
  expect(Buffer.compare(map.data, frozen)).toBe(0)
  expect(Buffer.compare(ages, responses)).not.toBe(0)
  for (const overlay of [ages, responses]) {
    expect(overlay.some((v, i) => i % 4 === 1 && v > 0)).toBe(true)
    expect(overlay.some((v, i) => i % 4 !== 1 && v !== frozen[i])).toBe(false)
  }
  expect(map.data.some((v, i) => i % 4 === 2 && v > 0 && !frozen[i + 1])).toBe(true)
  expect(map.data.some((v, i) => i % 4 === 3 && v > 0)).toBe(true)
})

it('favors a distinct McNaught ridge and allows older NEOWISE material to fade', () => {
  const grain = { ageDays: 7, beta: 1.3, daughter: false }
  const primary = characterWeight('mcnaught', grain)
  expect(primary).toBeGreaterThan(characterWeight('mcnaught', { ...grain, daughter: true }))
  expect(primary).toBeGreaterThan(characterWeight('mcnaught', { ...grain, beta: 0.7 }))
  for (const beta of [0.42, 1.63]) {
    const old = characterWeight('neowise', { ...grain, beta, ageDays: 29 })
    expect(old).toBeGreaterThan(0)
    expect(old).toBeLessThan(characterWeight('neowise', { ...grain, beta }))
  }
})

it('compares II against the original Refined Hybrid and preserves earlier pairs', () => {
  expect(sides({ ...settings('refined2'), split: true })).toEqual(['refined2', 'refined'])
  const s = settings('refined')
  expect(sides(s)).toEqual(['refined', 'refined'])
  s.split = true
  expect(sides(s)).toEqual(['refined', 'evolving'])
  s.swapped = true
  expect(sides(s)).toEqual(['evolving', 'refined'])
  for (const mode of ['evolving', 'fixed'] as const)
    expect(sides({ ...settings(mode), split: true })).toEqual(['evolving', 'fixed'])
})

it('resolves the moving M2 fan between hourly maps against a direct reconstruction', () => {
  const request = at('mcnaught')
  const { before, after } = dustInterval(request.id, request.utcMs)!
  const a = reconstructDust({ ...request, utcMs: before })
  const b = reconstructDust({ ...request, utcMs: after })
  const direct = reconstructDust({ ...request, utcMs: (before + after) / 2 })
  expect(a.coverageDeg).toBe(b.coverageDeg)
  const decode = (value: number) => 2 ** (value / 9) - 1
  const center = (dustSize - 1) / 2
  let signal = 0,
    error = 0
  for (let i = 0; i < dustSize * dustSize; i++) {
    const x = i % dustSize,
      y = Math.floor(i / dustSize)
    const r =
      (direct.coverageDeg * ((x - center) ** 2 + (y - center) ** 2)) / (0.48 * dustSize) ** 2
    if (r < 0.5 || r > 30) continue
    const estimate = Math.sqrt((decode(a.data[4 * i]!) + decode(b.data[4 * i]!)) / 2)
    const truth = Math.sqrt(decode(direct.data[4 * i]!))
    const area = texelArea(x, y, direct.coverageDeg)
    signal += area * truth
    error += area * Math.abs(truth - estimate)
  }
  expect(error / signal).toBeLessThan(0.02)
})
