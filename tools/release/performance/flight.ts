import assert from 'node:assert/strict'
import { expect, type Browser, type Page } from '@playwright/test'
import type { Calculation, CalculationResult } from '../../../src/observer/flightCalculation.ts'
import type { Command, Reply } from '../../../src/observer/skyProtocol.ts'

interface RequestTiming {
  kind: string
  startMs: number
  utcMs: number | null
  replyMs: number | null
  cancelMs: number | null
}

export interface FlightSample {
  route: 'guided' | 'live'
  repeat: number
  visit: 'first' | 'repeat'
  feedbackMs: number
  moduleMs: number | null
  inspectorMs: number
  solutionMs: number
  skyMs: number | null
  drawMs: number
  controlsMs: number
  readyMs: number
  requests: RequestTiming[]
}

declare global {
  interface Window {
    armFlight: (route: FlightSample['route'], peak: string) => void
    flightResult?: Omit<FlightSample, 'route' | 'repeat' | 'visit'>
  }
}

// Install only on the two benchmark pages. All times are elapsed from the
// actual selection click. Opening Explore and waiting for stable layout are
// intentionally outside this interval. The original P10 timing stays intact.
function probe() {
  let origin = 0
  let interrupted = document.hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupted = true
  })
  document.addEventListener(
    'webglcontextlost',
    () => {
      interrupted = true
    },
    true,
  )
  const elapsed = () => performance.now() - origin
  let requests: RequestTiming[] = []
  const pending = new WeakMap<Worker, Map<number, RequestTiming>>()
  Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
    apply(send, worker: Worker, args: [Calculation | Command, ...unknown[]]) {
      const job = args[0]
      if (origin) {
        if (!pending.has(worker)) {
          const active = new Map<number, RequestTiming>()
          pending.set(worker, active)
          worker.addEventListener(
            'message',
            ({ data }: MessageEvent<CalculationResult | Reply>) => {
              if ('progress' in data) return
              const id = 'serial' in data ? data.serial : data.id
              const entry = active.get(id)
              if (entry && origin && !('error' in data)) entry.replyMs = elapsed()
              active.delete(id)
            },
            { capture: true },
          )
        }
        const active = pending.get(worker)!
        if ('cancel' in job) {
          const entry = active.get(job.cancel)
          if (entry) entry.cancelMs = elapsed()
          active.delete(job.cancel)
        } else if ('serial' in job || 'job' in job) {
          const entry = {
            kind: 'serial' in job ? job.model : job.job.kind,
            startMs: elapsed(),
            utcMs: 'job' in job && job.job.kind === 'exposure' ? job.job.startMs : null,
            replyMs: null,
            cancelMs: null,
          }
          active.set('serial' in job ? job.serial : job.id, entry)
          requests.push(entry)
        }
      }
      return Reflect.apply(send, worker, args)
    },
  })

  // Both examples start with constellation guides disabled. Require the
  // stellar catalog and meteor quads in the same synchronous callback.
  const gl = WebGL2RenderingContext.prototype
  const arrays = gl.drawArrays,
    instanced = gl.drawElementsInstanced
  let catalog = false,
    streak = false,
    lastDraw = -1
  gl.drawArrays = function (mode, first, count) {
    if (mode === this.POINTS && count === 8870) catalog = true
    arrays.call(this, mode, first, count)
  }
  gl.drawElementsInstanced = function (mode, count, type, offset, n) {
    if (mode === this.TRIANGLES && count === 6 && n > 0) streak = true
    instanced.call(this, mode, count, type, offset, n)
  }
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (cb) =>
    raf((time) => {
      catalog = streak = false
      cb(time)
      if (origin && catalog && streak) lastDraw = elapsed()
    })

  window.armFlight = (route, peak) => {
    delete window.flightResult
    window.addEventListener(
      'click',
      () => {
        origin = performance.now()
        requests = []
        lastDraw = -1
        let feedbackMs: number | undefined,
          inspectorMs: number | undefined,
          solutionMs: number | undefined,
          controlsMs: number | undefined
        const clock = () => document.querySelector('[aria-label="Flight time"]')
        const read = () => {
          const time = clock()
          if (time) inspectorMs ??= elapsed()
          const modal = document.querySelector('dialog[open]')
          const feedback = modal?.matches('[aria-labelledby="loading-title"],[data-interruption]')
            ? modal
            : document.querySelector('.flight-identity')
          if (feedback?.getClientRects().length) feedbackMs ??= elapsed()
          const play = document.querySelector<HTMLButtonElement>('.workspace button.play:enabled')
          if (!time || !play || time.getAttribute('aria-valuetext') !== peak) return
          solutionMs ??= elapsed()
          if (
            modal ||
            !play.getClientRects().length ||
            !document.querySelector('canvas[aria-busy="false"]')
          )
            return
          controlsMs ??= elapsed()
          const skyMs =
            requests.find(
              (r) =>
                r.kind === 'exposure' &&
                r.utcMs === Date.UTC(2026, 11, 14, 8, 1, 27) &&
                r.cancelMs === null,
            )?.replyMs ?? null
          if ((route === 'guided' && skyMs === null) || lastDraw < (skyMs ?? 0)) return
          const resource = performance
            .getEntriesByType('resource')
            .find((r) => r.startTime >= origin && /\/FlightInspector-[^/]+\.js$/.test(r.name))
          if (interrupted) throw Error('Interrupted Flight measurement')
          window.flightResult = {
            feedbackMs: feedbackMs!,
            moduleMs: resource ? resource.startTime + resource.duration - origin : null,
            inspectorMs: inspectorMs!,
            solutionMs,
            skyMs,
            drawMs: lastDraw,
            controlsMs,
            readyMs: Math.max(lastDraw, controlsMs),
            requests,
          }
          observer.disconnect()
          origin = 0
        }
        const observer = new MutationObserver(read)
        observer.observe(document, { childList: true, subtree: true, attributes: true })
        const check = () => {
          if (!origin) return
          read()
          if (origin) raf(check)
        }
        raf(check)
      },
      { capture: true, once: true },
    )
  }
}

async function select(page: Page, route: FlightSample['route']) {
  const guided = route === 'guided'
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const peak = guided ? '08:01:27.711 UTC' : '08:01:27.462 UTC'
  if (guided) await button('Explore').click()
  else if (!(await button('Inspect featured Geminid').isVisible()))
    await button('Geminids activity').click()
  await page.evaluate(({ route, peak }) => window.armFlight(route, peak), { route, peak })
  await button(guided ? 'Inspect a Geminid' : 'Inspect featured Geminid').click()
  const result = await (await page.waitForFunction(() => window.flightResult)).jsonValue()
  assert.ok(result)
  await expect(page.locator('.flight-identity')).toHaveAttribute(
    'data-model',
    guided ? 'thermal' : 'empirical',
  )
  await expect(page.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    peak,
  )
  await expect(button('Play')).toBeEnabled()
  assert.equal(result.skyMs !== null, guided)
  assert.ok(
    result.feedbackMs >= 0 && result.inspectorMs >= 0 && result.solutionMs >= result.inspectorMs,
  )
  assert.ok(result.controlsMs >= result.solutionMs && result.drawMs > 0)
  if (guided) await button('Other exits').click()
  await button(guided ? 'Leave example' : 'Back to observation').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T08:01:20.000Z',
  )
  return result
}

export async function flight(
  browser: Browser,
  url: string,
  repeats: number,
  record: (s: FlightSample) => void,
): Promise<void> {
  assert.ok(Number.isSafeInteger(repeats) && repeats > 0)
  for (let repeat = 1; repeat <= repeats; repeat++) {
    for (const route of ['guided', 'live'] as const) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 2,
        reducedMotion: 'no-preference',
      })
      try {
        page.setDefaultTimeout(12000)
        await page.addInitScript(probe)
        await page.goto(url, { waitUntil: 'commit' })
        for (const name of ['Pause', 'Rewind 10 seconds'])
          await page.getByRole('button', { name, exact: true }).click()
        await page.locator('canvas[data-milky-way="ready"]').waitFor()
        for (const visit of ['first', 'repeat'] as const) {
          const result = await select(page, route)
          assert.equal(result.moduleMs !== null, visit === 'first')
          record({ route, repeat, visit, ...result })
        }
        assert.deepEqual(await page.pageErrors(), [])
      } finally {
        await page.close()
      }
    }
  }
}
