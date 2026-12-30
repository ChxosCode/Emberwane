import { openObservationSettings, setupTab } from './setupRoutes'
import { openConditions } from './observationRoutes'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
import { landscapes } from '../src/landscapes/registry'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const landscape = (p: Page) => p.getByRole('combobox', { name: 'Landscape', exact: true })
const quality = (p: Page) => p.getByRole('combobox', { name: 'Landscape quality' })
const details = (p: Page) => p.locator('[data-landscape] summary:visible')
const prairie = 'open-prairie'
const valley = 'mountain-valley'
const valleyVisible = landscapes[valley].previewVisiblePercent.toFixed(1) + '%'
const prairieVisible = landscapes[prairie].previewVisiblePercent.toFixed(1) + '%'
const compact = /open-prairie-4096[^/]*\.webp/
const full = /open-prairie-8192[^/]*\.webp/
const mask = /open-prairie-mask[^/]*\.png/
async function click(p: Page, ...names: string[]) {
  for (const name of names) await button(p, name).click()
}
async function stage(p: Page) {
  await p.goto('/')
  await click(p, 'Pause')
  await openObservationSettings(p)
  await p.getByLabel('Start time (UTC)').fill('08:00:00')
  await setupTab(p, 'Meteors')
  await p.getByLabel('Show Geminid flights').uncheck()
  await setupTab(p, 'Sky & display')
  await expect(landscape(p)).toHaveValue('open-sky')
  await landscape(p).selectOption(prairie)
}
async function activate(p: Page) {
  await click(p, 'Restart observation')
  await openConditions(p)
  await details(p).click()
  await expect(quality(p)).toHaveValue('auto')
}
async function recoverGraphics(p: Page) {
  await p.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const extension = gl.getExtension('WEBGL_lose_context')!
    window.addEventListener('test-restore', () => extension.restoreContext(), { once: true })
    extension.loseContext()
  })
  await expect(p.getByText('Graphics interrupted')).toBeVisible()
  await p.evaluate(() => window.dispatchEvent(new Event('test-restore')))
  await expect(p.getByText('Graphics interrupted')).toBeHidden()
}
test.afterEach(async ({ page: p }) => {
  expect(await p.pageErrors()).toEqual([])
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
})

test('Open Prairie previews the measured horizon and changes detail without replacing the mask', async ({
  page: p,
}) => {
  const assets: string[] = []
  p.on('request', (r) => {
    if (!['image', 'fetch'].includes(r.resourceType())) return
    const url = r.url()
    if (/(open-prairie|mountain-valley)-(8192|4096|mask)/.test(url)) assets.push(url)
  })
  await stage(p)
  await expect(landscape(p)).toHaveAccessibleDescription(
    /Illustrative.*Visible sky.*Highest obstruction/,
  )
  await expect(p.locator('.thumbnail img')).toHaveAttribute('src', /prairie-preview/)
  const stats = await p.locator('.preview-stats b').allTextContents()
  expect(stats).toHaveLength(2)
  expect(assets).toHaveLength(0)
  await activate(p)
  expect(assets).toHaveLength(2)
  expect(assets).toEqual(
    expect.arrayContaining([expect.stringMatching(full), expect.stringMatching(mask)]),
  )
  await expect(details(p)).toContainText(stats[0]!)
  await expect(p.locator('[data-landscape] dd').first()).toHaveText(stats[1]!)
  await expect(quality(p)).toHaveAccessibleDescription(/Using High \(8K\)/)
  expect(assets.filter((url) => full.test(url))).toHaveLength(1)
  const bearing = p.getByRole('slider', { name: 'Horizon bearing' })
  await bearing.fill('271')
  await p.route(mask, (r) => r.abort())
  // Exercise native typeahead. On macOS ArrowDown opens the select menu.
  await quality(p).press('c')
  await expect(quality(p)).toBeFocused()
  await expect(quality(p)).toHaveAccessibleDescription(/Using Compact \(4K\)/)
  await expect(quality(p)).toHaveValue('compact')
  expect(assets.filter((url) => compact.test(url))).toHaveLength(1)
  expect(assets.filter((url) => mask.test(url))).toHaveLength(1)
  await expect(bearing).toHaveValue('271')
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', /T08:00:00/)
  await expect(details(p)).toContainText(stats[0]!)
  await p.unroute(mask)
  await landscape(p).selectOption(valley)
  await expect(details(p)).toContainText(valleyVisible)
  await expect(quality(p)).toHaveValue('compact')
  await expect(quality(p)).toHaveAccessibleDescription(/Using Compact \(4K\)/)
  await landscape(p).selectOption(prairie)
  await expect(details(p)).toContainText(stats[0]!)
  await expect(quality(p)).toHaveValue('compact')
  await expect(quality(p)).toHaveAccessibleDescription(/Using Compact/)
})

test('the prairie uses Compact after a failed High upload on first selection and recovery', async ({
  page: p,
}) => {
  const images: string[] = []
  p.on('request', (request) => {
    if (!['image', 'fetch'].includes(request.resourceType())) return
    const match = request.url().match(/open-prairie-(8192|4096|mask)/)
    if (match) images.push(match[1]!)
  })
  // Fail only the first 8K prairie upload. Earlier Three.js allocations and
  // the compact fallback use the driver's ordinary error reporting.
  function failNextPrairieUpload() {
    const gl = WebGL2RenderingContext.prototype
    const storage = gl.texStorage2D
    gl.texStorage2D = function (...args) {
      const [, , , width, height] = args
      if (width === 8192 && height === 1638) {
        gl.texStorage2D = storage
        const getError = this.getError
        // Storage and subsequent mip uploads can set distinct errors.
        // The driver can report the allocation error second.
        const errors = [this.INVALID_OPERATION, this.OUT_OF_MEMORY]
        this.getError = () => {
          const flag = errors.shift()!
          if (!errors.length) this.getError = getError
          return flag
        }
      }
      return storage.apply(this, args)
    }
  }
  await p.addInitScript(failNextPrairieUpload)
  await stage(p)
  expect(images).toHaveLength(0)
  await activate(p)
  expect(images.slice().sort()).toEqual(['4096', '8192', 'mask'])
  await expect(landscape(p)).toHaveValue(prairie)
  await expect(quality(p)).toHaveAccessibleDescription(/High unavailable\. Using Compact \(4K\)/)
  await expect(details(p)).toContainText(prairieVisible)
  const clock = p.getByLabel('Simulation UTC')
  const utc = await clock.getAttribute('datetime')
  await quality(p).selectOption('high')
  await expect(quality(p)).toHaveAccessibleDescription(/Using High \(8K\)/)
  await expect(quality(p)).not.toHaveAccessibleDescription(/unavailable/)
  // The restored device may have less memory. Keep the user's High
  // preference separate from the available display tier.
  await p.evaluate(failNextPrairieUpload)
  await recoverGraphics(p)
  await expect(quality(p)).toHaveValue('high')
  await expect(quality(p)).toHaveAccessibleDescription(/High unavailable\. Using Compact \(4K\)/)
  await expect(clock).toHaveAttribute('datetime', utc!)
  await expect(details(p)).toContainText(prairieVisible)
  expect(images.filter((name) => name === 'mask')).toHaveLength(1)
})

test('quality changes preserve a selected flight and all visibility readings', async ({
  page: p,
}) => {
  await p.goto('/')
  await click(p, 'Pause', 'Explore', 'Compare landscapes')
  const cursor = p.getByLabel('Flight time', { exact: true })
  await expect(cursor).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC', { timeout: 15000 })
  await expect(button(p, 'Open Prairie')).toHaveAttribute('aria-pressed', 'true')
  const readings = () =>
    Promise.all(
      ['reference', 'detect', 'received-mag', 'phase'].map((id) => p.getByTestId(id).innerText()),
    )
  const original = await readings()
  await click(p, 'Observing conditions')
  await details(p).click()
  await quality(p).selectOption('compact')
  await expect(quality(p)).toHaveAccessibleDescription(/Using Compact/)
  await click(p, 'Close panel')
  expect(await readings()).toEqual(original)
  await expect(cursor).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
  await click(p, 'View example sky')
  await button(p, 'Sky').click()
  await button(p, 'Atmosphere').click()
  await expect(button(p, 'Sky conditions')).toContainText('Open Prairie')
  await click(p, 'Sky conditions')
  await details(p).click()
  await expect(quality(p)).toHaveValue('compact')
})

test('a failed and retried quality change never holds playback, even after folding details', async ({
  page: p,
}) => {
  await stage(p)
  await activate(p)
  let release!: () => void
  const gate = new Promise<void>((done) => {
    release = done
  })
  let tries = 0
  await p.route(compact, async (r) => {
    if (++tries === 1) {
      allowFault(p, r.request().url())
      return r.fulfill({ status: 503, body: 'unavailable' })
    }
    await gate
    await r.continue()
  })
  await quality(p).selectOption('compact')
  await expect(p.getByRole('alert')).toContainText('Could not change image quality')
  await expect(quality(p)).toHaveValue('auto')
  await expect(quality(p)).toHaveAccessibleDescription(/Using High/)
  await click(p, 'Play', 'Retry quality change')
  await expect(quality(p)).toBeFocused()
  await expect(quality(p)).toHaveAttribute('aria-busy', 'true')
  await details(p).click()
  await expect(button(p, 'Cancel quality change')).toBeVisible()
  const clock = p.getByLabel('Simulation UTC')
  await expect(clock).not.toHaveAttribute('datetime', (await clock.getAttribute('datetime'))!)
  await click(p, 'Cancel quality change')
  await expect(landscape(p)).toBeFocused()
  release()
  await p.unrouteAll({ behavior: 'wait' })
  await details(p).click()
  await expect(quality(p)).toHaveValue('auto')
  await expect(quality(p)).toHaveAccessibleDescription(/Using High/)
})

test('an unsuccessful high-resolution GPU allocation uses Compact and explains the fallback', async ({
  page: p,
}) => {
  await stage(p)
  await landscape(p).selectOption(valley)
  await p.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const getError = gl.getError.bind(gl)
    gl.getError = () => {
      gl.getError = getError
      return gl.OUT_OF_MEMORY
    }
  })
  await activate(p)
  await expect(quality(p)).toHaveAccessibleDescription(/High unavailable\. Using Compact/)
  await expect(landscape(p)).toHaveValue(valley)
  await quality(p).selectOption('high')
  await expect(quality(p)).toHaveAccessibleDescription(/Using High/)
  await expect(quality(p)).not.toHaveAccessibleDescription(/unavailable/)
})

test('the latest display texture survives graphics recovery at the same viewing angle', async ({
  page: p,
}) => {
  await stage(p)
  await setupTab(p, 'Start')
  await p.getByLabel('Start time (UTC)').fill('14:40:00')
  await activate(p)
  await click(p, 'Reset view')
  await p.mouse.move(630, 570)
  await p.mouse.down()
  await p.mouse.move(630, 170, { steps: 4 })
  await p.mouse.up()
  await expect(p.getByTestId('altitude')).toHaveText('0°')
  async function snapshot() {
    await p.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    return p.screenshot({ clip: { x: 460, y: 230, width: 360, height: 310 } })
  }
  const high = await snapshot()
  await quality(p).selectOption('compact')
  await expect(quality(p)).toHaveAccessibleDescription(/Using Compact/)
  const reduced = await snapshot()
  expect(reduced.equals(high)).toBe(false)
  await recoverGraphics(p)
  await expect(quality(p)).toHaveValue('compact')
  expect((await snapshot()).equals(reduced)).toBe(true)
})

test.describe('compact panorama controls', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('both quick choices fit and can switch the same paused meteor on rotation', async ({
    page: p,
  }) => {
    await p.goto('/')
    await click(p, 'Pause', 'Explore', 'Compare landscapes')
    const group = p.getByRole('group', { name: 'Compare landscapes' })
    const cursor = p.getByLabel('Flight time', { exact: true })
    await expect(group).toBeVisible({ timeout: 15000 })
    for (const [width, height, name] of [
      [320, 568, 'Mountain Valley'],
      [568, 320, 'Open Prairie'],
      [390, 844, 'Mountain Valley'],
    ] as const) {
      await p.setViewportSize({ width, height })
      await expect(group.getByRole('button')).toHaveCount(2)
      for (const control of await group.getByRole('button').all()) {
        await expect(control).toBeInViewport({ ratio: 1 })
        expect(
          await control.evaluate((node) => node.scrollWidth - node.clientWidth),
        ).toBeLessThanOrEqual(1)
      }
      await button(p, name).tap()
      await expect(button(p, name)).toHaveAttribute('aria-pressed', 'true')
      await expect(cursor).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
    }
  })
  test('Auto chooses a compact image and the quality selector remains usable after rotation', async ({
    page: p,
  }) => {
    const images: string[] = []
    p.on('request', (r) => {
      if (r.resourceType() === 'script') return
      if (/(mountain-valley|open-prairie)-(4096|8192)[^/]*\.webp/.test(r.url()))
        images.push(r.url())
    })
    await stage(p)
    await button(p, 'Restart observation').tap()
    await button(p, 'Sky').tap()
    await button(p, 'Atmosphere').tap()
    await button(p, 'Sky conditions').tap()
    await details(p).tap()
    await expect(quality(p)).toHaveAccessibleDescription(/Using Compact/)
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 568, height: 320 },
    ]) {
      await p.setViewportSize(viewport)
      await quality(p).scrollIntoViewIfNeeded()
      await expect(quality(p)).toBeInViewport({ ratio: 1 })
      await expect(quality(p)).toHaveValue('auto')
      expect(
        await p.locator('#sky-details').evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBeLessThanOrEqual(1)
    }
    await quality(p).selectOption('compact')
    await expect(quality(p)).toHaveValue('compact')
    expect(images).toHaveLength(1)
    expect(images[0]).toMatch(compact)
    await landscape(p).selectOption(valley)
    await expect(details(p)).toContainText(valleyVisible)
    expect(images).toHaveLength(2)
    expect(images[1]).toMatch(/mountain-valley-4096/)
  })
})
