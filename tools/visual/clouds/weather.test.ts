import { expect, it } from 'vitest'
import { observeAt } from '../../../src/astronomy/observation'
import { resolveScenario } from '../../../src/scenarios'
import {
  airColumn,
  airColumns,
  billows,
  weatherMap,
  mapSize,
  noiseSize,
  airHeight,
  airWidth,
} from './fields'
import { scenes, scenario, initialSettings } from './scenes'
import {
  clearingAt,
  decks,
  editLayer,
  motion,
  seedOffset,
  selectMethod,
  shellDistance,
  skyRay,
} from './weather'

it('validates all reference skies and leaves weather outside portable settings', () => {
  expect(new Set(scenes.map((s) => s.id)).size).toBe(12)
  for (const scene of scenes) {
    const s = scenario(scene),
      result = resolveScenario(s)
    if (!result.ok) throw Error(JSON.stringify(result.issues))
    expect(result.resolved.openingUtcMs).toBe(scene.startUtcMs)
    expect(s.meteors?.length ?? 0).toBe(scene.id === 'CL08' ? 2 : 0)
    expect(s.sky).not.toHaveProperty('weather')
    expect(s.sky.landscapeId).toBe(scene.landscape)
    expect(s.opening.view).toEqual(scene.view)
  }
  expect(scenes[5]!.startUtcMs + scenes[5]!.peakMs).toBe(Date.parse('2024-12-14T08:06:07.991Z'))
  expect(scenes[7]!.startUtcMs + scenes[7]!.peakMs).toBe(1797235288297.2683)
})
it('holds the weather and geometry fixed across both light pollution cases', () => {
  const rural = scenes[8]!,
    city = scenes[9]!
  expect(initialSettings(rural)).toEqual(initialSettings(city))
  const a = scenario(rural),
    b = scenario(city)
  expect(a.sky.conditions.skyMag).toBe(22)
  expect(b.sky.conditions.skyMag).toBe(17)
  expect({ ...a, sky: { ...a.sky, conditions: { ...a.sky.conditions, skyMag: 17 } } }).toEqual(b)
})
it('compares distinct techniques without resetting layer edits', () => {
  const s = initialSettings(scenes[0]!)
  const before = { ...s }
  selectMethod(s, 'A')
  expect(s).toEqual({ ...before, method: 'A', other: 'B' })
  selectMethod(s, 'C')
  expect(s).toEqual({ ...before, method: 'C', other: 'B' })
  const next = initialSettings(scenes[4]!, { ...s, split: true, divide: 30 })
  expect(next).toMatchObject({
    method: 'C',
    other: 'B',
    split: true,
    divide: 30,
    low: { amount: 0 },
  })
})
it('keeps a continuous pose when wind, bearing or evolution is edited and seeks analytically', () => {
  const l = decks('layered').low
  const moment = 43.25437
  const initial = motion(l, moment)
  const stopped = editLayer(editLayer(l, 'speed', 0, moment), 'evolution', 0, moment)
  expect(motion(stopped, 500)).toEqual({ ...initial, at: 500 })
  const east = editLayer(editLayer(l, 'speed', 20, moment), 'heading', 90, moment)
  expect(motion(east, moment)).toEqual(initial)
  expect(motion(east, moment + 100).offset.x).toBeCloseTo(initial.offset.x + 2, 12)
  expect(motion(east, moment - 100).offset.x).toBeCloseTo(initial.offset.x - 2, 12)
  expect(motion(l, moment)).toEqual(initial)
})
it('matches the camera projection, horizon curvature and moving clearing at the chosen UTC', () => {
  const view = { azimuth: 0, altitude: 0, fov: 90 }
  expect(skyRay(view)).toEqual({ x: 0, y: 0, z: -1 })
  const right = skyRay(view, 1, 0, 2)
  expect(right.x / -right.z).toBeCloseTo(2, 12)
  const l = decks('grey').low
  expect(clearingAt(l, 'low', 15, skyRay(view, 0, -1), 1)).toBeNull()
  const center = skyRay({ ...view, altitude: 90 })
  const spot = clearingAt(l, 'low', 15, center, 1)!
  expect(spot.center.x + motion(l, 15).offset.x).toBeCloseTo(0, 12)
  expect(spot.center.z + motion(l, 15).offset.z).toBeCloseTo(0, 12)
  for (const y of [0, 0.001, 0.1, 0.5, 1]) {
    const d = shellDistance(y, l.base)
    expect(Math.sqrt(6371 ** 2 + d * d + 2 * 6371 * y * d) - 6371).toBeCloseTo(l.base, 10)
  }
})
it('resolves the altitude-dependent solar shadow and vertical scale heights', () => {
  const s = scenario(scenes[3]!)
  const sun = observeAt(s.sky, 8).sun.altitudeDeg
  const mu = Math.sin((sun * Math.PI) / 180)
  expect(airColumn(1.6, mu)[3]).toBe(0)
  expect(airColumn(8, mu)[3]).toBe(1)
  const [m, a, o] = airColumn(0, 1)
  expect(m).toBeCloseTo(8, 1)
  expect(a).toBeCloseTo(1.2, 1)
  expect(o).toBeCloseTo(15, 1)
  const table = airColumns()
  expect(table).toHaveLength(airWidth * airHeight * 4)
  expect(table.every((v) => Number.isFinite(v) && v >= 0 && v < 65504)).toBe(true)
})
it('makes stable noise textures with independent horizontal coverage ranks', () => {
  const fields = weatherMap(),
    puffs = billows()
  expect(fields).toHaveLength(4 * mapSize ** 2)
  expect(puffs).toHaveLength(noiseSize ** 3)
  const second = weatherMap(),
    again = billows()
  expect(fields.every((v, i) => v === second[i])).toBe(true)
  expect(puffs.every((v, i) => v === again[i])).toBe(true)
  expect(seedOffset(999999)).not.toEqual(seedOffset(999998))
  for (const c of [0, 1]) {
    let count = 0
    for (let i = c; i < fields.length; i += 4) if (fields[i]! > 191) count++
    expect(count / (mapSize * mapSize)).toBeCloseTo(0.25, 2)
  }
})
