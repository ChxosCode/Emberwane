import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect, type Page } from '../tools/release/browser'
import { beginReading } from '../tools/release/performance/capture'
import { type Reading, validateReading } from '../tools/release/performance/metrics'
import { button, open, settled } from '../e2e-authored/observation'
import { start, click } from '../e2e-durability/profile'
import { guideScenario } from '../e2e/fixtures/guideScenario'
import { waitForSurvey } from '../e2e/tools'
import { curtains, overlap, file } from './skies'

async function instrument(p: Page) {
  const read = await beginReading(p)
  await start(p)
  await waitForSurvey(p)
  const device = await p.evaluate(() => window.emberProbe.device())
  expect(device).toMatchObject({ width: 2560, height: 1600, dpr: 2 })
  expect(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(false)
  const rows: Reading[] = []
  return {
    reset: () => read('warmup'),
    async record(name: string) {
      const row = await read(name)
      rows.push(row)
      validateReading(row)
      return row
    },
    finish(name: string) {
      writeFileSync(
        join(process.env.EMBER_M9_TIMING!, name + '.json'),
        JSON.stringify({ device, rows }) + '\n',
        { flag: 'wx' },
      )
    },
  }
}

test('Switch and dismiss', async ({ page: p }) => {
  // Count explicit disposal of mesh buffers separately from texture bytes
  // and JS heap. No references to allocated WebGL objects are retained.
  await p.addInitScript(() => {
    let buffers = 0
    const api = WebGL2RenderingContext.prototype
    const live = new WeakSet<WebGLBuffer>()
    const create = api.createBuffer,
      remove = api.deleteBuffer
    api.createBuffer = function () {
      const buffer = create.call(this)
      if (buffer) {
        live.add(buffer)
        buffers++
      }
      return buffer
    }
    api.deleteBuffer = function (buffer) {
      if (buffer && live.delete(buffer)) buffers--
      remove.call(this, buffer)
    }
    Object.defineProperty(window, 'liveBuffers', { get: () => buffers })
  })
  const run = await instrument(p)
  const plain = guideScenario()
  const off = file('Clear prairie', {
    sky: plain.sky,
    presentation: plain.presentation,
    opening: { ...plain.opening, autoplay: false },
  })
  const on = overlap('D02', 0, {
    sky: { ...plain.sky, model: 'thermal', landscapeId: 'mountain-valley' },
  })
  for (let i = 1; i <= 20; i++) {
    await run.reset()
    await open(p, on)
    await run.record('Valley ' + i)
    await click(p, 'Explore', 'Scenario', 'Edit opening')
    await expect(button(p, 'Play preview')).toBeEnabled()
    await p.getByRole('group', { name: 'Preview sky' }).press('ArrowRight')
    await expect(p.getByRole('dialog')).toContainText('Looking around')
    await run.record('Preview ' + i)
    await click(p, 'Cancel', 'Close scenario')
    await settled(p)
    await run.record('Dismiss ' + i)
    await open(p, off)
    await p.waitForTimeout(200)
    const buffers = await p.evaluate(() => Reflect.get(window, 'liveBuffers') as number)
    expect(buffers).toBeGreaterThan(0)
    await run.record('Prairie ' + i + ' buffers ' + buffers)
  }
  run.finish('switches')
})

test('Overlap and stress', async ({ page: p }) => {
  const run = await instrument(p)
  const clock = p.getByLabel('Simulation UTC', { exact: true })
  for (const id of ['D02', 'D08'] as const) {
    await open(p, overlap(id, 1300))
    for (let i = 1; i <= (id === 'D02' ? 20 : 1); i++) {
      if (i === 1) await click(p, 'Play')
      else await click(p, 'Explore', 'Scenario', 'Replay opening')
      await expect(button(p, 'Pause')).toBeVisible()
      await p.waitForTimeout(200)
      await expect(clock).toHaveAttribute('datetime', /08:01:27\./)
      await run.reset()
      await p.waitForTimeout(1550)
      await run.record(id + ' overlap ' + i)
      await expect(clock).toHaveAttribute('datetime', /08:01:2[89]\./)
      if (id === 'D08') {
        await p.waitForTimeout(1250)
        await run.reset()
        await p.waitForTimeout(3000)
        await run.record('After stress')
      }
      await click(p, 'Pause')
    }
  }
  run.finish('peaks')
})

for (const [id, minutes] of [
  ['AF02', 10],
  ['AF12', 5],
] as const) {
  test('Sustained ' + id, async ({ page: p }) => {
    const run = await instrument(p)
    await open(p, curtains(id))
    await waitForSurvey(p)
    await click(p, 'Play')
    await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('1')
    await p.waitForTimeout(1000)
    await run.reset()
    for (let i = 1; i <= minutes; i++) {
      await p.waitForTimeout(60_000)
      await run.record('P15 ' + id + ' minute ' + i)
    }
    await click(p, 'Pause')
    await expect(button(p, 'Play')).toBeVisible()
    await p.waitForTimeout(1000)
    await run.reset()
    await p.waitForTimeout(60_000)
    await run.record('P16 Settled ' + id)
    run.finish(id)
  })
}
