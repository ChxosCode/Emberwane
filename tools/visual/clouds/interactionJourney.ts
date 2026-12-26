// Interaction runs own a browser context and never share the live GPU sweep.
// Individual checkpoint samples reset only the counters, never the simulation.
import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { applyWeatherPreset, editLayer } from '../../../src/simulation/clouds/weather.ts'
import { change, hash, scene, settle, button } from './comparisonChecks.ts'
import { withRegions } from './lab.ts'
import { select } from './playbackTrial.ts'
import { recordWindow } from './reconstructionTiming.ts'

declare global {
  interface Window {
    studyCounts: () => { buffers: number; programs: number; workers: number }
  }
}

// Count explicit GL allocations and releases. Weak keys cannot themselves
// retain these resources. Never compare counts across graphics resets.
export function countObjects() {
  const alive = { buffers: 0, programs: 0, workers: 0 }
  const api = WebGL2RenderingContext.prototype
  const buffers = new WeakSet<WebGLBuffer>()
  const programs = new WeakSet<WebGLProgram>()
  const workers = new WeakSet<Worker>()
  const { createBuffer, deleteBuffer, createProgram, deleteProgram } = api
  api.createBuffer = function () {
    const b = createBuffer.call(this)
    if (b) {
      buffers.add(b)
      alive.buffers++
    }
    return b
  }
  api.deleteBuffer = function (b) {
    if (b && buffers.delete(b)) alive.buffers--
    deleteBuffer.call(this, b)
  }
  api.createProgram = function () {
    const p = createProgram.call(this)
    if (p) {
      programs.add(p)
      alive.programs++
    }
    return p
  }
  api.deleteProgram = function (p) {
    if (p && programs.delete(p)) alive.programs--
    deleteProgram.call(this, p)
  }
  const terminate = Worker.prototype.terminate
  Worker.prototype.terminate = function () {
    if (workers.delete(this)) alive.workers--
    return terminate.call(this)
  }
  window.Worker = new Proxy(Worker, {
    construct(ctor, args: ConstructorParameters<typeof Worker>) {
      const worker = new ctor(...args)
      workers.add(worker)
      alive.workers++
      return worker
    },
  })
  window.studyCounts = () => ({ ...alive })
}

export type Candidate = 'balanced' | 'linear'
const sample = (p: Page) => p.evaluate(() => window.emberProbe.sample())
async function snapshot(p: Page) {
  await settle(p)
  return p.evaluate(() => {
    const s = window.cloudStudy
    if (!s.ready || s.playing || s.replaying || document.hidden)
      throw Error('Expected visible settled observation')
    return {
      id: s.scene.id,
      landscape: s.landscape,
      utc: s.utcMs,
      view: { ...s.view },
      weather: s.settings.field!,
      profile: s.settings.profileLeft,
      split: s.settings.split,
      method: s.settings.method,
      rate: s.rate,
    }
  })
}

async function checkpoint(p: Page) {
  const state = await snapshot(p)
  const storage = await p.evaluate(() => {
    const cloud = window.cloudResources!()
    const { textureBytes, bitmapBytes, textures, unknown, hidden, contextLost } =
      window.emberProbe.sample()
    if (hidden || contextLost) throw Error('Interrupted checkpoint')
    return {
      cloud,
      retained: { ...window.studyCounts(), textureBytes, bitmapBytes, textures, unknown },
    }
  })
  return { state, ...storage }
}

export async function firstUse(p: Page, linearFirst = false) {
  const initial = await snapshot(p)
  assert.equal(initial.profile, 'balanced')
  assert.equal(initial.split, false)
  assert.equal(initial.method, 'B')
  assert(!initial.weather.regions.length)
  const placed = withRegions(initial.weather, initial.view, initial.utc, 1)
  // Time through the same settling frames as the previous study, and keep
  // the actual submissions and long tasks inside each elapsed window.
  const readings = await p.evaluate(
    async ({ w, linearFirst }) => {
      const s = window.cloudStudy
      const original = s.settings.field!
      const results = []
      const order: Candidate[] = linearFirst ? ['linear', 'balanced'] : ['balanced', 'linear']
      for (const profile of order) {
        s.settings.profileLeft = profile
        await s.settle()
        for (const trial of ['first', 'repeat']) {
          window.emberProbe.sample()
          const before = window.studyCounts()
          const start = performance.now()
          s.settings.field = w
          await s.settle()
          const end = performance.now()
          const raw = window.emberProbe.sample()
          results.push({ profile, trial, start, end, raw, before, after: window.studyCounts() })
          s.settings.field = original
          await s.settle()
        }
      }
      s.settings.profileLeft = 'balanced'
      return results
    },
    { w: placed, linearFirst },
  )
  assert.deepEqual(await snapshot(p), initial)
  return readings
}

export async function cameraTrial(p: Page, profile: Candidate) {
  await change(p, { profileLeft: profile })
  const initial = await snapshot(p)
  await sample(p)
  await p.mouse.move(450, 360)
  await p.mouse.down()
  try {
    await p.mouse.move(830, 455, { steps: 28 })
  } finally {
    await p.mouse.up()
  }
  const dragged = await snapshot(p)
  assert.notEqual(dragged.view.azimuth, initial.view.azimuth)
  const drag = await sample(p)
  for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -25)
  for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowLeft')
  const moved = await snapshot(p)
  assert.notEqual(moved.view.fov, dragged.view.fov)
  assert.notEqual(moved.view.azimuth, dragged.view.azimuth)
  const zoom = await sample(p)
  await p.evaluate(() => window.cloudStudy.resetView())
  assert.deepEqual(await snapshot(p), initial)
  return { profile, drag, zoom }
}

async function replay(p: Page, id: 'CL06' | 'CL22', profile: Candidate) {
  const shot = await select(p, id)
  const peaks = shot.interval.peaks!
  const interval = { ...shot.interval, start: peaks.clear - 500, end: peaks.clear + 500 }
  await change(p, { profileLeft: profile })
  const before = await snapshot(p)
  const pixels = await hash(p)
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(3 * 3600000)
    s.view.azimuth += 120
    s.settings.profileLeft = s.settings.profileLeft === 'balanced' ? 'linear' : 'balanced'
    await s.settle()
  })
  await p.evaluate(
    async ({ profile, at }) => {
      const s = window.cloudStudy
      s.resetView()
      s.settings.profileLeft = profile
      s.seek(at - s.scene.startUtcMs)
      await s.settle()
    },
    { profile, at: shot.at },
  )
  assert.deepEqual(await snapshot(p), before)
  const rewind = await hash(p)
  assert.equal(rewind, pixels, id + ' · changed sky after 3 h round trip')
  // A short true 1x playback window includes the entire crossing. This
  // uses the same target entry, clock, guard frames and peaks as C.5.4.5.
  const live = await p.evaluate(recordWindow, { ...interval, timer: false })
  return { id, profile, interval, pixels, rewind, ...live }
}

export async function journey(p: Page, cycle: number, linearFirst = false) {
  await scene(p, 'CL03')
  await change(p, { split: false, method: 'B', profileLeft: 'balanced', profileRight: 'linear' })
  const { weather, view, utc } = await snapshot(p)
  const layered = applyWeatherPreset(weather, 'layered', utc)
  const low = editLayer(layered, 'low', { speed: 19 }, utc)
  const high = editLayer(low, 'high', { heading: 15 }, utc)
  const placed = withRegions(high, view, utc, 8)
  const field = { ...applyWeatherPreset(placed, 'broken', utc), seed: 98531 }
  for (const next of [layered, low, high, placed]) await change(p, { field: next })
  await change(p, { field, split: true })
  const split = await checkpoint(p)
  assert.deepEqual(split.state.weather, field)
  await change(p, { profileLeft: 'linear', profileRight: 'balanced', precision: 'byte' })
  await p.setViewportSize({ width: 390, height: 844 })
  const portrait = await checkpoint(p)
  await p.setViewportSize({ width: 844, height: 390 })
  const rotated = await checkpoint(p)
  await p.setViewportSize({ width: 1280, height: 800 })
  await change(p, { split: false, precision: 'auto', method: 'off' })
  const clear = await checkpoint(p)
  await change(p, { method: 'B' })
  const valley = await checkpoint(p)
  const replays = [
    await replay(p, 'CL06', (cycle + Number(linearFirst)) % 2 ? 'balanced' : 'linear'),
    await replay(p, 'CL22', (cycle + Number(linearFirst)) % 2 ? 'linear' : 'balanced'),
  ]
  await scene(p, 'CL02')
  await change(p, { profileLeft: 'balanced', profileRight: 'linear' })
  const prairie = await checkpoint(p)
  return { cycle, split, portrait, rotated, clear, valley, prairie, replays }
}

export async function acceleration(p: Page, profile: Candidate, rate: 10 | 600) {
  await change(p, { profileLeft: profile })
  const initial = await snapshot(p)
  const before = await hash(p)
  const run = await p.evaluate(async (rate) => {
    const s = window.cloudStudy
    s.setRate(rate)
    await s.settle()
    window.emberProbe.sample()
    const start = s.utcMs
    s.toggle()
    await new Promise((resolve) => setTimeout(resolve, 1300))
    const end = s.utcMs
    const raw = window.emberProbe.sample()
    if (!s.playing || rate !== s.rate) throw Error('Unexpected transport change')
    s.toggle()
    s.setRate(1)
    s.seek(s.scene.peakMs)
    await s.settle()
    return { start, end, raw }
  }, rate)
  assert.deepEqual(await snapshot(p), initial)
  const after = await hash(p)
  assert.equal(after, before)
  return { profile, rate, before, after, ...run }
}

export async function lifecycle(p: Page) {
  const start = await snapshot(p)
  const pixels = await hash(p)
  await sample(p)
  await p.waitForTimeout(500)
  const idle = await sample(p)
  const holds = []
  for (const playing of [false, true]) {
    const result = await p.evaluate(async (playing) => {
      const s = window.cloudStudy
      if (playing) {
        s.toggle()
        await s.settle()
      }
      window.dispatchEvent(new Event('pagehide'))
      const at = s.utcMs
      window.emberProbe.sample()
      await new Promise((r) => setTimeout(r, 400))
      const during = s.utcMs
      const raw = window.emberProbe.sample()
      window.dispatchEvent(new Event('pageshow'))
      await s.settle()
      await new Promise((r) => setTimeout(r, 100))
      const after = s.utcMs,
        resumed = s.playing
      s.seek(s.scene.peakMs)
      await s.settle()
      return { playing, at, during, raw, after, resumed }
    }, playing)
    holds.push(result)
  }
  const restored = await hash(p)
  assert.equal(restored, pixels)
  // Dispatch only the synthetic lifecycle check above. Fullscreen below
  // uses a trusted Playwright click if the browser exposes the capability.
  await p.keyboard.press('h')
  const full = button(p, 'Fullscreen')
  let fullscreen = 'unavailable'
  if (await full.isVisible()) {
    await full.click()
    const exit = button(p, 'Exit fullscreen')
    if (
      (await exit.isVisible()) ||
      (await exit.waitFor({ timeout: 1200 }).then(
        () => true,
        () => false,
      ))
    ) {
      await exit.click()
      await expect(full).toBeVisible()
      fullscreen = 'passed'
    } else fullscreen = 'declined'
  }
  await p.keyboard.press('h')
  assert.deepEqual(await snapshot(p), start)
  return { idle, holds, fullscreen, pixels, restored }
}

export async function recovery(p: Page) {
  const initial = await snapshot(p)
  const field = withRegions(initial.weather, initial.view, initial.utc, 8)
  await change(p, { field, split: true, profileLeft: 'balanced', profileRight: 'linear' })
  const original = await snapshot(p)
  const pixels = await hash(p)
  await sample(p)
  const supported = await p.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
    const ext = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (!ext) return false
    window.addEventListener('restore-cloud-context', () => ext.restoreContext(), { once: true })
    ext.loseContext()
    return true
  })
  if (!supported) return null
  await p.waitForFunction(() => window.cloudStudy.error.includes('Graphics interrupted'))
  assert((await sample(p)).contextLost)
  const requested = await p.evaluate(() => {
    const at = performance.now()
    window.dispatchEvent(new Event('restore-cloud-context'))
    return at
  })
  await p.waitForFunction(() => window.cloudStudy.ready)
  const restored = await snapshot(p)
  const draws = (await sample(p)).catalog
  const after = await hash(p)
  assert.deepEqual(restored, original)
  assert.equal(after, pixels, 'Context restoration changed paused image')
  return { requested, draws, pixels, after, original, restored }
}
