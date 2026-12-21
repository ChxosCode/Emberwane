import { strict as assert } from 'node:assert'
import { expect, type Browser, type Page } from '@playwright/test'
import { installProbe, type Device } from './probe.ts'
import { openingWindows, validateReading, type Reading } from './metrics.ts'

export interface OpeningRun {
  device: Device
  reading: Reading
  windows: ReturnType<typeof openingWindows>
  constrained: boolean
}
export type Action = (name: string, action: () => Promise<void>) => Promise<void>

export async function visit(
  browser: Browser,
  url: string,
  dpr: number,
  perform: (page: Page, device: Device, read: (name: string) => Promise<Reading>) => Promise<void>,
  constrained = false,
) {
  const viewport = constrained ? { width: 390, height: 844 } : { width: 1280, height: 800 }
  const page = await browser.newPage({
    viewport,
    hasTouch: constrained,
    deviceScaleFactor: dpr,
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(20000)
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  try {
    const read = await beginReading(page, constrained)
    await page.goto(url, { waitUntil: 'commit' })
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    await expect(page.getByLabel('Simulation UTC', { exact: true })).toHaveAttribute(
      'datetime',
      '2026-12-14T08:01:20.000Z',
    )
    const device = await page.evaluate(() => window.emberProbe.device())
    assert.equal(device.width, viewport.width * dpr)
    assert.equal(device.height, viewport.height * dpr)
    await perform(page, device, read)
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}

// Retain untouched visits separately from those that intentionally change the
// view during startup. Count instanced meteor draws only on the default sky.
export async function opening(browser: Browser, url: string, dpr: number, constrained = false) {
  let result: OpeningRun | undefined
  await visit(
    browser,
    url,
    dpr,
    async (page, device, read) => {
      await page.waitForTimeout(9100)
      const reading = await read('P03 / P04 Opening')
      validateReading(reading)
      await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', /08:01:29/)
      await expect(page.locator('canvas')).toHaveAttribute('data-milky-way', 'ready')
      result = { device, reading, windows: openingWindows(reading.raw), constrained }
    },
    constrained,
  )
  assert(result)
  return result
}

export async function journey(
  browser: Browser,
  url: string,
  record: (reading: Reading, device: Device) => void,
  play: (page: Page, sample: Action) => Promise<void>,
) {
  await visit(browser, url, 2, async (page, device, read) => {
    await expect(page.locator('canvas')).toHaveAttribute('data-milky-way', 'ready')
    const sample: Action = async (name, action) => {
      await read('setup')
      await action()
      const reading = await read(name)
      record(reading, device)
      validateReading(reading)
    }
    await play(page, sample)
  })
}

export async function sustained(
  browser: Browser,
  url: string,
  minutes: number,
  record: (reading: Reading, device: Device) => void,
) {
  await visit(browser, url, 2, async (page, device, read) => {
    await expect(page.locator('canvas')).toHaveAttribute('data-milky-way', 'ready')
    await read('setup')
    // One continuous 1x observation. Drain bounded one-minute samples on
    // the same page, including each timeline rollover, without a frame timer.
    for (let minute = 1; minute <= minutes; minute++) {
      await page.waitForTimeout(60000)
      const reading = await read('P15 Minute ' + minute)
      record(reading, device)
      validateReading(reading)
    }
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    await page.waitForTimeout(1000)
    await read('settle')
    await page.waitForTimeout(10000)
    const paused = await read('P16 Settled pause')
    record(paused, device)
    validateReading(paused)
  })
}

export async function beginReading(page: Page, constrained = false) {
  await page.addInitScript(installProbe)
  const client = await page.context().newCDPSession(page)
  // Exercise a smaller display and less CPU time on the same desktop GPU.
  if (constrained) await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await client.send('Performance.enable')
  let lastTask = 0
  async function read(name: string) {
    const raw = await page.evaluate(() => window.emberProbe.sample())
    const [mem, perf] = await Promise.all([
      client.send('Runtime.getHeapUsage'),
      client.send('Performance.getMetrics'),
    ])
    const task = perf.metrics.find((m) => m.name === 'TaskDuration')!.value * 1000
    const taskMs = task - lastTask
    lastTask = task
    return {
      name,
      raw,
      taskMs,
      heapBytes: mem.usedSize,
      backingBytes: mem.backingStorageSize ?? null,
      workers: page.workers().length,
    }
  }
  return read
}
