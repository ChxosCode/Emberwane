import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ephemerisAt } from '../../astronomy/ephemeris'
import { fluxAt, geminidFlux, validateFlux } from '../arrivals/flux'
import { massFractionAbove, validateMass } from '../arrivals/sampling'
import { showerRegistry } from './index'
import { perseidFlux, perseidMass, perseidReference } from './perseidActivity'
import manifest from '../../../tools/perseids/sources/manifest.json'
import report from '../../../docs/perseids/summary.json'

const grid = Array.from({ length: 89 }, (_, i) => 124 + i / 4)
const { nodes } = perseidFlux

// Independent reduction of the three pinned, corrected profiles using
// the simulator's own longitude interpolation. Each season's mass-unit
// factor cancels when normalized to its own peak.
function normalizedSeason(year: number) {
  const source = manifest.files.find((file) => file.year === year)!
  const bytes = readFileSync('tools/perseids/sources/' + source.file)
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(source.sha256)
  const lines = bytes.toString().trim().split(/\r?\n/)
  const columns = lines
    .find((line) => line.startsWith('# Sol bin'))!
    .split(',')
    .map((s) => s.trim())
  const x = columns.indexOf('TAP-weighted Sol (deg)')
  const y = columns.indexOf('Flux@+6.5M (met / 1000 km^2 h)')
  expect(x).toBe(2)
  expect(y).toBe(year < 2022 ? 3 : 4)
  const samples = lines
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(','))
    .filter((row) => row[x]?.trim())
    .map((row) => [Number(row[x]), Number(row[y]) / 1000] as const)
  validateFlux({ nodes: samples })
  const flux = grid.map((lon) => fluxAt({ nodes: samples }, lon))
  const peak = Math.max(...flux)
  return flux.map((v) => v / peak)
}

describe('PER v1 annual reference', () => {
  it('supplies the public Perseids and leaves the GEM scale alone', () => {
    validateFlux(perseidFlux)
    validateMass(perseidMass)
    expect(perseidReference).toMatchObject({
      id: 'PER',
      version: 1,
      nominalZhr: 100,
      peakFlux: 0.0305,
    })
    const per = showerRegistry.get('PER', 1)
    expect(per.populations[0]!.activity).toEqual({ profile: perseidFlux })
    expect(per.defaults.minimumMg).toBe(0.022)
    expect(showerRegistry.get('GEM', 1).defaults.minimumMg).toBe(0.2)
    expect(fluxAt(geminidFlux, 261.98)).toBe(0.02004)
  })
  it('reproduces every interior node from the training seasons alone', () => {
    expect(perseidReference.shapeYears).toEqual([2022, 2023, 2024])
    const relative = perseidReference.shapeYears.map(normalizedSeason)
    const medians = grid.map((_, i) => relative.map((row) => row[i]!).sort((a, b) => a - b)[1]!)
    const smooth = medians.map((v, i) =>
      i === 0 || i === grid.length - 1 ? v : (medians[i - 1]! + 2 * v + medians[i + 1]!) / 4,
    )
    const peak = Math.max(...smooth)
    expect(nodes.slice(1, -1)).toEqual(
      grid.map((x, i) => [x, Number(((smooth[i]! * 0.0305) / peak).toFixed(8))]),
    )
    expect(grid[smooth.indexOf(peak)]).toBe(perseidReference.peakLongitudeDeg)
    expect(perseidReference.peakLongitudeDeg).toBe(140)
    expect(fluxAt(perseidFlux, 140)).toBe(0.0305)
    expect(fluxAt(perseidFlux, -220)).toBe(0.0305)
    expect(fluxAt(perseidFlux, 500.125)).toBeCloseTo((0.0305 + fluxAt(perseidFlux, 140.25)) / 2, 13)
  })
  it('tapers to the start and exclusive end of the calendar season', () => {
    const start = ephemerisAt(Date.UTC(2026, 6, 17)).solarLongitudeJ2000Deg
    const end = ephemerisAt(Date.UTC(2026, 7, 25)).solarLongitudeJ2000Deg
    expect(nodes[0][0]).toBeCloseTo(start, 8)
    expect(nodes.at(-1)![0]).toBeCloseTo(end, 8)
    for (const x of [0, start - 1, start, end, end + 1, 261.98])
      expect(fluxAt(perseidFlux, x)).toBeCloseTo(0, 12)
    expect(fluxAt(perseidFlux, (start + 124) / 2)).toBeCloseTo(fluxAt(perseidFlux, 124) / 2, 12)
    expect(fluxAt(perseidFlux, (146 + end) / 2)).toBeCloseTo(fluxAt(perseidFlux, 146) / 2, 12)
  })
  it('matches the live bounded power law for both indices and every reported cap', () => {
    expect(perseidMass).toEqual({ minMg: 0.022, maxMg: 1e6, index: 1.8 })
    expect(report.mass.map((m) => m.thresholdMg)).toEqual([
      0.022, 0.05, 0.1, 0.2, 0.3, 1, 10, 100, 1000,
    ])
    for (const [i, row] of report.mass.entries()) {
      const f = (index: number, maxMg = 1e6) =>
        perseidReference.peakFlux *
        massFractionAbove({ ...perseidMass, index, maxMg }, row.thresholdMg)
      expect(f(1.8)).toBeCloseTo(row.primary, 12)
      expect(f(1.75)).toBeCloseTo(row.alternate, 12)
      for (const [cap, fluxes] of Object.entries(report.fluxByCapMgInThresholdOrder))
        expect(f(1.8, Number(cap))).toBeCloseTo(fluxes[i]!, 12)
    }
    expect(report.mass[4]!.primary).toBeCloseTo(0.00377171334, 10)
    expect(report.secondaryReference.flux).toBe(0.00468)
    expect(report.fluxViaMagnitude).toBeCloseTo(0.00465908, 8)
  })
})
