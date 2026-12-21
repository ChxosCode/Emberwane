import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { expect, it } from 'vitest'
import { createRun, pass } from './record.ts'
import { engines } from './deviceCandidate.ts'
import { caseIds, pins, targets, views, visualTitle, specials } from './authoredCases.ts'
import {
  confirmView,
  inspectAuthored,
  parity,
  type AuthoredEvidence,
  type VisualResult,
} from './authoredResults.ts'

function matrix(): AuthoredEvidence {
  return {
    lighting: engines.flatMap((engine) =>
      (['open-prairie', 'mountain-valley'] as const).map((landscape) => ({
        engine,
        landscape,
        id: 'D02' as const,
        input: 'source',
        utcMs: 1797235288297,
        sky: 5,
        terrain: 4,
        singles: [
          { sky: 3, terrain: 1 },
          { sky: 4, terrain: 3 },
        ],
      })),
    ),
    journeys: Object.fromEntries(specials.map((n) => [n, {}])),
    views: engines.flatMap((engine) =>
      views(engine).map((id) => {
        const pin = pins.A01
        const tick = new Date(Math.floor(pin.peak / 1000) * 1000).toISOString()
        return {
          engine,
          id,
          utc: tick,
          prepareMs: 1,
          input: 'source',
          light: {
            bright: 2,
            core: 1,
            extent: 80,
            upper: 8,
            lower: 1,
            rgb: [id === 'A03' ? 3 : 2, id === 'A05' ? 3 : 1, 1],
          },
          opening: {
            view: { azimuth: targets[id].az, altitude: targets[id].alt, fov: 8 },
            time: { kind: 'absolute', utcMs: pin.peak },
          },
          readings: {
            Entry: pin.id,
            'Flight model': 'Experiment',
            'Captured UTC': new Date(pin.peak).toISOString().replace('T', ' ').replace('Z', ' UTC'),
            'Reference field': '0°',
            Height: '77.20 km',
            'Air-relative speed': '34.450 km/s',
            'Emitted optical power': '4,162 W',
            'Received magnitude': '−0.77 mag',
            'Reference field chance': '97.61%',
            'Simulated outcome': id === 'A03' ? 'Missed' : 'Seen',
            'Watching best path': '97.61%',
          },
        } satisfies VisualResult
      }),
    ),
  }
}
it('requires the ten references, all visual pairs and the three browser histories', () => {
  const rows = matrix()
  expect(caseIds).toHaveLength(10)
  expect(rows.views).toHaveLength(16)
  expect(parity(rows)).toBe(8)
  rows.views.pop()
  expect(() => parity(rows)).toThrow()
  const extra = matrix()
  extra.views[1] = extra.views[0]!
  expect(() => parity(extra)).toThrow()
  const missing = matrix()
  delete missing.journeys[specials[0]]
  expect(() => parity(missing)).toThrow()
})
it('rejects agreeing empty images, substituted source, changed science and a missing second light', () => {
  const rows = matrix()
  const first = rows.views[0]!
  confirmView(first, 'A01', 'chromium', 'source')
  expect(() => confirmView(first, 'A01', 'chromium', 'other')).toThrow()
  expect(() =>
    confirmView({ ...first, light: { ...first.light, core: 0 } }, 'A01', 'chromium', 'source'),
  ).toThrow()
  const changed = rows.views.find((r) => r.engine === 'webkit' && r.id === 'A01')!
  changed.readings!.Height = '80 km'
  expect(() => parity(rows)).toThrow(/Scientific difference/)
  const same = matrix()
  same.views[1]!.light = same.views[0]!.light
  expect(() => parity(same)).toThrow(/extra light/)
  const monochrome = matrix()
  monochrome.views[3]!.light = monochrome.views[0]!.light
  expect(() => parity(monochrome)).toThrow(/spectrum/)
})
it('requires both landscapes and a positive contribution from each source on every engine', () => {
  const missing = matrix()
  missing.lighting.pop()
  expect(() => parity(missing)).toThrow(/lighting replay/)
  const unlit = matrix()
  unlit.lighting[0]!.terrain = 3
  expect(() => parity(unlit)).toThrow(/fireballs/)
  const dark = matrix()
  dark.lighting[1]!.singles[1]!.sky = 0
  expect(() => parity(dark)).toThrow(/fireballs/)
})
it('classifies missing and substituted journeys as incomplete', () => {
  const names = views('webkit').map(visualTitle)
  names[1] = names[0]!
  const report = {
    config: { rootDir: resolve('e2e-authored') },
    suites: [{ specs: names.map((title) => ({ title, tests: [{}] })) }],
  } as unknown as JSONReport
  expect(inspectAuthored(report, 'webkit', '', matrix()).status).toBe('incomplete')
})
it('withholds a pass without the authored baseline, parity and input checks', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'emberwane-authored-'))
  try {
    const run = createRun(folder, 'authored')
    await run.check('build', () => pass('Built'))
    expect(run.finish().code).toBe(3)
    const missing = run.report.steps.at(-1)!.detail
    for (const step of [
      'authored-science',
      'historical',
      'authored-parity',
      'source-integrity',
      'authored-webkit',
    ])
      expect(missing).toContain(step)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
