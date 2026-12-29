// Run separately from visual capture. Timestamp submitted sky frames.
// This measures neither RAF callbacks nor physical display presentation.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from '@playwright/test'
import { cadence, percentile } from '../../release/performance/metrics.ts'
import { pacing } from '../../release/performance/qualification.ts'
import type { dustStudy } from './dustStatus'
import { references } from './reference.ts'
import type { cometPerformance } from './renderPolicy'

type StudyWindow = typeof window & {
  cometPerformance: typeof cometPerformance
  dustStudy: typeof dustStudy
}
const modes = ['sky', 'refined2', 'integrated'] as const
type Mode = (typeof modes)[number]
type Case = {
  mode: Mode
  utc: number
  rate: 1 | 3600
  ms: number
  pan: boolean
  coldUtc: number | null
}

// Playwright serializes this function. Record exact draw instants on the page,
// without protocol round-trips, WebGL readbacks or forcing a new render.
async function measure(spec: Case) {
  const { cometStudy: s, cometPerformance: counters, dustStudy: dust } = window as StudyWindow
  if (!counters || !Object.values(counters).every(Number.isFinite))
    throw Error('Expected the Phase D study with renderer counters')
  const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))
  const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
  async function until(test: () => boolean) {
    const deadline = performance.now() + 30000
    while (!test()) {
      if (performance.now() > deadline || s.error || dust.error)
        throw Error(s.error || dust.error || 'Comet draw timed out')
      await frame()
    }
  }
  const offset = spec.utc - s.scene.startUtcMs
  const lead = 250
  Object.assign(s.settings, { mode: spec.mode, split: false, hold: null, follow: false })
  s.resetView()
  s.setRate(spec.rate)
  s.seek(offset - lead * spec.rate)
  await s.settle()
  await until(
    () => Math.abs(counters.lastUtcMs - s.utcMs) < 0.01 && (spec.mode === 'sky' || dust.ready),
  )
  if (!s.ready || s.playing || document.hidden || s.rate !== spec.rate || s.settings.split)
    throw Error('Invalid study start')
  let interrupted = false
  const interrupt = () => (interrupted = true)
  document.addEventListener('visibilitychange', interrupt)
  const previous = Object.getOwnPropertyDescriptor(counters, 'submissions')!
  const draws: number[] = []
  const camera: number[] = []
  let count = counters.submissions
  let cameraAt = 0,
    firstUtc = 0,
    lastUtc = 0
  let seekAt = 0,
    headMs: number | null = null,
    dustMs: number | null = null
  let recording = false
  Object.defineProperty(counters, 'submissions', {
    configurable: true,
    enumerable: true,
    get: () => count,
    set(n: number) {
      count = n
      const now = performance.now()
      if (recording) {
        if (!draws.length) firstUtc = counters.lastUtcMs
        lastUtc = counters.lastUtcMs
        draws.push(now)
        if (cameraAt) {
          camera.push(now - cameraAt)
          cameraAt = 0
        }
      }
      if (seekAt && spec.coldUtc !== null && Math.abs(counters.lastUtcMs - spec.coldUtc) < 0.01) {
        headMs ??= now - seekAt
        if (dust.ready) dustMs ??= now - seekAt
      }
    },
  })
  try {
    s.toggle()
    await until(() => counters.lastUtcMs >= spec.utc)
    const before = { ...counters },
      start = performance.now()
    const azimuth = s.view.azimuth
    recording = true
    if (spec.pan) {
      while (performance.now() < start + spec.ms) {
        cameraAt = performance.now()
        s.view.azimuth = azimuth + 9 * Math.sin(((cameraAt - start) * 2 * Math.PI) / spec.ms)
        await until(() => !cameraAt)
      }
    } else await wait(spec.ms)
    recording = false
    const end = performance.now(),
      after = { ...counters }
    const cacheBytes = dust.bytes
    if (!s.playing || !s.ready || s.settings.mode !== spec.mode || dust.error)
      throw Error('Playback interrupted')
    s.toggle()
    await s.settle()

    let idle = null
    if (spec.coldUtc !== null) {
      // Change the requested UTC on the same comet and already-warm worker.
      // Neither of the two new maps can be in the four-map playback window.
      seekAt = performance.now()
      s.seek(spec.coldUtc - s.scene.startUtcMs)
      await until(() => dustMs !== null)
      await s.settle()
      await wait(500)
      const utc = s.utcMs,
        startIdle = performance.now(),
        n = count
      await wait(10000)
      idle = { wallMs: performance.now() - startIdle, draws: count - n, driftMs: s.utcMs - utc }
    }
    if (interrupted || document.hidden || !s.ready || s.playing || s.error || dust.error)
      throw Error('Interrupted or hidden study')
    return {
      start,
      end,
      before,
      after,
      firstUtc,
      lastUtc,
      draws,
      camera,
      idle,
      headMs,
      dustMs,
      cacheBytes,
    }
  } finally {
    Object.defineProperty(counters, 'submissions', { ...previous, value: count })
    document.removeEventListener('visibilitychange', interrupt)
    if (s.playing) s.toggle()
  }
}

async function timed(page: Page, spec: Case) {
  const raw = await page.evaluate(measure, spec)
  const { start, end, before, after, firstUtc, lastUtc, draws, camera, idle, headMs, dustMs } = raw
  const timing = cadence(draws, start, end)
  assert(timing.draws >= 2 && timing.draws === after.submissions - before.submissions)
  assert(firstUtc >= spec.utc && lastUtc > firstUtc && end - start >= spec.ms - 2)
  const driftMs = (lastUtc - firstUtc) / spec.rate - (draws.at(-1)! - draws[0]!)
  const cameraP95 = percentile(camera, 0.95)
  if (spec.pan) assert(cameraP95 !== null)
  if (spec.coldUtc !== null) assert(headMs !== null && dustMs !== null && dustMs >= headMs)
  return {
    ...spec,
    timing,
    cameraP95,
    driftMs,
    headMs,
    dustMs,
    idle,
    cacheBytes: raw.cacheBytes,
    firstUtc,
    lastUtc,
    diffuse: after.diffuse - before.diffuse,
    uploads: after.uploads - before.uploads,
    builds: after.builds - before.builds,
    misses: after.misses - before.misses,
    elapsedMs: end - start,
    drawsMs: draws.map((at) => at - start),
  }
}

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5197/' },
    out: { type: 'string' },
    wide: { type: 'boolean', default: false },
    matrix: { type: 'boolean', default: false },
  },
})
const origin = new URL(values.url)
assert(
  origin.protocol === 'http:' &&
    origin.hostname === '127.0.0.1' &&
    origin.pathname === '/' &&
    !origin.username &&
    !origin.password &&
    !origin.hash &&
    !origin.search,
  'Use the local study root',
)
assert(values.out, 'Specify a fresh evidence directory with --out')
await mkdir(values.out)
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    process.platform === 'darwin' ? '--use-angle=metal' : '--enable-unsafe-swiftshader',
  ],
})
const faults: string[] = []
const runs: Array<
  Awaited<ReturnType<typeof timed>> & { scene: string; dpr: number; clouds: boolean; round: number }
> = []
const summary: Array<{
  scene: string
  dpr: number
  clouds: boolean
  mode: Mode
  result: ReturnType<typeof pacing>
}> = []
const report = {
  browser: browser.version(),
  url: origin.href,
  wide: values.wide,
  matrix: values.matrix || values.wide,
  viewport: { width: 1280, height: 800 },
  runs,
  summary,
  faults,
  completed: false,
}
try {
  const repeats = values.wide ? 3 : 1
  for (const dpr of report.matrix ? [1, 2] : [1]) {
    for (const scene of ['M2', 'H1', 'N4'] as const) {
      const page = await browser.newPage({
        viewport: report.viewport,
        deviceScaleFactor: dpr,
        reducedMotion: 'reduce',
      })
      page.on('pageerror', (e) => faults.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') faults.push(m.text())
      })
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort(),
      )
      await page.goto(new URL('?phase=d&scene=' + scene, origin).href)
      await page.waitForFunction(() => window.cometStudy?.ready)
      const utc = Date.parse(references[scene].utc)
      assert.equal(await page.evaluate(() => window.cometStudy.utcMs), utc)
      for (const clouds of report.matrix && scene === 'M2' ? [false, true] : [false]) {
        if (clouds)
          await page.evaluate(async () => {
            await window.cometStudy.clouds.change('scattered')
            await window.cometStudy.settle()
          })
        assert.equal(await page.evaluate(() => window.cometStudy.clouds.enabled), clouds)
        for (let round = 0; round < repeats; round++) {
          for (let i = 0; i < modes.length; i++) {
            const mode = modes[(i + round) % modes.length]!
            const result = await timed(page, {
              mode,
              utc,
              rate: 1,
              ms: values.wide ? 5000 : values.matrix ? 2000 : 1200,
              pan: false,
              coldUtc:
                scene === 'M2' && mode === 'integrated' && !clouds && round === 0
                  ? Date.parse(references.M1.utc)
                  : null,
            })
            runs.push({ scene, dpr, clouds, round, ...result })
            console.log(
              scene,
              dpr,
              clouds ? 'scattered' : 'clear',
              mode,
              result.timing.perSecond.toFixed(1),
              'draws/s',
              result.timing.p95,
              'p95',
            )
          }
        }
        for (const mode of modes) {
          const normal = runs.filter(
            (r) =>
              r.scene === scene &&
              r.dpr === dpr &&
              r.clouds === clouds &&
              r.mode === mode &&
              r.rate === 1 &&
              !r.pan,
          )
          const result = pacing(normal.map((r) => r.timing))
          summary.push({ scene, dpr, clouds, mode, result })
          if (result.status !== 'pass') console.log(result.status, result.detail)
        }
        if (scene === 'M2') {
          for (const pan of report.matrix ? [false, true] : [false]) {
            const stress = await timed(page, {
              mode: 'integrated',
              utc: pan ? utc : utc - 3600000,
              rate: pan ? 1 : 3600,
              ms: pan ? 2000 : 3000,
              pan,
              coldUtc: null,
            })
            runs.push({ scene, dpr, clouds, round: 0, ...stress })
          }
        }
      }
      await page.close()
    }
  }
  assert.deepEqual(faults, [])
  for (const r of runs) {
    assert(r.cacheBytes <= 4 * 1024 * 1024)
    if (r.idle) assert(r.idle.draws === 0 && r.idle.driftMs === 0, 'Changed settled pause')
    if (r.cameraP95 !== null && r.cameraP95 > 50)
      console.log('Camera response requires review', r.cameraP95)
  }
  report.completed = true
} finally {
  await writeFile(join(values.out, 'performance.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
