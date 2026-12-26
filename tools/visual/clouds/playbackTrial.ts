import assert from 'node:assert/strict'
import { expect, type Browser, type Page } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { defaultTuning } from './lighting.ts'
import { recordWindow, verifyWindow, type Interval } from './reconstructionTiming.ts'
import type { Settings } from './weather.ts'

export const chromiumOptions = {
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
}
export async function openStudy(browser: Browser, url: URL, title: string | RegExp, dpr: number) {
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
  await expect(p.getByRole('main', { name: title })).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(() => window.cloudStudy.settle())
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const device = await p.evaluate(() => window.emberProbe.device())
  console.log(device)
  assert.equal(device.width, 1280 * dpr)
  assert.equal(device.height, 800 * dpr)
  return { p, errors, warnings, device }
}

// Every variant starts at the same sky, meteor, UTC and camera, with the
// actual worker peaks bracketing the two meteor crossings.
export async function select(p: Page, id: string) {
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
export type Shot = Awaited<ReturnType<typeof select>>

export async function measureTrial(
  p: Page,
  shot: Shot,
  requested: Partial<Settings> & { method: 'B' | 'off' },
  first: boolean,
  gpu: boolean,
  pace: boolean,
  traceHistory = false,
) {
  const { interval } = shot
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
    const run = await p.evaluate(recordWindow, { ...interval, timer, traceHistory })
    return { ...run, ...verifyWindow(interval, run.draws, timer) }
  }
  // Keep cadence separate from WebGL queries.
  const pacing = !gpu || pace ? await live(false) : null
  const timed = gpu ? await live(true) : null
  return { requested, ...measured, pacing, timed }
}
