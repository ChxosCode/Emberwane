// Run solo on the dedicated study server with captures and other timing
// jobs stopped. The same clear playback is reused within one matched round.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { defaultTuning, type LightingView } from './lighting.ts'
import { recordWindow, variation, verifyWindow, type Interval } from './reconstructionTiming.ts'
import {
  repeatSampling,
  samplingChoice,
  samplingState,
  timedSamplers,
  timingScenes,
  type SamplingChoice,
} from './reviewSampling.ts'
import type { Filter, Precision } from './reconstruction.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    dpr: { type: 'string', default: '1' },
    scenes: { type: 'string' },
    profiles: { type: 'string' },
    repeats: { type: 'string' },
    bytes: { type: 'boolean' },
    sampling: { type: 'boolean' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
  'Use a loopback study URL',
)
const sampling = !!values.sampling
const edition = sampling ? 'C.5.4.2' : 'C.5.4.1'
url.search = sampling ? '?phase=c542' : '?phase=c541'
const normal = ['CL02', 'CL03', 'CL04', 'CL06', 'CL11', 'CL22', 'CL24', 'CL25', 'CL27', 'CL30']
const repeat = new Set(['CL02', 'CL04', 'CL06', 'CL22', 'CL25'])
const byteScenes = ['CL23', 'CL29']
const ids =
  values.scenes?.split(',') ??
  (sampling ? timingScenes : [...normal, ...(values.bytes ? byteScenes : [])])
const dpr = Number(values.dpr)
const repeats = values.repeats === undefined ? null : Number(values.repeats)
assert(
  values.out &&
    [1, 2].includes(dpr) &&
    ids.every(
      (id) =>
        /^CL(0[1-9]|[12][0-9]|3[0-5])$/.test(id) && id !== 'CL12' && (sampling || id <= 'CL30'),
    ) &&
    new Set(ids).size === ids.length &&
    (repeats === null || (Number.isInteger(repeats) && repeats > 0 && repeats <= 9)),
  'Use --out <new folder> [--scenes CL02,CL06] [--dpr 1|2] [--profiles <list>] [--repeats 1…9] [--bytes]',
)
const out = resolve(values.out)
const profiles = {
  analytical: { light: 'analytical', air: 'transport' },
  distance: { light: 'analytical', air: 'distance' },
  hybrid: { light: 'hybrid', air: 'transport' },
} as const satisfies Record<string, LightingView>
type Profile = keyof typeof profiles
const available = sampling ? [...timedSamplers] : Object.keys(profiles)
const selected = values.profiles?.split(',') ?? available
assert(
  selected.every((x) => available.includes(x)) && new Set(selected).size === selected.length,
  'Choose unique profiles from ' + available.join(', '),
)
type Trial = { profile: Profile; filter: Filter; precision: Precision; sampling?: SamplingChoice }
const name = (t: Trial | null) =>
  t?.sampling?.label ?? (t ? [t.profile, t.filter, t.precision].join(' · ') : 'Clear')
function order(id: string, n: number) {
  const trials: (Trial | null)[] = [null]
  if (sampling) {
    for (const march of selected as (typeof timedSamplers)[number][]) {
      if (n && !values.profiles && !values.repeats && march !== 'fixed' && march !== 'combined')
        continue
      trials.push({
        profile: 'analytical',
        filter: 'linear',
        precision: values.bytes ? 'byte' : 'auto',
        sampling: samplingChoice(march),
      })
    }
    return n % 2 ? trials.reverse() : trials
  }
  // Full suite for the first sweep. Additional rounds concentrate on
  // Analytical + Phase B in the five priority scenes unless overridden.
  for (const profile of selected as Profile[]) {
    if (n && !values.profiles && !values.repeats && profile !== 'analytical') continue
    const precision = values.bytes && (values.scenes || byteScenes.includes(id)) ? 'byte' : 'auto'
    if (profile === 'analytical') trials.push({ profile, precision, filter: 'encoded' })
    trials.push({ profile, precision, filter: 'linear' })
  }
  return n % 2 ? trials.reverse() : trials
}
async function select(p: Page, id: string) {
  const shot = await p.evaluate(
    async ({ id, tuning }) => {
      const s = window.cloudStudy
      if (s.playing) s.toggle()
      await s.select(id)
      if (!s.ready || s.scene.id !== id) throw Error(s.error || id)
      s.resetView()
      s.setRate(1)
      Object.assign(s.settings, {
        method: 'B',
        split: false,
        left: id === 'CL03' ? 'sculpted' : 'specialized',
        frozen: null,
        isolation: 'both',
        quality: 'standard',
        diagnostic: 'final',
        tuning,
      })
      s.seek(s.scene.peakMs)
      await s.settle()
      return {
        id,
        name: s.scene.name,
        view: { ...s.view },
        at: s.utcMs,
        landscape: s.landscape,
        field: s.settings.field!,
        generator: s.settings.left,
        structure: s.settings.structure,
        air: s.settings.air,
        tuning,
        sunlight: s.sunlight,
        moonlight: s.moonlight,
      }
    },
    { id, tuning: defaultTuning() },
  )
  if (id !== 'CL06' && id !== 'CL22')
    return { ...shot, interval: { start: shot.at - 250, end: shot.at + 250 } as Interval }
  // Read unrounded worker results. Never assume the brightest clouded
  // instant coincides with the key frame or with the clear observation.
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  await p.keyboard.press('h')
  await button('Adjust clouds').click()
  await button('Readings').click()
  await button('Measure meteor').click()
  const peak = async (name: string) => {
    const b = button(name + ' peak')
    await expect(b).toBeEnabled()
    const time = Number(await b.getAttribute('data-utc'))
    assert(Math.abs(time - shot.at) < 500, 'Invalid peak')
    return time
  }
  const peaks = {
    emission: await peak('Emission'),
    clear: await peak('Clear'),
    cloudy: await peak('Cloudy'),
  }
  assert.equal(peaks.cloudy - peaks.clear, id === 'CL06' ? -3.25 : -78.15625)
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const interval: Interval = {
    start: peaks.clear - 1000,
    end: peaks.clear + 1000,
    peaks,
    target: 'GEM.1.v1.837294.stream.2v8wx0.1.10.0',
  }
  return { ...shot, interval }
}
type Shot = Awaited<ReturnType<typeof select>>
async function run(p: Page, shot: Shot, trial: Trial | null, first: boolean, gpu: boolean) {
  const { interval } = shot
  const requested = trial
    ? {
        method: 'B',
        filterLeft: trial.filter,
        filterRight: trial.filter === 'linear' ? 'encoded' : 'linear',
        precision: trial.precision,
        lightingLeft: profiles[trial.profile],
        lightingRight: profiles[trial.profile],
        ...(trial.sampling && samplingState(trial.sampling)),
      }
    : { method: 'off' }
  const measured = await p.evaluate(
    async ({ at, requested, first, gpu }) => {
      const s = window.cloudStudy
      Object.assign(s.settings, requested)
      s.seek(at - s.scene.startUtcMs)
      await s.settle()
      const cfg = s.settings
      const solo = window.cloudResources!()
      if (
        cfg.method !== requested.method ||
        cfg.split ||
        cfg.quality !== 'standard' ||
        cfg.diagnostic !== 'final' ||
        cfg.isolation !== 'both' ||
        s.utcMs !== at ||
        s.playing ||
        s.rate !== 1 ||
        !s.ready
      )
        throw Error('Wrong solo settings')
      if (requested.method === 'off') {
        if (solo.targets || solo.bytes || solo.diffuseFormat !== 'Off')
          throw Error('Clear retained targets')
      } else if (
        solo.targets !== 1 ||
        solo.atlas === 'Unavailable' ||
        solo.diffuseFormat !== (solo.floating ? 'RGBA16F' : 'RGBA8') ||
        solo.floating !== (cfg.precision === 'auto' && solo.floatSupported)
      )
        throw Error('Unsupported configuration or silent fallback')
      const warm = first && gpu && solo.targets ? await window.measureCloudPasses!(s, 3) : null
      const rebuilt = warm && solo.atlasBytes ? await window.measureCloudPasses!(s, 3, true) : null
      let split = null
      if (first && solo.targets) {
        cfg.split = true
        await s.settle()
        split = window.cloudResources!()
        if (
          split.targets !== 2 ||
          split.diffuseFormat !== solo.diffuseFormat ||
          split.atlas !== solo.atlas
        )
          throw Error('Split allocation does not match solo configuration')
        cfg.split = false
        await s.settle()
      }
      // Re-render after a format switch or a clear release. Keep cold
      // shader compilation and split allocation outside the timed window.
      s.redraw()
      await s.settle()
      return {
        actual: { ...cfg },
        view: { ...s.view },
        id: s.scene.id,
        landscape: s.landscape,
        sunlight: s.sunlight,
        moonlight: s.moonlight,
        solo,
        split,
        warm,
        rebuilt,
      }
    },
    { at: shot.at, requested, first, gpu },
  )
  for (const k of ['view', 'id', 'landscape', 'sunlight', 'moonlight'] as const)
    assert.deepEqual(measured[k], shot[k], k)
  for (const k of ['air', 'tuning', 'field', 'structure'] as const)
    assert.deepEqual(measured.actual[k], shot[k], k)
  assert.equal(measured.actual.left, shot.generator)
  for (const [k, v] of Object.entries(requested))
    assert.deepEqual(measured.actual[k as keyof typeof measured.actual], v, k)
  const live = async (timer: boolean) => {
    const run = await p.evaluate(recordWindow, { ...interval, timer })
    return { ...run, ...verifyWindow(interval, run.draws, timer) }
  }
  // Cadence is always sampled without any GPU timers. On a short scan,
  // separately time cadence for Clear and the two primary reconstructions.
  const pacing =
    !gpu ||
    !trial ||
    (trial.sampling
      ? ['fixed', 'combined'].includes(trial.sampling.march)
      : trial.profile === 'analytical' || first)
      ? await live(false)
      : null
  const timed = gpu ? await live(true) : null
  return { trial, requested, ...measured, pacing, timed }
}
type Run = Awaited<ReturnType<typeof run>>
function aggregate(rounds: Run[][]) {
  const keys = rounds[0]!.filter((r) => r.trial).map((r) => name(r.trial))
  return keys.map((k) => {
    const deltas: number[] = [],
      tails: number[] = [],
      times: number[] = [],
      againstControl: number[] = []
    for (const round of rounds) {
      const r = round.find((t) => name(t.trial) === k)
      if (!r) continue
      const clear = round.find((t) => !t.trial)!.timed?.gpu
      const measured = r.timed?.gpu
      if (clear && measured) {
        times.push(measured.median)
        deltas.push(measured.median - clear.median)
        tails.push(measured.p95 - clear.p95)
        const baseline = round.find((t) =>
          sampling
            ? t.trial?.sampling?.march === 'fixed'
            : t.trial?.profile === r.trial!.profile && t.trial?.filter === 'encoded',
        )
        if (baseline?.timed?.gpu && baseline !== r)
          againstControl.push(measured.median - baseline.timed.gpu.median)
      }
    }
    return {
      name: k,
      whole: variation(times),
      added: variation(deltas),
      p95Difference: variation(tails),
      linearMinusEncoded: sampling ? null : variation(againstControl),
      ...(sampling && { fixedDifference: variation(againstControl) }),
    }
  })
}
export type TimingResult = Shot & { rounds: Run[][]; comparisons: ReturnType<typeof aggregate> }
function report(results: TimingResult[]) {
  const fmt = (v: ReturnType<typeof variation>) =>
    v
      ? v.median.toFixed(2) +
        ' [' +
        v.low.toFixed(2) +
        ', ' +
        v.high.toFixed(2) +
        ']' +
        (v.inconclusive ? ' *' : '')
      : '—'
  const rows = results.flatMap((s) =>
    s.comparisons.map(
      (c) =>
        '<tr><th>' +
        s.id +
        '</th><td>' +
        c.name +
        ' (' +
        s.rounds[0]!.find((r) => name(r.trial) === c.name)!.solo.diffuseFormat +
        ')' +
        '</td><td>' +
        fmt(c.added) +
        '</td><td>' +
        fmt(c.p95Difference) +
        '</td><td>' +
        fmt(c.fixedDifference ?? c.linearMinusEncoded) +
        '</td></tr>',
    ),
  )
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rendering diagnostics · ${edition}</title>
 <style>:root{color-scheme:dark;background:#101113;color:#eef0f1;font:15px/1.5 system-ui}main{margin:auto;max-width:1180px}table{border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{padding:8px;text-align:right;border-bottom:1px solid #434549}a{color:inherit}div{overflow:auto}</style>
 <main><h1>Cloud rendering · ${dpr}× pixel ratio</h1><a href="results.json">Raw timings and measured UTCs</a>
 <p>GPU milliseconds per frame. Each entry shows the median paired difference [minimum, maximum]. * means fewer than three pairs or a range at least as large as the effect. A dash means unavailable or inapplicable.</p>
 <p>Added compares cloudy with Clear, including the entire sky. The p95 difference compares two whole frame percentiles. ${sampling ? 'All trials use Linear reconstruction, Analytical lighting and Phase B air. The final column compares each sampler with Fixed in the same round.' : 'Linear minus encoded compares the two filters on the same format. Analytical and Hybrid use Phase B air. Distance uses Analytical lighting with Distance air.'}</p>
 <div><table><thead><tr><th>Scene</th><th>${sampling ? 'Sampler · pattern' : 'Lighting · filter · format'}</th><th>Added</th><th>p95 difference</th><th>${sampling ? 'Difference from Fixed' : 'Linear minus encoded'}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></main></html>`
}
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: dpr,
    reducedMotion: 'reduce',
  })
  const errors: string[] = [],
    warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  await p.addInitScript(installProbe)
  await p.goto(url.href)
  await expect(
    p.getByRole('main', {
      name: sampling ? 'Adaptive cloud sampling study' : 'Cloud reconstruction study',
    }),
  ).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(() => window.cloudStudy.settle())
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const device = await p.evaluate(() => window.emberProbe.device())
  console.log(device)
  assert.equal(device.width, 1280 * dpr)
  assert.equal(device.height, 800 * dpr)
  const results: TimingResult[] = []
  for (const id of ids) {
    const shot = await select(p, id)
    const rounds: Run[][] = []
    const times =
      repeats ??
      ((
        sampling
          ? repeatSampling.has(id)
          : repeat.has(id) || (values.bytes && byteScenes.includes(id))
      )
        ? 3
        : 1)
    for (let n = 0; n < times; n++) {
      const runs = []
      for (const trial of order(id, n)) {
        const row = await run(p, shot, trial, n === 0, device.gpuTimer)
        assert.deepEqual(errors, [])
        runs.push(row)
        console.log(
          id,
          n + 1,
          name(trial),
          row.timed?.gpu?.median.toFixed(2) ?? 'GPU timing unavailable',
        )
      }
      rounds.push(runs)
    }
    results.push({ ...shot, rounds, comparisons: aggregate(rounds) })
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify(
        {
          ...(sampling && { edition }),
          device,
          chromium: browser.version(),
          ids,
          profiles: selected,
          quality: 'standard',
          warnings: [...warnings],
          results,
        },
        null,
        2,
      ),
    )
  }
  await writeFile(join(out, 'index.html'), report(results))
} finally {
  await browser.close()
}
