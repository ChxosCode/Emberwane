import { openObservationSettings, setupTab } from './setupRoutes'
import { openSubject } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import type { Scenario } from '../src/scenarios'
import { expectFlightModel, waitForSurvey } from './tools'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const utc = (p: Page) => p.getByLabel('Simulation UTC')
const speed = (p: Page) => p.getByLabel('Playback speed', { exact: true })
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function capture(p: Page) {
  const result = await p.evaluate(() => window.scenarios.captureScenario())
  if (!result.ok) throw Error(result.message)
  return result.scenario
}
const activate = (p: Page, scenario: Scenario) =>
  p.evaluate((input) => window.scenarios.activateScenario(input), scenario)
async function pixels(p: Page) {
  await waitForSurvey(p)
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  return p.screenshot({ clip: { x: 480, y: 290, width: 320, height: 240 } })
}

async function valley(p: Page) {
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:01:20')
  await setupTab(p, 'Sky & display')
  await p.getByRole('combobox', { name: 'Landscape', exact: true }).selectOption('mountain-valley')
  await click(p, 'Restart observation')
  await openSubject(p, 'Atmosphere')
  await expect(button(p, 'Sky conditions')).toContainText('Mountain Valley')
  await click(p, 'Camera')
  for (const [name, value] of [
    ['Azimuth', '120'],
    ['Altitude', '4'],
    ['Field of view', '36'],
  ] as const) {
    const field = p
      .getByRole('dialog', { name: 'Camera' })
      .getByRole('spinbutton', { name, exact: true })
    await field.fill(value)
    await field.press('Enter')
  }
  await click(p, 'Close camera')
}

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/scenario.html')
  await click(page, 'Pause')
  await waitForSurvey(page)
})

test('a valley opening replaces a guide and stays the camera home across later visits', async ({
  page: p,
}) => {
  await valley(p)
  await click(p, 'Forward 10 seconds')
  await speed(p).selectOption('5')
  const original = await capture(p)
  const scenario: Scenario = {
    ...original,
    opening: { ...original.opening, time: { kind: 'relative', offsetMs: 10000 } },
  }
  const before = await pixels(p)
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  await expect(utc(p)).toHaveAttribute('datetime', /^2026-08-13/)
  expect(await activate(p, scenario)).toEqual({ ok: true, scenario })
  await expect(button(p, 'Leave example')).toHaveCount(0)
  await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:30.000Z')
  expect(await capture(p)).toEqual(scenario)
  expect((await pixels(p)).equals(before)).toBe(true)

  await click(p, 'Forward 10 seconds')
  await p.keyboard.press('ArrowLeft')
  await expect(p.getByTestId('azimuth')).not.toHaveText('120°')
  await click(p, 'Explore', 'Watch Perseids', 'Leave example', 'Reset view')
  await expect(p.getByTestId('azimuth')).toHaveText('120°')
  await expect(p.getByTestId('altitude')).toHaveText('4°')
  await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue('36')
  await expect(utc(p)).toHaveAttribute('datetime', '2026-12-14T08:01:40.000Z')
  await expect(speed(p)).toHaveValue('5')
  await expect(button(p, 'Play')).toBeVisible()
  expect(await capture(p)).toEqual(scenario)
})

test('a paused 60× Thermal opening restores the same meteor pixels and inspection', async ({
  page: p,
}) => {
  test.setTimeout(60000)
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:01:26')
  await setupTab(p, 'Meteors')
  await p.getByRole('combobox', { name: 'Sky model' }).selectOption('thermal')
  await click(p, 'Restart observation')
  await openSubject(p, 'Meteors')
  await click(p, 'Enhanced', 'Geminids activity', 'Inspect flight')
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', /^08:01:27\.711/)
  await click(p, 'Continue from here')
  const last = p.getByRole('button', { name: /Inspect last meteor/ })
  await expect(last).toBeEnabled({ timeout: 15000 })
  await speed(p).selectOption('60')
  const saved = await capture(p)
  expect(saved.opening).toMatchObject({ autoplay: false, rate: 60 })
  const before = await pixels(p)
  await click(p, 'Explore', 'Watch Perseids', 'Pause')
  expect(await activate(p, saved)).toEqual({ ok: true, scenario: saved })
  await expect(speed(p)).toHaveValue('60')
  await expect(button(p, 'Play')).toBeVisible()
  expect((await pixels(p)).equals(before)).toBe(true)
  await click(p, 'Geminids activity')
  await expect(last).toBeEnabled()
  await last.click()
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', /^08:01:27\.711/)
  await expectFlightModel(p, 'thermal')
})

test('canceling a pending panorama keeps the current sky and rejects concurrent work', async ({
  page: p,
}) => {
  const destination = await capture(p)
  await valley(p)
  const source = await capture(p)
  const image = /open-prairie-(?:4096|8192)\.webp/
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await p.route(image, async (route) => {
    await gate
    await route.continue()
  })
  try {
    const request = p.waitForRequest(image)
    const pending = activate(p, destination)
    await request
    await expect(p.locator('canvas')).toHaveAttribute('aria-busy', 'true')
    expect(await p.evaluate(() => window.scenarios.captureScenario())).toMatchObject({
      ok: false,
      reason: 'transition',
    })
    expect(await activate(p, destination)).toMatchObject({ ok: false, reason: 'unavailable' })
    await p.evaluate(() => window.scenarios.cancelActivation())
    expect(await pending).toMatchObject({ ok: false, reason: 'canceled' })
  } finally {
    release()
    await p.unrouteAll({ behavior: 'wait' })
  }
  await expect(p.locator('canvas')).toHaveAttribute('aria-busy', 'false')
  expect(await capture(p)).toEqual(source)
})

test('a rejected first draw restores the valley without downloading its panorama again', async ({
  page: p,
}) => {
  const destination = await capture(p)
  await valley(p)
  const source = await capture(p)
  const before = await pixels(p)
  const requests: string[] = []
  p.on('request', (r) => {
    if (/mountain-valley-(4096|8192)\.webp/.test(r.url())) requests.push(r.url())
  })
  const result = await p.evaluate(async (target) => {
    // Inject a single driver error after a real draw to the default framebuffer.
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const draw = gl.drawElements
    const read = gl.getError
    let drawn = false,
      rejected = false
    gl.drawElements = function (...args) {
      draw.apply(this, args)
      if (!this.getParameter(this.FRAMEBUFFER_BINDING)) drawn = true
    }
    gl.getError = function () {
      if (!drawn || rejected) return read.call(this)
      rejected = true
      return this.INVALID_OPERATION
    }
    try {
      return { outcome: await window.scenarios.activateScenario(target), rejected }
    } finally {
      gl.drawElements = draw
      gl.getError = read
    }
  }, destination)
  expect(result).toMatchObject({ outcome: { ok: false, reason: 'failed' }, rejected: true })
  expect(await capture(p)).toEqual(source)
  expect((await pixels(p)).equals(before)).toBe(true)
  expect(requests).toEqual([])
  expect(await activate(p, destination)).toMatchObject({ ok: true })
})
