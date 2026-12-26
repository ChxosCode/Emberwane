// Independent of Three.js and the study clock. Compare each generated
// optical field with its own finer sweep, preserving the historical control.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  cloudFrame,
  cloudTransmission,
  generatedFootprint,
  densityAt,
} from '../../../src/simulation/clouds/field'
import {
  editLayer,
  weather,
  type Pattern,
  type Weather,
} from '../../../src/simulation/clouds/weather'
import { defaultStructure, type Generator } from '../../../src/simulation/clouds/morphology'
import { generators, passingWindow } from './morphology'
import { compareCrossing, moonlitKey, skyReading } from './measurements'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
const site = { radius: 6371.18 }
const models = Object.keys(generators) as Generator[]
const patterns: Pattern[] = ['fair', 'banks', 'overcast', 'wisps', 'veil']
const seeds = [0, 37, 918, 999999]
function resolve(w: Weather, generator: Generator): Weather {
  return generator === 'original'
    ? w
    : {
        ...w,
        morphology: { version: 1, generator, low: defaultStructure(), high: defaultStructure() },
      }
}

// The horizontal coverage promise applies to the common mask, independently
// of local placement, viewing geometry and model-specific vertical shape.
const coverage = []
for (const pattern of patterns) {
  const deck = pattern === 'wisps' || pattern === 'veil' ? 'high' : 'low'
  for (const target of [0, 10, 30, 50, 70, 90, 100]) {
    let sum = 0
    for (const seed of seeds) {
      const field = editLayer(weather(pattern, seed, 0, site), deck, { coverage: target }, 0)
      const layer = cloudFrame(field, 0)[deck]
      for (let i = 0; i < 128; i++)
        for (let j = 0; j < 128; j++) {
          sum += generatedFootprint(layer, (i + 0.5) * 2.99 - 192, (j + 0.5) * 2.99 - 192).mask
        }
    }
    const actual = (sum * 100) / (seeds.length * 128 ** 2)
    coverage.push({ pattern, target, actual, error: Math.abs(target - actual) })
  }
}
const maxError = Math.max(...coverage.map((c) => c.error))
console.log('Horizontal cover · max percentage point error', maxError)
assert(maxError < 3)

const distribution = []
for (const pattern of patterns)
  for (const generator of models)
    for (const seed of seeds) {
      const w = resolve(weather(pattern, seed, 0, site), generator)
      for (const minutes of [0, 5, 30]) {
        const frame = cloudFrame(w, minutes * 60000)
        const layer = pattern === 'wisps' || pattern === 'veil' ? frame.high : frame.low
        const vertical: number[] = []
        let clear = 0,
          opaque = 0
        for (let i = 0; i < 256; i++) {
          const y = (i + 0.5) / 256,
            r = Math.sqrt(1 - y * y),
            angle = i * 2.3999632297
          const direct = cloudTransmission(frame, {
            x: r * Math.sin(angle),
            y,
            z: -r * Math.cos(angle),
          })
          assert(Number.isFinite(direct) && direct >= 0 && direct <= 1)
          if (direct >= 0.95) clear++
          if (direct <= 0.05) opaque++
          const x = ((i % 16) - 7.5) * 2.99,
            z = (Math.floor(i / 16) - 7.5) * 2.99
          let column = 0
          const n = layer === frame.high ? 1 : 40
          for (let j = 0; j < n; j++) column += densityAt(layer, x, z, (j + 0.5) / n)
          vertical.push((column * layer.layer.depth) / n)
        }
        vertical.sort((a, b) => a - b)
        const depth = vertical.reduce((sum, x) => sum + x, 0) / vertical.length
        assert(Number.isFinite(depth) && depth > 0)
        distribution.push({
          pattern,
          generator,
          seed,
          minutes,
          depth,
          median: vertical[127],
          p95: vertical[243],
          clear,
          opaque,
          partial: 256 - clear - opaque,
        })
      }
    }

const crossings = []
for (const id of ['CL06', 'CL22'])
  for (const generator of models) {
    const source = weather(id === 'CL06' ? 'broken' : 'overcast', 126, moonlitKey - 7991, site)
    const w = resolve(id === 'CL06' ? source : passingWindow(source, moonlitKey), generator)
    const t0 = performance.now()
    const result = compareCrossing(w)
    const elapsedMs = performance.now() - t0
    const fine = compareCrossing(w, null, 0.2, 640)
    const sky = skyReading(w, moonlitKey, { azimuthDeg: 256.15, altitudeDeg: 34 }, null)
    assert.equal(result.id, fine.id)
    assert.equal(result.emittedMs, fine.emittedMs)
    assert(Math.abs(result.clear!.magnitude - 1.715695) < 0.0001)
    assert.equal(!!result.cloudy, !!fine.cloudy)
    const shift = result.cloudy ? result.cloudy.utc - result.clear!.utc : null
    const deltaMs = result.cloudy ? Math.abs(result.cloudy.utc - fine.cloudy!.utc) : null
    const deltaMag = result.cloudy
      ? Math.abs(result.cloudy.magnitude - fine.cloudy!.magnitude)
      : null
    if (id === 'CL06' && generator === 'original') {
      assert.equal(result.cloudy!.magnitude.toFixed(2), '2.43')
      assert.equal(shift!.toFixed(2), '-72.72')
    }
    if (id === 'CL22')
      assert(
        result.cloudy && result.cloudy.fraction < 1,
        'Controlled gap must intersect the flight',
      )
    crossings.push({ id, generator, elapsedMs, result, fine, shift, deltaMs, deltaMag, sky })
    console.log(
      id,
      generator,
      result.cloudy?.magnitude,
      shift,
      deltaMs,
      deltaMag,
      Math.round(elapsedMs) + ' ms',
    )
  }
if (values.out)
  writeFileSync(values.out, JSON.stringify({ seeds, coverage, distribution, crossings }, null, 2), {
    flag: 'wx',
  })
assert(
  crossings.every((r) => r.deltaMs === null || (r.deltaMs < 2 && r.deltaMag! < 0.01)),
  'Resolve time and magnitude convergence',
)
