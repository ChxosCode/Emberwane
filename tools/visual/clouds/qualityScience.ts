// The qualification exercises the same TypeScript sightlines as Readings.
// Terrain masks, visual filtering and observer detection are separate checks.
import assert from 'node:assert/strict'
import { examples } from '../../../src/observer/examples'
import { airProfile } from '../../../src/simulation/optics/profile'
import { flightObserver } from '../../../src/simulation/flights/observer'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { cloudFrame, cloudTransmission, opticalDepth } from '../../../src/simulation/clouds/field'
import {
  weather,
  editLayer,
  editRegion,
  placeRegion,
  type Weather,
  type Pattern,
} from '../../../src/simulation/clouds/weather'
import { defaultStructure } from '../../../src/simulation/clouds/morphology'
import { compareCrossing, measureFlightCrossing, moonlitKey, rayAt } from './measurements'
import { passingWindow, resolveField } from './morphology'
import { initialSettings, scenes } from './scenes'
import { profileView } from './profiles'
import { slabPaths, crossingIds, fieldRays, type CrossingId } from './scienceReport'

const site = examples.moonlit.observation.site
const air = airProfile(0.2, site.elevationM)
function sky(
  pattern: Pattern,
  seed = 126,
  start = examples.moonlit.observation.epochUtcMs,
  sculpted = false,
): Weather {
  return {
    ...weather(pattern, seed, start, air),
    morphology: {
      version: 1,
      generator: sculpted ? 'sculpted' : 'specialized',
      low: defaultStructure(),
      high: defaultStructure(),
    },
  }
}

// Use the same renderer and worker input adapters as the viewer. A
// capture’s field must not depend on the profile or on the resolution.
function workerField(w: Weather, profileLeft: 'balanced' | 'linear') {
  const { generator, low, high } = w.morphology!
  const settings = {
    ...initialSettings(scenes[1]!),
    profileLeft,
    field: w,
    left: generator,
    structure: { low, high },
  }
  const profile = profileView(settings).spatial!.pair[0]
  const field = resolveField(settings, 'left')
  assert.deepEqual(field, w)
  return { field, profile }
}

export function crossingCase(id: CrossingId) {
  const guide = examples[id === 'watch' || id === 'watchPerseids' ? id : 'moonlit']
  const { target, observation, seed, shower } = guide
  const observer = flightObserver(observation.site)
  const newQuery = () => createFlightQuery(observation.site, seed, shower)
  const query = newQuery()
  const resolve = (q: typeof query) =>
    q(target.utcMs, target.utcMs + 3000).find(
      (f) => f.entry.id === target.id && f.entry.utcMs === target.utcMs,
    )
  const flight = resolve(query)
  assert(flight, 'Missing ' + guide.label + ' crossing')
  const p = observer.measure(flight, flight.peakMs)
  assert(!p.occluded && p.altitudeDeg > 0)
  // Two additional guided meteors get an aimed, drifting low bank at
  // fixed optical depth. The cloud seed is independent of each shower.
  let field: Weather
  if (id === 'CL06') field = sky('broken')
  else if (id === 'CL22') field = passingWindow(sky('overcast'), moonlitKey)
  else {
    const clear = sky('clear', 37, observation.epochUtcMs)
    const bank = editLayer(clear, 'low', { depth: 2.4 }, flight.peakMs)
    field = placeRegion(bank, 'low', 'cloud', rayAt(p), flight.peakMs)
  }
  const balanced = workerField(field, 'balanced')
  const measure = (step: number, steps: number) => {
    if (id === 'CL06' || id === 'CL22') return compareCrossing(balanced.field, null, step, steps)
    return measureFlightCrossing(
      flight,
      observer,
      (ray, utc, range) => cloudTransmission(cloudFrame(balanced.field, utc), ray, range, steps),
      step,
    )
  }
  const result = measure(0.5, 320)
  const fine = measure(0.2, 640)
  // Exercise a nonlocal request, discard the old entry block and revisit.
  const later = target.utcMs + 6 * 3600000
  query(later, later + 2000)
  cloudFrame(field, later)
  const replay = resolve(newQuery())
  assert(replay)
  assert.deepEqual(replay, flight)
  const linear = workerField(field, 'linear')
  assert.deepEqual(linear.field, balanced.field)
  const rewind = measureFlightCrossing(replay, observer, (ray, utc, range) =>
    cloudTransmission(cloudFrame(linear.field, utc), ray, range, 320),
  )
  return {
    id,
    seed,
    target,
    profiles: { balanced: balanced.profile, linear: linear.profile },
    weather: field,
    onset: flight.onsetMs,
    end: flight.endMs,
    rangeKm: p.rangeKm,
    altitudeDeg: p.altitudeDeg,
    speedKmS: flight.entry.relativeKmS,
    result,
    fine,
    rewind,
  }
}

// Unit density gives an analytic path length against which the sampled
// liquid and ice paths can be checked regardless of the noise field.
export function slabCases() {
  const rows = []
  for (const spec of slabPaths(air.radius)) {
    const { deck, base, thickness, depth, altitudeDeg, rangeKm } = spec
    const frame = cloudFrame(
      editLayer(sky('layered'), deck, { base, thickness, depth }, moonlitKey),
      moonlitKey,
    )[deck]
    const ray = rayAt({ azimuthDeg: 117, altitudeDeg })
    const actual = opticalDepth(frame, ray, rangeKm ?? Infinity, 64, () => 1)
    rows.push({ ...spec, actual })
  }
  return rows
}

export function fieldCases() {
  const thin = editLayer(
    sky('layered'),
    'low',
    { base: 0.3, thickness: 0.2, depth: 0.1 },
    moonlitKey,
  )
  const dense = editLayer(
    sky('overcast'),
    'low',
    { base: 2.5, thickness: 3, depth: 24 },
    moonlitKey,
  )
  const layers = sky('layered', 153, examples.moonlit.observation.epochUtcMs, true)
  const aim = rayAt({ azimuthDeg: 180, altitudeDeg: 35 })
  let regions = sky('clear')
  for (let i = 0; i < 8; i++) {
    const field = placeRegion(regions, 'low', i === 3 ? 'clearing' : 'cloud', aim, moonlitKey)
    regions =
      i === 3
        ? editRegion(field, field.nextId - 1, { radius: 0.1, drift: false }, moonlitKey)
        : field
  }
  const moving = editRegion(regions, 4, { drift: true }, moonlitKey)
  const fields = { thin, dense, layers, regions, moving }
  const rows = []
  for (const spec of fieldRays()) {
    const frame = cloudFrame(fields[spec.id], moonlitKey + spec.offset)
    const ray = rayAt(spec)
    const direct = cloudTransmission(frame, ray, Infinity, 320)
    const fine = cloudTransmission(frame, ray, Infinity, 1280)
    rows.push({ ...spec, direct, fine })
  }
  for (const row of rows.filter((r) => r.offset === 0)) {
    const revisited = cloudFrame(fields[row.id], moonlitKey)
    assert.equal(cloudTransmission(revisited, rayAt(row), Infinity, 320), row.direct)
  }
  return { fields, rows }
}

export function collectScience() {
  return {
    edition: 'C.5.5' as const,
    radius: air.radius,
    crossings: crossingIds.map(crossingCase),
    slabs: slabCases(),
    field: fieldCases(),
  }
}
