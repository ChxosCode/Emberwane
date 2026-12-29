// Playwright installs this on a fresh production page. Observe calls already
// made by Three and the worker protocol, without polling pixels or the GPU.
import assert from 'node:assert/strict'
import { expect, type Browser, type Page } from '@playwright/test'
import type { DustJob, DustReply } from '../../../src/astronomy/comets/dustProtocol.ts'
import { dustWorkers, skies, type Scene } from './fSoak.ts'

function installResponseProbe() {
  let workers = 0
  const owners = new WeakMap<Worker, number>()
  const jobs: {
    worker: number
    serial: number
    utcMs: number
    sent: number
    reply?: number
    size?: number
    id: string
  }[] = []
  const errors: string[] = []
  const gl = WebGL2RenderingContext.prototype
  const slots = new WeakMap<WebGLUniformLocation, string>()
  let coverage = 0,
    strength = 0
  let click = 0,
    head = 0,
    dust = 0,
    first = 0
  const send = Worker.prototype.postMessage
  Worker.prototype.postMessage = new Proxy(send, {
    apply(fn, worker: Worker, args: [DustJob, ...unknown[]]) {
      const job = args[0]
      if (job.request?.id && Number.isFinite(job.request.utcMs)) {
        if (!owners.has(worker)) {
          owners.set(worker, ++workers)
          worker.addEventListener('message', ({ data }: MessageEvent<DustReply>) => {
            if ('error' in data) {
              errors.push(data.error)
              return
            }
            const record = jobs.find(
              (row) => row.worker === owners.get(worker) && row.serial === data.serial,
            )
            if (record) {
              record.reply = performance.now()
              record.size = data.frame.data.byteLength
            }
          })
        }
        jobs.push({
          worker: owners.get(worker)!,
          serial: job.serial,
          utcMs: job.request.utcMs,
          id: job.request.id,
          sent: performance.now(),
        })
      }
      return Reflect.apply(fn, worker, args)
    },
  })
  const location = gl.getUniformLocation
  gl.getUniformLocation = function (program, name) {
    const u = location.call(this, program, name)
    if (u && (name === 'dustCoverage' || name === 'cometStrength')) slots.set(u, name)
    return u
  }
  const uniform = gl.uniform1f
  gl.uniform1f = function (u, n) {
    if (u) {
      if (slots.get(u) === 'dustCoverage') coverage = n
      if (slots.get(u) === 'cometStrength') strength = n
    }
    uniform.call(this, u, n)
  }
  const draw = gl.drawArrays
  gl.drawArrays = function (mode, base, count) {
    if (mode === this.POINTS && count === 8870 && click && jobs.length > first && strength > 0) {
      head ||= performance.now()
      if (coverage > 0) dust ||= performance.now()
    }
    draw.call(this, mode, base, count)
  }
  const probe = {
    arm() {
      click = head = dust = 0
      window.addEventListener(
        'click',
        () => {
          first = jobs.length
          click = performance.now()
        },
        { capture: true, once: true },
      )
    },
    snapshot: () => ({
      jobs: jobs.slice(first),
      workers,
      errors,
      click,
      head,
      dust,
      coverage,
      strength,
    }),
  }
  window.cometResponse = probe
  return probe
}

declare global {
  interface Window {
    cometResponse: ReturnType<typeof installResponseProbe>
  }
}

async function trigger(p: Page, label: string, scene: Scene) {
  await p.evaluate(() => window.cometResponse.arm())
  await p.getByRole('button', { name: label, exact: true }).click()
  await p.waitForFunction(() => window.cometResponse.snapshot().dust > 0, undefined, {
    timeout: 15000,
  })
  const { jobs, workers, errors, click, head, dust } = await p.evaluate(() =>
    window.cometResponse.snapshot(),
  )
  assert.deepEqual(errors, [])
  assert(jobs.length >= 2 && jobs[0]!.utcMs !== jobs[1]!.utcMs)
  assert(jobs[0]!.id === skies[scene].name.toLowerCase() && jobs[0]!.worker === jobs[1]!.worker)
  assert(click > 0 && head >= click && dust >= head)
  for (const job of jobs.slice(0, 2)) {
    assert.equal(job.size, 1024 * 1024)
    assert(
      job.reply && job.reply >= job.sent && job.reply <= dust,
      'Stale dust before both current maps arrived',
    )
  }
  return {
    scene,
    workers,
    headMs: head - click,
    dustMs: dust - click,
    requestMs: jobs[0]!.sent - click,
    jobs,
  }
}

export async function response(browser: Browser, url: string, scene: Scene, mbps: 4 | 10 | null) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const trace: string[] = []
  const faults: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') faults.push(m.text())
  })
  page.on('request', (r) => {
    if (r.url().includes('/dustWorker-')) trace.push(new URL(r.url()).pathname)
  })
  try {
    await page.addInitScript(installResponseProbe)
    await page.goto(url)
    await button('Pause').click()
    await expect(page.locator('canvas[aria-label="Night sky"]')).toHaveAttribute(
      'data-milky-way',
      'ready',
    )
    assert.equal(dustWorkers(page), 0)
    assert.equal(trace.length, 0)
    await button('Explore').click()
    if (mbps) {
      const client = await page.context().newCDPSession(page)
      await client.send('Network.enable')
      await client.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 80,
        downloadThroughput: mbps * 125000,
        uploadThroughput: mbps * 125000,
      })
    }
    const cold = await trigger(page, 'Watch ' + skies[scene].name, scene)
    assert.equal(cold.workers, 1)
    assert.equal(dustWorkers(page), 1)
    await button('Pause').click()
    const date = skies[scene].date.slice(0, 10)
    const dayBefore = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10)
    await page.getByRole('button', { name: / · Observation settings$/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Observation settings' })
    await dialog.getByLabel('Start date (UTC)').fill(dayBefore)
    await dialog.getByLabel('Center ' + skies[scene].name + ' at start').check()
    const seek = await trigger(page, 'Start custom observation', scene)
    await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
      'datetime',
      new RegExp('^' + dayBefore),
    )
    assert(
      !seek.jobs.some((row) => cold.jobs.some((prev) => prev.utcMs === row.utcMs)),
      'Seek did not require a new pair',
    )
    assert.deepEqual(await page.pageErrors(), [])
    assert.deepEqual(faults, [])
    return { scene, mbps, cold, seek, sameWorker: cold.workers === seek.workers, requests: trace }
  } finally {
    await page.close()
  }
}
