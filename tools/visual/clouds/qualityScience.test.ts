import { beforeAll, expect, it } from 'vitest'
import { examples } from '../../../src/observer/examples'
import { collectScience } from './qualityScience'
import { verifyScience, scienceSummary, type ScienceReport } from './scienceReport'

let report: ScienceReport
beforeAll(() => {
  const data = collectScience()
  report = JSON.parse(JSON.stringify({ ...data, summary: scienceSummary(data) }))
}, 15000)

it('reconstructs reported evidence for four cloud crossings in two showers', () => {
  const summary = verifyScience(report)
  expect(summary).toMatchObject({
    profiles: ['balanced', 'linear'],
    crossings: 4,
    distinctFlights: 3,
    shiftsMs: { CL06: -3.25, CL22: -78.15625 },
    slabPaths: 120,
    fieldRays: 480,
  })
  expect(report.crossings.map((c) => c.target)).toEqual([
    examples.moonlit.target,
    examples.moonlit.target,
    examples.watch.target,
    examples.watchPerseids.target,
  ])
  expect(summary.shiftsMs.watch).toBeGreaterThan(0)
  expect(summary.shiftsMs.watchPerseids).toBeLessThan(-100)
  expect(summary.worstPeakMs).toBeLessThan(2)
  expect(summary.worstPeakMag).toBeLessThan(0.01)
  expect(summary.maxTransmissionError).toBeLessThan(0.01)
  expect(summary.maxDepthError).toBeLessThan(1e-8)
})

it('rejects a changed replay, empirical identity or finer sweep', () => {
  const data = structuredClone(report)
  const row = data.crossings[3]!
  row.rewind.cloudy!.utc += 0.5
  expect(() => verifyScience(data)).toThrow(/replay/)
  row.rewind = row.result
  row.target = { ...row.target, id: examples.watch.target.id }
  expect(() => verifyScience(data)).toThrow()
  row.target = report.crossings[3]!.target
  row.fine.cloudy!.utc += 3
  expect(() => verifyScience(data)).toThrow(/converge/)
})

it('requires every probe at its original angle and distance and recomputes all summary values', () => {
  const data = structuredClone(report)
  data.slabs[1]!.actual += 0.01
  expect(() => verifyScience(data)).toThrow(/path/)
  data.slabs = report.slabs
  data.field.rows.pop()
  expect(() => verifyScience(data)).toThrow()
  data.field.rows = report.field.rows
  data.summary.fieldRays = 0
  expect(() => verifyScience(data)).toThrow(/summary/)
})
