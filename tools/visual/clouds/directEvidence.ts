import assert from 'node:assert/strict'
import { examples } from '../../../src/observer/examples'
import { flightObserver } from '../../../src/simulation/flights/observer'
import { createFlightQuery } from '../../../src/simulation/flights/region'
import { DEG } from '../../../src/astronomy/frames'
import { observeAt } from '../../../src/astronomy/observation'
import { lunarAt } from '../../../src/astronomy/lunar'
import { clearHorizon } from '../../../src/landscapes/obstruction'
import { parseCatalog } from '../../../src/renderer/catalog'
import {
  cloudDirection,
  cloudExtinctionMag,
  createCloudOptics,
} from '../../../src/simulation/clouds/direct'
import { cloudFrame, cloudTransmission } from '../../../src/simulation/clouds/field'
import { shell } from '../../../src/simulation/clouds/weather'
import { defaultConditions } from '../../../src/simulation/visibility/environment'
import { directReading } from './directReadings'
import { createDisplayBeam } from './displayBeam'
import { moonlitKey, rayAt, measureFlightCrossing } from './measurements'
import { resolveField } from './morphology'
import { fieldCases, slabCases } from './qualityScience'
import { initialSettings, scenes, site } from './scenes'

// Reuse the qualification's thin, dense, layered, overlapping and drifting
// fields. The dense comparator calls the underlying chord solver directly.
export function directPaths() {
  const slabs = slabCases()
  const { fields, rows } = fieldCases()
  const models = {
    thin: createCloudOptics(fields.thin),
    dense: createCloudOptics(fields.dense),
    layers: createCloudOptics(fields.layers),
    regions: createCloudOptics(fields.regions),
    moving: createCloudOptics(fields.moving),
  }
  const paths = []
  for (const row of rows) {
    const { id, offset, altitudeDeg, azimuthDeg } = row
    const model = models[id],
      utc = moonlitKey + offset
    const d = rayAt(row)
    const tau = model.depth(d, utc)
    const fraction = model.ray(d, utc)
    assert.equal(fraction, row.direct)
    paths.push({
      id,
      offset,
      altitudeDeg,
      azimuthDeg,
      tau,
      fraction,
      reference: row.fine,
      rangeKm: null,
    })
    if (offset !== 0) continue
    const w = fields[id],
      frame = cloudFrame(w, utc)
    const distance = (km: number) => shell(w.radius, km, d.y)
    const ranges = [
      w.low.base * 0.9,
      w.low.base + w.low.thickness * 0.5,
      w.high.base * 0.99,
      w.high.base + w.high.thickness * 0.5,
      w.high.base + w.high.thickness + 1,
    ].map(distance)
    for (const [i, rangeKm] of ranges.entries()) {
      const enuKm = { x: d.x * rangeKm, y: -d.z * rangeKm, z: d.y * rangeKm }
      const fraction = model.beam(enuKm, utc)
      if (i === 0) assert.equal(fraction, 1, 'Cloud beyond finite source')
      assert(Math.abs(fraction - model.ray(d, utc, rangeKm)) < 1e-8, 'ENU conversion')
      const reference = cloudTransmission(frame, d, rangeKm, 1280)
      paths.push({
        id,
        offset,
        altitudeDeg,
        azimuthDeg,
        rangeKm,
        fraction,
        reference,
        tau: model.depth(d, utc, rangeKm),
      })
    }
  }
  const tau = Math.max(...paths.map((p) => p.tau))
  const maxPathError = Math.max(...paths.map((p) => Math.abs(p.fraction - p.reference)))
  const maxSlabError = Math.max(...slabs.map((p) => Math.abs(p.actual - p.expected)))
  assert(maxSlabError < 1e-8, 'Uniform chord error')
  assert(maxPathError < 0.01, 'Transmission convergence')
  assert(tau > 20 && Number.isFinite(cloudExtinctionMag(tau)))
  assert(Math.abs(cloudExtinctionMag(1000) - 2500 / Math.LN10) < 1e-10)
  return {
    paths,
    slabs,
    summary: {
      uniform: slabs.length,
      maxSlabError,
      finite: paths.length - rows.length,
      infinite: rows.length,
      maxPathError,
      maxDepth: tau,
      maxLossMag: cloudExtinctionMag(tau),
    },
  }
}

export function directEvidence(csv: string) {
  const catalog = parseCatalog(csv)
  function sceneAt(id: string, seconds: number) {
    const scene = scenes.find((s) => s.id === id)
    assert(scene, 'Missing D.1 scene ' + id)
    return {
      scene,
      settings: initialSettings(scene),
      starCatalog: () => catalog,
      conditions: () => ({ ...defaultConditions }),
      utcMs: scene.startUtcMs + seconds * 1000,
      view: { ...scene.view },
      terrain: clearHorizon,
    }
  }
  const stars = []
  for (const seconds of [8, 32]) {
    const s = sceneAt('CL36', seconds)
    for (const target of ['Castor', 'Pollux', 'Jupiter', 'Saturn'] as const) {
      const r = directReading(s, target)
      const base = s.settings.profileLeft
      s.settings.profileLeft = 'linear'
      assert.deepEqual(directReading(s, target), r, 'Profile changed direct reading')
      s.settings.profileLeft = base
      if (target === 'Saturn') assert.equal(r.status, 'Below horizon')
      else assert(r.receivedMagnitude !== null && r.total !== null)
      if (target === 'Castor' || target === 'Pollux') {
        const exposed = (seconds === 8) === (target === 'Pollux')
        if (exposed) assert.equal(r.transmission, 1)
        else assert(r.transmission! > 0 && r.transmission! < 0.4)
      }
      stars.push({ target, seconds, ...r })
    }
  }
  const disks = []
  for (const id of ['CL23', 'CL27']) {
    const source = id === 'CL23' ? 'sun' : 'moon'
    for (const seconds of source === 'sun' ? [0, 8, 28] : [0, 8, 13, 18]) {
      const s = sceneAt(id, seconds)
      const reading = directReading(s, source)
      const { disk, utc, direction } = reading
      assert(disk?.hasLight)
      const sky = observeAt({ site: site(s.scene), epochUtcMs: utc }, 0)
      const moon = lunarAt(sky)
      const radius =
        source === 'sun'
          ? Math.asin(695700 / Math.hypot(sky.sunEciKm.x, sky.sunEciKm.y, sky.sunEciKm.z))
          : (moon.diameterDeg * DEG) / 2
      const options = source === 'moon' ? { sun: cloudDirection(moon.sunDirectionEnu) } : {}
      const field = resolveField(s.settings, 'left')
      const d = rayAt(direction)
      const reference = createCloudOptics(field, 640).disk(d, utc, radius, {
        ...options,
        samples: 513,
      })
      const fast =
        source === 'sun'
          ? createCloudOptics(field, 32).disk(d, utc, radius, { samples: 37 }).receivedFraction
          : null
      if (seconds === 8) assert(disk.partial, 'No edge across disk')
      disks.push({ id, seconds, utc, disk, reference: reference.mean, fast })
    }
  }
  const crossings = []
  const { target, observation, seed, shower } = examples.moonlit
  const observer = flightObserver(observation.site)
  const flight = createFlightQuery(
    observation.site,
    seed,
    shower,
  )(moonlitKey - 1000, moonlitKey + 1000).find((f) => f.entry.id === target.id)
  assert(flight)
  for (const id of ['CL06', 'CL22']) {
    const s = sceneAt(id, 7.991)
    const field = resolveField(s.settings, 'left')
    const dense = createCloudOptics(field, 1280),
      exact = createCloudOptics(field),
      display = createDisplayBeam(field)
    const measure = measureFlightCrossing(flight, observer, exact.ray)
    assert(measure.clear && measure.cloudy)
    const shiftMs = measure.cloudy.utc - measure.clear.utc
    assert.equal(shiftMs, id === 'CL06' ? -3.25 : -78.15625)
    // Revisit the same source instants after a six-hour jump. The display
    // sample is the incident direct beam, before shutter aggregation.
    for (const utc of [measure.emittedMs, measure.clear.utc, measure.cloudy.utc]) {
      const enu: import('../../../src/astronomy/vector').Vec3 = observer.direction(
        observer.measure(flight, utc).position,
      ).enu
      const visual = display(enu, utc)
      const science = exact.beam(enu, utc)
      const reference = dense.beam(enu, utc)
      display(enu, utc + 21600000)
      assert.equal(display(enu, utc), visual)
      assert(Math.abs(science - reference) < 0.01, 'Meteor direct beam convergence')
      crossings.push({ id, utc, enu, visual, science, reference, shiftMs })
    }
  }
  const maxDisplayError = Math.max(...crossings.map((r) => Math.abs(r.visual - r.reference)))
  assert(maxDisplayError < 0.05, 'Display beam convergence')
  const { paths, slabs, summary } = directPaths()
  const maxDiskError = Math.max(...disks.map((r) => Math.abs(r.disk.mean - r.reference)))
  const maxGlareError = Math.max(
    ...disks.map((r) => (r.fast === null ? 0 : Math.abs(r.fast - r.reference))),
  )
  assert(maxDiskError < 0.02, 'Disk mean convergence')
  assert(maxGlareError < 0.05, 'Solar glare convergence')
  return {
    edition: 'D.1',
    paths,
    slabs,
    stars,
    disks,
    crossings,
    summary: { ...summary, disks: disks.length, maxDiskError, maxGlareError, maxDisplayError },
  }
}
