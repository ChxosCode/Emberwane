// Run with the D.1.5 scene registry, independently of the display or gallery.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <fresh directory>')
const out = resolve(values.out)
Object.defineProperty(globalThis, 'location', {
  value: { search: '?phase=d15' },
  configurable: true,
})
const { initialSettings, scenes } = await import('./scenes')
const { resolveField } = await import('./morphology')
const { directCrossing, measureFlightCrossing, moonlitKey } = await import('./measurements')
const { examples } = await import('../../../src/observer/examples')
const { flightObserver } = await import('../../../src/simulation/flights/observer')
const { createFlightQuery } = await import('../../../src/simulation/flights/region')
const { createCloudOptics } = await import('../../../src/simulation/clouds/direct')
const { createDisplayBeam } = await import('./displayBeam')
const { active } = await import('../../../src/simulation/clouds/weather')
const { target, observation, seed, shower } = examples.moonlit
const observer = flightObserver(observation.site)
const flight = createFlightQuery(
  observation.site,
  seed,
  shower,
)(moonlitKey - 1000, moonlitKey + 1000).find((f) => f.entry.id === target.id)
assert(flight)
const crossings = []
for (const scene of scenes) {
  const s = initialSettings(scene)
  assert(
    s.field && !active(s.field, 'high') && s.field.regions.every((r) => r.deck === 'low'),
    scene.id,
  )
  if (scene.source !== 'AU09') continue
  for (const art of ['current', 'revived', 'evolved'] as const) {
    s.art = art
    const w = resolveField(s, 'left')
    const normal = directCrossing(w, 0.2)
    const dense = createCloudOptics(w, 1280)
    const fine = measureFlightCrossing(
      flight,
      observer,
      { depth: dense.depth, extinction: 0.2 },
      0.2,
    )
    assert(normal.clear && normal.cloudy && fine.clear && fine.cloudy)
    assert.equal(normal.id, target.id)
    assert.equal(normal.emittedMs, flight.peakMs)
    const timeErrorMs = Math.abs(normal.cloudy.utc - fine.cloudy.utc)
    const magError = Math.abs(normal.cloudy.magnitude - fine.cloudy.magnitude)
    assert(timeErrorMs < 2 && magError < 0.01, scene.id + ' ' + art + ' peak convergence')
    const display = createDisplayBeam(w)
    const samples = [normal.emittedMs, normal.clear.utc, normal.cloudy.utc].map((utc) => {
      const enu = observer.direction(observer.measure(flight, utc).position).enu
      const visual = display(enu, utc)
      display(enu, utc + 6 * 3600000)
      assert.equal(visual, display(enu, utc))
      const reference = dense.beam(enu, utc)
      assert(Math.abs(visual - reference) < 0.05, 'Display beam convergence')
      return { utc, visual, reference }
    })
    const row = {
      id: scene.id,
      art,
      shiftMs: normal.cloudy.utc - normal.clear.utc,
      timeErrorMs,
      magError,
    }
    console.log(row)
    crossings.push({ ...row, normal, fine, samples })
  }
}
assert.equal(crossings.length, 9)
await mkdir(out, { recursive: true })
await writeFile(
  join(out, 'results.json'),
  JSON.stringify({ scenes: scenes.length, crossings }, null, 2),
  { flag: 'wx' },
)
