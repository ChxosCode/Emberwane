import { beforeAll, afterAll, expect, it, vi } from 'vitest'
import stars from '../../../src/assets/catalog-hyg41.csv?raw'
import { parseCatalog } from '../../../src/renderer/catalog'
import { defaultConditions } from '../../../src/simulation/visibility/environment'
import { terrainFromAlpha, clearHorizon } from '../../../src/landscapes/obstruction'
import type { directReading } from './directReadings'

let scenes: typeof import('./scenes')
let read: typeof directReading
const catalog = parseCatalog(stars)
beforeAll(async () => {
  vi.stubGlobal('location', { search: '?phase=d1' })
  vi.resetModules()
  scenes = await import('./scenes')
  read = (await import('./directReadings')).directReading
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function studyAt(id: string) {
  const scene = scenes.scenes.find((c) => c.id === id)!
  return {
    scene,
    settings: scenes.initialSettings(scene),
    starCatalog: () => catalog,
    conditions: () => ({ ...defaultConditions }),
    utcMs: scene.startUtcMs + scene.peakMs,
    view: { ...scene.view },
    terrain: clearHorizon,
  } satisfies Parameters<typeof directReading>[0]
}
it('tracks Castor and Pollux through the drifting veil with real catalog data and exact UTC', () => {
  const sky = studyAt('CL36')
  const castor = read(sky, 'Castor'),
    pollux = read(sky, 'Pollux')
  expect(castor.inView && pollux.inView).toBe(true)
  expect(castor.transmission).toBeCloseTo(0.27, 1)
  expect(pollux.transmission).toBe(1)
  expect(castor.clearMagnitude! + castor.extinctionMag!).toBeCloseTo(castor.receivedMagnitude!, 10)
  expect(castor.transmission! * castor.air!).toBe(castor.total!)
  expect(read(sky, 'catalog', 36850).receivedMagnitude).toBe(castor.receivedMagnitude)
  sky.utcMs += 24000
  expect(read(sky, 'Castor').transmission).toBe(1)
  expect(read(sky, 'Pollux').transmission).toBeLessThan(0.4)
  sky.utcMs -= 24000
  sky.settings.profileLeft = 'linear'
  expect(read(sky, 'Castor')).toEqual(castor)
  expect(read(sky, 'Jupiter').inView).toBe(false)
  expect(read(sky, 'Saturn').status).toBe('Below horizon')
  expect(() => read(sky, 'catalog', 0)).toThrow(/HIP/)
})
it('reports independent transmission and honors the current air and skyline', () => {
  const sky = studyAt('CL36')
  const a = read(sky, 'Castor')
  sky.conditions = () => ({ ...defaultConditions, extinction: 0.45 })
  const b = read(sky, 'Castor')
  expect(a.air!).toBeGreaterThan(b.air!)
  expect(a.transmission).toBe(b.transmission)
  sky.view.altitude = 0
  sky.terrain = terrainFromAlpha(1, 1, Uint8Array.of(255))
  expect(read(sky, 'center').status).toBe('Behind landscape')
})
it.each([
  ['CL23', 'sun'],
  ['CL27', 'moon'],
] as const)('samples the changing disk in %s', (id, name) => {
  const sky = studyAt(id)
  const edge = read(sky, name)
  expect(edge.disk?.partial).toBe(true)
  sky.utcMs -= 8000
  expect(read(sky, name).transmission!).toBeGreaterThan(edge.transmission!)
  sky.conditions = () => ({ ...defaultConditions, sunlight: false, moonlight: false })
  expect(read(sky, name).status).toMatch(/disabled/)
})

it('checks the extended disks and finite source probes against denser beams', async () => {
  const { directEvidence } = await import('./directEvidence')
  const evidence = directEvidence(stars)
  expect(evidence.summary).toMatchObject({ uniform: 120, finite: 800, infinite: 480, disks: 7 })
  expect(evidence.crossings).toHaveLength(6)
  expect(evidence.disks.map((d) => d.seconds)).toEqual([0, 8, 28, 0, 8, 13, 18])
  expect(evidence.summary.maxPathError).toBeLessThan(0.01)
  expect(evidence.summary.maxDiskError).toBeLessThan(0.02)
  expect(evidence.summary.maxDisplayError).toBeLessThan(0.05)
}, 15000)
