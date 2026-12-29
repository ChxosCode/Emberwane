import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { runnerImport } from 'vite'
import { appFrame, compare, installClock, openApp, profile, rewind, watch } from './fCapture.ts'
import type { DustJob } from '../../../src/astronomy/comets/dustProtocol.ts'
import { dustWorkers, skies } from './fSoak.ts'

// One queue slot only. Hold a real off-date request across a second seek.
// The worker remains unmodified and must reject its obsolete reply normally.
function intercept() {
  const post = Worker.prototype.postMessage
  let hold = false
  let queued: (() => void) | undefined
  const requests: number[] = []
  let replies = 0
  const seen = new WeakSet<Worker>()
  const gl = WebGL2RenderingContext.prototype
  const uniform = gl.uniform1f
  const locate = gl.getUniformLocation
  const coverage = new WeakSet<WebGLUniformLocation>()
  let extent = 0
  gl.getUniformLocation = function (program, name) {
    const slot = locate.call(this, program, name)
    if (name === 'dustCoverage' && slot) coverage.add(slot)
    return slot
  }
  gl.uniform1f = function (slot, value) {
    if (slot && coverage.has(slot)) extent = value
    uniform.call(this, slot, value)
  }
  Worker.prototype.postMessage = new Proxy(post, {
    apply(fn, worker: Worker, args: [DustJob, ...unknown[]]) {
      if (!args[0].request?.id) return Reflect.apply(fn, worker, args)
      if (!seen.has(worker)) {
        seen.add(worker)
        worker.addEventListener('message', () => replies++)
      }
      requests.push(args[0].request.utcMs)
      if (!hold) return Reflect.apply(fn, worker, args)
      queued = () => Reflect.apply(fn, worker, args)
    },
  })
  return (window.cometGate = {
    hold: () => {
      hold = true
    },
    release: () => {
      hold = false
      queued?.()
      queued = undefined
    },
    state: () => ({ pending: !!queued, requests, replies, extent }),
  })
}
declare global {
  interface Window {
    cometGate: {
      hold: () => void
      release: () => void
      state: () => { pending: boolean; requests: number[]; replies: number; extent: number }
    }
  }
}

export async function replay(url: URL, dir: string) {
  mkdirSync(dir)
  const { module: config } = await runnerImport<typeof import('./fScenes')>(
    './tools/visual/comets/fScenes.ts',
    { configFile: false },
  )
  const browser = await chromium.launch({
    args: [
      '--enable-gpu',
      process.platform === 'darwin' ? '--use-angle=metal' : '--enable-unsafe-swiftshader',
    ],
  })
  const faults: string[] = []
  const cases = []
  const edges = []
  try {
    for (const id of ['H1', 'N4', 'M2'] as const) {
      const { sky, key, scene } = config.observation(id, 32)
      const time = scene.anchorUtcMs
      async function enter(utcMs: number, label: string, epochUtcMs = sky.scenario.sky.epochUtcMs) {
        const page = await browser.newPage(profile)
        watch(page, url, faults)
        await page.addInitScript(intercept)
        const input = join(dir, id + '-' + label + '.emberwane.json')
        const opening = { ...sky.scenario.opening, time: { kind: 'absolute', utcMs }, rate: 3600 }
        writeFileSync(
          input,
          JSON.stringify({
            ...sky,
            scenario: { ...sky.scenario, sky: { ...sky.scenario.sky, epochUtcMs }, opening },
          }),
        )
        await openApp(page, url, key, input)
        await expect
          .poll(async () =>
            page.evaluate(() => {
              const { requests, replies } = window.cometGate.state()
              return replies >= 2 && requests.length === replies
            }),
          )
          .toBe(true)
        return page
      }
      const reference = await enter(time, 'direct')
      const expected = await appFrame(reference, time)
      writeFileSync(join(dir, id + '-direct.png'), expected)
      await reference.close()
      for (const path of ['play', 'superseded'] as const) {
        const page = await enter(time - 2 * 86400000, path)
        const first = await appFrame(page, time - 2 * 86400000)
        assert(!first.equals(expected), 'Unchanged sky across two dates')
        await installClock(page)
        const jobs = () => page.evaluate(() => window.cometGate.state())
        const start = await jobs()
        if (path === 'superseded') await page.evaluate(() => window.cometGate.hold())
        await page.keyboard.press('Space')
        if (path === 'play') {
          // Continuous transport on the Playwright clock, including RAFs.
          // Latency and pacing use separate, real-time observations.
          // Pause holds the last submitted frame. Land the last RAF exactly
          // on the target, independent of the virtual clock's initial phase.
          await page.clock.runFor(48000 - 16)
          await page.clock.fastForward(16)
        } else {
          await page.clock.fastForward(24000)
          assert((await jobs()).pending, 'Intermediate dust request was not made')
          await page.clock.fastForward(24000)
        }
        await page.keyboard.press('Space')
        await page.clock.runFor(48)
        if (path === 'superseded') {
          const waiting = await appFrame(page, time)
          writeFileSync(join(dir, id + '-pending.png'), waiting)
          assert((await compare(page, waiting, expected)).changed > 0, 'No missing dust while held')
          assert.equal((await jobs()).extent, 0, 'Obsolete dust still bound to the displayed sky')
          assert.equal((await jobs()).requests.length, start.requests.length + 1)
          await page.evaluate(() => window.cometGate.release())
        }
        await expect
          .poll(
            async () => {
              const { requests, replies } = await jobs()
              return replies >= start.replies + 2 && replies === requests.length
            },
            { timeout: 20000 },
          )
          .toBe(true)
        await page.clock.runFor(80)
        const final = await appFrame(page, time)
        writeFileSync(join(dir, id + '-' + path + '.png'), final)
        const result = await compare(page, final, expected)
        assert((await jobs()).extent > 0, 'Missing dust after reaching the exact UTC')
        const back = await compare(page, await rewind(page, time), expected)
        console.log(id, path, result.changed, back.changed)
        assert.equal(result.changed, 0, 'Replay differs from direct')
        assert.equal(back.changed, 0, 'Rewind round trip differs from direct')
        cases.push({ id, path, time, result, back, worker: await jobs() })
        await page.close()
      }
      // Open immediately inside each catalog edge and cross it with the
      // regular 10 s controls. Keep selection, lose coordinates and retire
      // the worker, then return to the same paused observation.
      const bounds = {
        H1: ['1997-01-01', '1997-07-01'],
        M2: ['2006-12-01', '2007-04-01'],
        N4: ['2020-06-01', '2020-10-01'],
      } as const
      for (const start of [true, false]) {
        const inside = Date.parse(bounds[id][start ? 0 : 1]) - (start ? 0 : 10000)
        const outside = inside + (start ? -10000 : 10000)
        const page = await enter(inside, start ? 'first' : 'last', inside - 10000)
        await page.keyboard.press('h')
        await page.keyboard.press('n')
        const search = page.getByRole('searchbox')
        await search.fill(skies[id].name)
        await search.press('Enter')
        const card = page.getByRole('region', { name: 'Selected object' })
        await expect(card).toContainText('Estimated coma')
        const prior = await card.innerText()
        const checkTime = async (time: number) =>
          expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
            'datetime',
            new Date(time).toISOString(),
          )
        await page.keyboard.press(start ? 'j' : 'l')
        await checkTime(outside)
        await expect(card).toContainText('Outside modeled dates')
        await expect(card).not.toContainText('Estimated coma')
        await expect.poll(() => dustWorkers(page)).toBe(0)
        await page.keyboard.press(start ? 'l' : 'j')
        await checkTime(inside)
        await expect.poll(() => dustWorkers(page)).toBe(1)
        await expect(card).not.toContainText('Preparing dust')
        await expect(card).toHaveText(prior, { useInnerText: true })
        edges.push({ id, inside, outside, prior })
        await page.close()
      }
    }
    assert.equal(edges.length, 6)
    assert.deepEqual(faults, [])
    return cases
  } finally {
    writeFileSync(join(dir, 'replay.json'), JSON.stringify({ cases, edges, faults }, null, 2))
    await browser.close()
  }
}
