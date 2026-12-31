import { expect, it } from 'vitest'
import { capture, draw, settle, startExploration } from './observerTestHarness'
import { nextTick } from 'vue'
import { observeAt } from '../astronomy/observation'
import { eclipseAt, eventForActive } from '../astronomy/lunarEclipse'
import { chicago, destinations } from '../exploration/places'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { sampleAt, naturalLight } from '../opportunities/sample'
import { evaluate, searchWindows } from '../opportunities/search'
import { reportSource } from './skyProtocol'
import { describeSky } from './viewSummary'
import { lunarReadings, umbralArea } from './lunarReadings'
import { createScenario, openingAt } from '../scenarios'
import { guideScenario } from '../../e2e/fixtures/guideScenario'

const peak = Date.UTC(2025, 2, 14, 6, 58, 48)
const skyAt = (utcMs = peak, site = chicago.site) => observeAt({ epochUtcMs: utcMs, site }, 0)
const near = skyAt()

it('preserves ordinary lunar phase and sightlines and updates the light only where the Moon is up', () => {
  const current = environment(near, naturalLight)
  const original = environment(near, { ...defaultConditions, atmosphere: 2 })
  expect(current.moon).toEqual(original.moon)
  expect(current.moon.fraction).toBeGreaterThan(0.999)
  expect(current.eclipse?.phase).toBe('total')
  expect(current.eclipseLight).toBeCloseTo(0.00008954, 7)
  expect(current.zenith.limit).toBeCloseTo(6.51, 2)
  expect(original.zenith.limit).toBeCloseTo(5.29, 2)
  expect(lunarReadings(original).note).toContain('Use eclipse lighting')
  const tokyo = skyAt(peak, destinations.find((d) => d.place.name === 'Tokyo')!.site)
  const hidden = environment(tokyo, naturalLight)
  expect(hidden.eclipse).toEqual(current.eclipse)
  expect(hidden.moon.altitudeDeg).toBeLessThan(0)
  expect(Object.fromEntries(lunarReadings(hidden).details)['Visible totality']).toBe(
    'Below horizon',
  )
  expect(hidden.zenith).toEqual(environment(tokyo, defaultConditions).zenith)
  const off = environment(near, { ...naturalLight, moonlight: false })
  expect(off.eclipse).toEqual(current.eclipse)
  expect(off.zenith.moonFraction).toBe(0)
  expect(environment(near, { ...naturalLight, sunlight: false }).eclipseLight).toBe(
    current.eclipseLight,
  )
  for (const time of [peak - 86400000, peak + 86400000, Date.UTC(2026, 1, 2, 1)]) {
    const sky = skyAt(time)
    const light = environment(sky, naturalLight)
    expect(light.eclipse).toBeNull()
    expect(light.eclipseLight).toBe(1)
    expect(light.zenith).toEqual(environment(sky, defaultConditions).zenith)
  }
})
it('reports each actual stage and keeps a near-total partial distinct from 100%', () => {
  const read = (t: number) => lunarReadings(environment(skyAt(t), naturalLight))
  const total = read(peak)
  const t = Object.fromEntries(total.details)
  expect(total.subtitle).toBe('Total lunar eclipse · Totality')
  expect(t).toMatchObject({
    'Geometric phase': 'Full moon',
    'Length of totality': '65 min 28 s',
    'In Earth’s umbra': '100%',
  })
  expect(t['Totality begins']).toContain('01:26:04')
  expect(t).not.toHaveProperty('Visible totality')
  expect(t['Totality ends']).toContain('02:31:32')
  expect(read(Date.UTC(2025, 2, 14, 6, 26, 3)).subtitle).toBe('Total lunar eclipse · Partiality')
  expect(read(Date.UTC(2025, 2, 14, 6, 26, 4)).subtitle).toBe('Total lunar eclipse · Totality')
  expect(read(Date.UTC(2025, 2, 14, 9, 30)).subtitle).toBe(
    'Total lunar eclipse · Penumbral shading',
  )
  expect([0, 0.000002, 0.962, 0.999998, 1].map(umbralArea)).toEqual([
    '0%',
    '<0.1%',
    '96.2%',
    '>99.9%',
    '100%',
  ])
  const june = eventForActive(eclipseAt(Date.UTC(1900, 5, 13, 3, 27)))
  expect(june.kind).toBe('penumbral')
  const sample = environment(near, naturalLight)
  const snapshot = describeSky({
    camera: { azimuth: 202, altitude: 48, fov: 72 },
    sky: near,
    center: '',
    selected: null,
    optics: sample,
    flights: false,
    entries: false,
  })
  expect(snapshot.rows.flat().join(' ')).toContain('Total lunar eclipse')
  expect(snapshot.rows.flat().join(' ')).not.toContain('100% lit')
  expect(snapshot.rows).toContainEqual(['Local eclipse', 'Greatest eclipse'])
})
it('warns about moonset during totality before the later global peak in New York', () => {
  const site = { latitudeDeg: 40.7128, longitudeDeg: -74.006, elevationM: 10 }
  const read = (hour: number, minute: number) =>
    lunarReadings(environment(skyAt(Date.UTC(2026, 2, 3, hour, minute, 7), site), naturalLight))
  expect(read(11, 11).details[0]).toEqual(['Moonset in', '13 min'])
  expect(Object.fromEntries(read(11, 11).details)).toMatchObject({
    'Visible totality': '19 min 34 s',
    'Length of totality': '58 min 20 s',
  })
  expect(read(11, 33).details[0]).toEqual(['Moon', 'Below horizon'])
})
it('keeps guide windows and report provenance consistent with the observed scientific revision', () => {
  const old = { ...defaultConditions, atmosphere: 2 as const }
  const span = { startUtcMs: peak - 600000, endUtcMs: peak + 600000 }
  expect(evaluate(sampleAt(chicago.site, peak), 'moonlight')).toEqual([])
  expect(searchWindows(chicago.site, span, 60000, 'moonlight', 2, naturalLight)).toEqual([])
  expect(searchWindows(chicago.site, span, 60000, 'moonlight', 2, old)[0]?.candidate.title).toBe(
    'A moonlit night',
  )
  const base = { ...guideScenario().sky, showerKey: 'GEM', startMs: peak }
  expect(reportSource({ ...base, conditions: old }, 1)).not.toBe(
    reportSource({ ...base, conditions: naturalLight }, 1),
  )
})
it('travels, saves and resumes at totality while an older sky retains its original light', async () => {
  const app = await startExploration(peak)
  app.playing.value = false
  await nextTick()
  draw()
  const before = capture(app)
  expect(before.sky.lunarEclipses).toBe(1)
  expect(app.currentOptics()?.eclipse?.phase).toBe('total')
  const saved = await app.captureWorkspace()
  if (!saved.ok) throw Error(saved.message)
  const old = guideScenario()
  const legacy = createScenario({
    sky: { ...old.sky, epochUtcMs: peak, landscapeId: before.sky.landscapeId },
    presentation: old.presentation,
    opening: openingAt(peak, before.opening.view),
  })
  if (!legacy.ok) throw Error('Legacy fixture invalid')
  expect(await app.activateScenario(legacy.scenario)).toMatchObject({ ok: true })
  await settle()
  expect(app.currentOptics()?.eclipse).toBeNull()
  expect(capture(app).sky.lunarEclipses).toBeUndefined()
  app.travel.open('time')
  await app.travel.keep({ ...app.travel.initial!, utcMs: peak - 60000 })
  draw()
  expect(app.currentOptics()?.eclipse).toBeNull()
  expect((await app.restoreWorkspace(saved.snapshot)).ok).toBe(true)
  await settle()
  expect(app.currentOptics()?.eclipse?.phase).toBe('total')
  expect(capture(app).sky).toEqual(before.sky)
})
