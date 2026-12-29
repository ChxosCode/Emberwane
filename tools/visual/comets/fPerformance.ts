import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { chromium, expect, type Browser } from '@playwright/test'
import { preview } from 'vite'
import { checkDistribution, inventory } from '../../release/artifact.ts'
import { visit } from '../../release/performance/capture.ts'
import {
  median,
  summarized,
  validateReading,
  type Reading,
} from '../../release/performance/metrics.ts'
import { missedStartup, pacing } from '../../release/performance/qualification.ts'
import { startup, type StartupSample } from '../../release/performance/startup.ts'
import { dustWorkers, openComet, skies, soak, validateSoak, type Scene } from './fSoak.ts'
import { response } from './fResponse.ts'

const baseline = '6eef117772538bf9f3f363e8d2553219c8a93767'
const scenes = Object.keys(skies) as Scene[]
const repeat = [1, 2, 3]
const save = (dir: string, name: string, value: unknown) =>
  writeFileSync(join(dir, name + '.json'), JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
const load = <T = unknown>(dir: string, name: string): T =>
  JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'))

// Build the historical reference without switching branches, modifying the
// checkout, installing dependencies or executing an archived npm script.
function buildReference(dir: string) {
  const files = [
    'src',
    'public',
    'docs/guides',
    'docs/gold/pre-gold/manifest.json',
    'index.html',
    'vite.config.ts',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'tools/release',
  ]
  const archive = execFileSync('git', ['archive', baseline, '--', ...files], {
    maxBuffer: 64 * 1024 * 1024,
  })
  execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive })
  assert(
    readFileSync(join(dir, 'package-lock.json')).equals(readFileSync('package-lock.json')),
    'The Phase D dependency lock differs. Supply a verified Phase D build with --baseline-dist.',
  )
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'dir')
  execFileSync(
    process.execPath,
    [resolve('node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'],
    { cwd: dir, env: { ...process.env, VITE_BASE_PATH: '/', NODE_ENV: 'production' } },
  )
  const root = join(dir, 'dist')
  checkDistribution(root, inventory(root), '/', dir)
  return root
}

// Same one-hour cache and local-only preview policy as Gold's cold/warm probe.
export async function withPreview<T>(root: string, fn: (url: string) => Promise<T>) {
  const server = await preview({
    configFile: false,
    build: { outDir: resolve(root) },
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'public, max-age=3600' } },
  })
  try {
    const addr = server.httpServer.address()
    assert(addr && typeof addr !== 'string')
    return await fn('http://127.0.0.1:' + addr.port + '/')
  } finally {
    await server.close()
  }
}

export function openingSummary(rows: StartupSample[]) {
  assert.equal(rows.length, 24, 'Incomplete cache pairs')
  return (['desktop', 'compact'] as const).flatMap((profile) =>
    [4, 10].flatMap((mbps) =>
      (['P01', 'P02'] as const).map((phase) => {
        const group = rows.filter(
          (row) => row.phase === phase && row.profile === profile && row.mbps === mbps,
        )
        assert.deepEqual(
          group.map((row) => row.repeat),
          repeat,
        )
        for (const row of group) {
          assert(!row.interrupted && row.initialAzimuth !== row.drawnAzimuth && row.usableMs > 0)
          assert(phase === 'P01' ? row.cachedResources === 0 : row.cachedResources > 0)
          assert(
            !row.resourcesByPath.some((r) => r.path.includes('dustWorker')),
            'Dust downloaded outside catalog',
          )
        }
        return {
          profile,
          mbps,
          phase,
          medianMs: median(group.map((row) => row.usableMs)),
          worstMs: Math.max(...group.map((row) => row.usableMs)),
          medianBytes: median(group.map((row) => row.transferBytes)),
          misses: group.filter(missedStartup).length,
        }
      }),
    ),
  )
}

async function compareStartup(browser: Browser, url: string, dir: string, reference?: string) {
  const temp = mkdtempSync(join(tmpdir(), 'comet-reference-'))
  try {
    const old = reference || buildReference(temp)
    const measured: Record<'before' | 'after', StartupSample[]> = { before: [], after: [] }
    await withPreview(old, async (oldUrl) => {
      // Alternate run order so neither candidate always gets first use.
      for (const n of repeat)
        for (const side of (n === 2 ? ['after', 'before'] : ['before', 'after']) as (
          'before' | 'after'
        )[]) {
          await startup(browser, side === 'before' ? oldUrl : url, 1, (row) => {
            measured[side].push({ ...row, repeat: n })
            console.log(side, n, row.profile, row.mbps, row.phase, Math.round(row.usableMs))
          })
          save(dir, 'opening-' + side + '-' + n, measured[side].slice(-8))
        }
    })
    save(dir, 'startup', {
      baseline: reference ? 'provided' : baseline,
      referenceDigest: inventory(old).digest,
      before: openingSummary(measured.before),
      after: openingSummary(measured.after),
    })
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

async function matrix(browser: Browser, url: string, dir: string) {
  const summaries: {
    label: string
    ordinary: ReturnType<typeof pacing>
    pan: ReturnType<typeof summarized>
    accelerated: ReturnType<typeof summarized>
    recovered: ReturnType<typeof summarized>
  }[] = []
  for (const scene of scenes)
    for (const dpr of [1, 2]) {
      const label = scene + '-dpr' + dpr
      await visit(browser, url, dpr, async (p, device, read) => {
        await openComet(p, scene)
        await p.waitForTimeout(1000)
        await read('setup')
        const readings = []
        for (const i of repeat) {
          await p.waitForTimeout(3000)
          const result = await read(label + ' ' + i)
          validateReading(result)
          readings.push(result)
        }
        const camera = await p.getByTestId('azimuth').textContent()
        await p.mouse.move(640, 400)
        await p.mouse.down()
        await p.mouse.move(740, 410, { steps: 45 })
        await p.mouse.up()
        await expect(p.getByTestId('azimuth')).not.toHaveText(camera!)
        await p.waitForTimeout(120)
        const pan = await read('P06 ' + label)
        validateReading(pan)
        const speed = p.getByLabel('Playback speed', { exact: true })
        await speed.selectOption('3600')
        await read('transport')
        await p.waitForTimeout(3500)
        const accelerated = await read('3600×')
        validateReading(accelerated)
        assert(summarized(accelerated).utcMs! > 7200000, 'Missing accelerated frames')
        await speed.selectOption('1')
        await p.waitForTimeout(500)
        await read('transport')
        await p.waitForTimeout(3000)
        const recovered = await read('1×')
        validateReading(recovered)
        assert(summarized(recovered).utcMs! > 0)
        assert.equal(dustWorkers(p), 1)
        save(dir, label, { device, readings, pan, accelerated, recovered })
        const steady = pacing(readings.map((r) => summarized(r).frames))
        console.log(label, steady.detail)
        summaries.push({
          label,
          ordinary: steady,
          pan: summarized(pan),
          accelerated: summarized(accelerated),
          recovered: summarized(recovered),
        })
      })
    }
  save(dir, 'matrix', summaries)
}

async function switching(browser: Browser, url: string, dir: string) {
  const rows: Reading[] = []
  await visit(browser, url, 1, async (p, device, read) => {
    await p.getByRole('button', { name: 'Pause', exact: true }).click()
    const time = p.getByLabel('Simulation UTC')
    const start = await time.getAttribute('datetime')
    assert(start)
    for (let i = 0; i < 20; i++) {
      const scene = scenes[i % 3]!
      await openComet(p, scene)
      await p.waitForTimeout(250)
      const active = await read(scene + ' ' + (i + 1))
      await p.getByRole('button', { name: 'Leave example', exact: true }).click()
      await expect(time).toHaveAttribute('datetime', start)
      await expect.poll(() => dustWorkers(p)).toBe(0)
      await p.waitForTimeout(200)
      const back = await read('return ' + (i + 1))
      for (const sample of [active, back]) {
        validateReading(sample)
        assert(sample.raw.catalog.length && sample.raw.textures > 0 && !sample.raw.unknown)
      }
      rows.push(back)
      save(dir, 'cycle-' + (i + 1), { device, active, back })
    }
  })
  save(dir, 'cycles', retention(rows))
}

function retention(rows: Reading[]) {
  const states = new Set(
    rows
      .slice(1)
      .map(({ workers, raw: r }) => [workers, r.textures, r.textureBytes, r.bitmapBytes].join('/')),
  )
  return {
    stable: states.size === 1,
    states: [...states],
    returns: rows.map(summarized),
  }
}

async function latency(browser: Browser, url: string, dir: string) {
  const rows = []
  for (const scene of scenes)
    for (const link of [null, 10, 4] as const) {
      const data = await response(browser, url, scene, link)
      console.log(
        scene,
        link,
        Math.round(data.cold.headMs),
        Math.round(data.cold.dustMs),
        Math.round(data.seek.dustMs),
        data.sameWorker,
      )
      rows.push(data)
    }
  save(dir, 'latency', rows)
}

export function assessment(dir: string) {
  const sustained = scenes.map((scene) => {
    const read = (suffix: string): Reading => load<{ row: Reading }>(dir, scene + '-' + suffix).row
    const samples = Array.from({ length: skies[scene].minutes }, (_, i) => read(String(i + 1)))
    const { pace, stable, idle } = validateSoak(
      scene,
      samples,
      scene === 'M2' ? read('idle') : null,
    )
    return { scene, pace, stable, idle, minutes: samples.map(summarized) }
  })
  const matrix = scenes.flatMap((scene) =>
    [1, 2].map((dpr) => {
      const label = scene + '-dpr' + dpr
      const { device, readings, pan, accelerated, recovered } = load<{
        device: { dpr: number }
        readings: Reading[]
        pan: Reading
        accelerated: Reading
        recovered: Reading
      }>(dir, label)
      assert.equal(device.dpr, dpr)
      assert.deepEqual(
        readings.map((r) => r.name),
        repeat.map((i) => label + ' ' + i),
      )
      for (const row of [...readings, pan, accelerated, recovered]) validateReading(row)
      for (const { raw } of readings) assert(raw.end - raw.start >= 2990)
      assert.equal(pan.name, 'P06 ' + label)
      assert.equal(accelerated.name, '3600×')
      assert.equal(recovered.name, '1×')
      assert(summarized(accelerated).utcMs! > 7200000 && summarized(recovered).utcMs! > 0)
      return {
        label,
        ordinary: pacing(readings.map((r) => summarized(r).frames)),
        pan: summarized(pan),
        accelerated: summarized(accelerated),
        recovered: summarized(recovered),
      }
    }),
  )
  assert.deepEqual(load(dir, 'matrix'), matrix)
  const returned = Array.from({ length: 20 }, (_, i) => {
    const { active, back } = load<{ active: Reading; back: Reading }>(dir, 'cycle-' + (i + 1))
    assert.equal(active.name, scenes[i % 3] + ' ' + (i + 1))
    assert.equal(back.name, 'return ' + (i + 1))
    for (const row of [active, back]) {
      validateReading(row)
      assert(row.raw.catalog.length && row.raw.textures > 0 && !row.raw.unknown)
    }
    return back
  })
  const cycles = retention(returned)
  assert.deepEqual(load(dir, 'cycles'), cycles)
  const latency = load<Awaited<ReturnType<typeof response>>[]>(dir, 'latency')
  type Openings = ReturnType<typeof openingSummary>
  const opening = load<{
    before: Openings
    after: Openings
    baseline: string
    referenceDigest: string
  }>(dir, 'startup')
  const flags: string[] = []
  for (const { scene, pace, stable } of sustained) {
    if (!stable || pace.status !== 'pass') flags.push(scene + ' sustained observation')
  }
  assert.equal(matrix.length, 6)
  assert.equal(cycles.returns.length, 20)
  assert.equal(latency.length, 9)
  for (const scene of scenes) {
    for (const dpr of [1, 2]) {
      const label = scene + '-dpr' + dpr
      const row = matrix.find((r) => r.label === label)
      assert(row && row.pan.inputP95 != null)
      if (
        row.ordinary.status !== 'pass' ||
        row.pan.inputP95 > 50 ||
        row.recovered.frames.perSecond < 58
      )
        flags.push(label)
    }
    for (const mbps of [4, 10, null]) {
      const trial = latency.find((r) => r.scene === scene && r.mbps === mbps)
      assert(trial && trial.cold.dustMs > 0 && trial.seek.dustMs > 0)
      for (const t of [trial.cold, trial.seek]) {
        assert(t.headMs >= 0 && t.headMs <= t.dustMs && t.jobs.length >= 2 && t.scene === scene)
        assert(t.jobs.slice(0, 2).every((j) => j.reply && j.reply >= j.sent && j.size === 1048576))
      }
      if (!trial.sameWorker) flags.push(scene + ' seek recreated the worker')
      if (trial.cold.headMs > 100 || trial.seek.headMs > 100)
        flags.push(scene + ' ' + (mbps ?? 'local') + ' feedback')
    }
  }
  if (!cycles.stable) flags.push('Resources after return')
  const initialBytes = { before: { javascript: 0, total: 0 }, after: { javascript: 0, total: 0 } }
  for (const label of ['before', 'after'] as const) {
    const samples = repeat.flatMap((n) => load<StartupSample[]>(dir, 'opening-' + label + '-' + n))
    assert.deepEqual(opening[label], openingSummary(samples))
    const slow = samples.filter((s) => s.phase === 'P01' && s.profile === 'desktop' && s.mbps === 4)
    initialBytes[label] = {
      javascript: median(
        slow.map((s) =>
          s.resourcesByPath
            .filter((r) => r.initial && r.path.endsWith('.js'))
            .reduce((sum, r) => sum + r.encodedBytes, 0),
        ),
      ),
      total: median(slow.map((s) => s.encodedBytes)),
    }
  }
  for (const row of opening.after)
    if (row.misses) flags.push([row.profile, row.mbps, row.phase, 'startup'].join(' '))
  return {
    status: flags.length ? 'review' : 'pass',
    flags,
    opening,
    initialBytes,
    sustained,
    matrix,
    latency,
    cycles,
  }
}

export async function performanceRun(dir: string, root: string, only?: string, reference?: string) {
  const artifact = inventory(root)
  checkDistribution(root, artifact)
  const jobs = ['N4', 'H1', 'M2', 'latency', 'matrix', 'cycles', 'startup']
  assert(!only || jobs.includes(only), 'Unknown measurement')
  const browser = await chromium.launch({
    args: [
      '--enable-gpu',
      ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    ],
  })
  try {
    const config = {
      artifact: artifact.digest,
      browser: browser.version(),
      platform: process.platform,
    }
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    if (!existsSync(join(dir, 'device.json'))) save(dir, 'device', config)
    assert.deepEqual(load(dir, 'device'), config, 'Different candidate or runtime')
    await withPreview(root, async (url) => {
      for (const task of only ? [only] : jobs) {
        if (task === 'startup') await compareStartup(browser, url, dir, reference)
        else if (task === 'latency') await latency(browser, url, dir)
        else if (task === 'matrix') await matrix(browser, url, dir)
        else if (task === 'cycles') await switching(browser, url, dir)
        else await soak(browser, url, task as Scene, dir)
      }
    })
    assert.equal(artifact.digest, inventory(root).digest)
    if (!only) save(dir, 'performance', assessment(dir))
  } finally {
    await browser.close()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      only: { type: 'string' },
      'baseline-dist': { type: 'string' },
    },
  })
  assert(values.out)
  await performanceRun(values.out, 'dist', values.only, values['baseline-dist'])
}
