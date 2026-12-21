import { expect, it } from 'vitest'
import { timing, compareTimings, methods, productionMethods } from './metrics'

const sample = {
  start: 100,
  end: 2100,
  catalog: [100, 120, 180, 2010],
  cpuMs: [4, 3, 5, 2],
  contextLost: false,
  hidden: false,
  waits: [],
}
it('records stalls, counts real submissions and leaves an unavailable GPU timer blank', () => {
  expect(timing(sample, [], 2000)).toMatchObject({
    cpuMs: 3.5,
    gpuMs: null,
    queries: 0,
    frames: { draws: 4, perSecond: 2, gapMs: 1830 },
  })
  expect(timing(sample, [4, 1, 2], 1997)).toMatchObject({ gpuMs: 2, gpuP95Ms: 4, queries: 3 })
  expect(() => timing({ ...sample, hidden: true }, [], 2000)).toThrow()
  expect(() => timing({ ...sample, catalog: [] }, [], 2000)).toThrow()
  expect(() => timing(sample, [], 0)).toThrow()
  expect(() => timing({ ...sample, waits: [40] }, [], 2000)).toThrow()
})

it('compares the same scene, camera and drawing density only', () => {
  const rows = methods.map((method, i) => ({
    method,
    scene: 'AU02' as const,
    pan: false,
    dpr: 1,
    cpuMs: i + 1,
    gpuMs: i === 2 ? null : 3 * i + 2,
  }))
  expect(compareTimings(rows).map((r) => r.addedGpuMs)).toEqual([0, 3, null])
  expect(
    compareTimings(rows.map((r) => ({ ...r, gpuMs: r.method === 'off' ? null : 5 }))).map(
      (r) => r.addedGpuMs,
    ),
  ).toEqual([null, null, null])
  expect(() => compareTimings([rows[0]!, rows[1]!, rows[1]!])).toThrow()
  const current = productionMethods.map((method, i) => ({ ...rows[i]!, method }))
  expect(compareTimings(current, productionMethods).map((r) => r.addedGpuMs)).toEqual([0, 3, null])
  expect(() => compareTimings(current)).toThrow()
  expect(() => compareTimings(rows, productionMethods)).toThrow()
  for (const change of [{ dpr: 2 }, { pan: true }, { scene: 'AU08' as const }]) {
    expect(() => compareTimings([{ ...rows[0]!, ...change }, ...rows.slice(1)])).toThrow()
  }
})
