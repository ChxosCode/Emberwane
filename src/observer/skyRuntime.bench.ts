// One in-process worker, with the same structured clone, validation and
// playback cache as the UI. Measure retained knots, not process memory.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { geminidShower, perseidShower, type ShowerDefinition } from '../simulation/showers'
import { createNumericalSky, WORKER_BYTES } from '../simulation/flights/numericalSky'
import { traceBytes } from '../simulation/solutions'
import { createSkyBuffer } from './skyBuffer'
import type { SkyService } from './skyService'
import { clearHorizon } from './terrain'
import { validateSkyResponse } from './skyValidation'
const MiB = 1048576
const mib = (n: number) => +(n / MiB).toFixed(2)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const sustained = process.argv.includes('--sustained')
const cycles = Number(
  process.argv.find((arg) => arg.startsWith('--cycles='))?.slice(9) ?? (sustained ? 1 : 2),
)
if (!Number.isInteger(cycles) || cycles < 1 || cycles > 20) throw Error('Use --cycles=1 through 20')

function measure(shower: ShowerDefinition, structure: 'intact' | 'erosion') {
  const start = shower === geminidShower ? Date.UTC(2026, 11, 14, 8) : Date.UTC(2026, 7, 13, 8)
  const seconds = sustained ? 300 : structure === 'intact' ? 70 : 10
  const config = {
    site,
    seed: 837294,
    shower,
    profile: 'reference',
    structure,
    model: 'thermal',
    terrain: clearHorizon,
  } as const
  const sky = createNumericalSky(
    site,
    config.seed,
    config.model,
    WORKER_BYTES,
    config.profile,
    0,
    structure,
    shower,
  )
  let pending: (() => void) | undefined
  let workerPeak = 0,
    pagePeak = 0,
    activePeak = 0,
    retainedPeak = 0,
    totalPeak = 0,
    overlapPeak = 0,
    arrivalPeak = 0
  const costs: number[] = []
  const request: SkyService['request'] = (job, complete) => {
    if (job.kind !== 'exposure' || pending) throw Error('Unexpected work')
    pending = () => {
      const iterator = sky.exposure(job, new Set(job.known))
      let step = iterator.next()
      while (!step.done) step = iterator.next()
      const window = structuredClone(step.value)
      const arrived = window.traces.reduce((sum, t) => sum + traceBytes(t), 0)
      const worker = sky.stats().bytes
      arrivalPeak = Math.max(arrivalPeak, arrived)
      overlapPeak = Math.max(overlapPeak, worker + buffer.stats().bytes + arrived)
      const begin = performance.now()
      const result = { kind: 'exposure', window } as const
      validateSkyResponse(config, job, result)
      complete(result)
      costs.push(performance.now() - begin)
      const { bytes, displayedBytes, workingBytes } = buffer.stats()
      assert(worker <= WORKER_BYTES)
      assert(bytes <= Math.max(16 * MiB, workingBytes))
      workerPeak = Math.max(workerPeak, worker)
      pagePeak = Math.max(pagePeak, displayedBytes)
      activePeak = Math.max(activePeak, workingBytes)
      retainedPeak = Math.max(retainedPeak, bytes)
      totalPeak = Math.max(totalPeak, worker + bytes)
    }
    return () => {
      pending = undefined
    }
  }
  const buffer = createSkyBuffer({ request, generation: 1 }, () => {})
  let digest: string | undefined
  const ends: number[] = []
  for (let cycle = 0; cycle < cycles; cycle++) {
    const hash = createHash('sha256')
    for (let i = 0; i < seconds; i++) {
      const utc = start + i * 1000
      let dispatches = 0
      for (;;) {
        const visible = buffer.read(utc, shower.defaults.minimumMg, true)
        const next = pending
        if (!next) {
          assert(visible && !buffer.failed(), `Invalid or stranded page ${i}: ${buffer.issue()}`)
          hash.update(
            JSON.stringify(
              visible.map((m) => [m.entry.id, m.peakMs, m.endMs, m.sampleMotion(utc)]),
            ),
          )
          break
        }
        assert(++dispatches <= 4, 'Redundant prefetch')
        pending = undefined
        next()
      }
    }
    const actual = hash.digest('hex')
    digest ??= actual
    assert.equal(actual, digest, 'Playback diverged on rewind')
    ends.push(mib(sky.stats().bytes + buffer.stats().bytes))
    buffer.reset()
    assert.equal(buffer.stats().bytes, 0)
  }
  costs.sort((a, b) => a - b)
  return {
    shower: shower.id,
    structure,
    seconds,
    cycles,
    worker: mib(workerPeak),
    page: mib(pagePeak),
    active: mib(activePeak),
    playback: mib(retainedPeak),
    combined: mib(totalPeak),
    incoming: mib(arrivalPeak),
    overlap: mib(overlapPeak),
    ends: ends.join(' / '),
    evictions: sky.stats().evictions,
    validationP95ms: +costs[Math.ceil(costs.length * 0.95) - 1]!.toFixed(2),
  }
}
console.log(
  'Thermal, Chicago 08 UTC, seed 837294. Sizes in MiB of packed knots. Includes lookahead.',
)
for (const structure of sustained ? (['intact'] as const) : (['intact', 'erosion'] as const))
  for (const shower of [geminidShower, perseidShower])
    console.log(JSON.stringify(measure(shower, structure)))
