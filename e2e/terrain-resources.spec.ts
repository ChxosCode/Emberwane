import { observationTitle, setupTab } from './setupRoutes'
import { openSubject } from './observationRoutes'
import { readFileSync } from 'node:fs'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
import { landscapes, type LandscapeId } from '../src/landscapes/registry'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function click(page: Page, ...names: string[]) {
  for (const name of names) await button(page, name).click()
}

async function corruptFirstMask(page: Page, id: LandscapeId, opaque: boolean) {
  const data = await page.evaluate(
    ({ width, height, opaque }) => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      if (opaque) canvas.getContext('2d')!.fillRect(0, 0, width, height)
      return canvas.toDataURL().split(',')[1]!
    },
    { ...landscapes[id].mask, opaque },
  )
  let requests = 0
  await page.route('**/*' + id + '-mask*', (route) => {
    if (['image', 'fetch'].includes(route.request().resourceType()) && ++requests === 1) {
      allowFault(page, route.request().url())
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(data, 'base64') })
    }
    return route.continue()
  })
  return () => requests
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('a valid but truncated catalog and a plausible single-row substitution block startup until a fresh copy arrives', async ({
  page,
}) => {
  const catalog = readFileSync('src/assets/catalog-hyg41.csv', 'utf8')
  const samples = [
    catalog.split('\n').slice(0, 105).join('\n'),
    catalog.replace('0.0053,', '0.0063,'),
  ]
  let attempts = 0
  await page.route('**/*catalog-hyg41*', (route) => {
    if (route.request().resourceType() !== 'fetch') return route.continue()
    const body = samples[attempts++]
    if (body) allowFault(page, route.request().url())
    return body ? route.fulfill({ body, contentType: 'text/csv' }) : route.continue()
  })
  await page.goto('/')
  for (let i = 1; i <= 2; i++) {
    await expect.poll(() => attempts).toBe(i)
    await expect(page.getByRole('alert')).toContainText('Star catalog unavailable')
    await expect(button(page, 'Pause')).toHaveCount(0)
    await click(page, 'Retry')
  }
  await click(page, 'Pause')
  expect(attempts).toBe(3)
})

test('a live switch retries an opaque mask without changing the working terrain or Flight time', async ({
  page,
}) => {
  const requests = await corruptFirstMask(page, 'mountain-valley', true)
  await page.goto('/')
  await click(page, 'Pause', 'Explore', 'Compare landscapes')
  const cursor = page.getByLabel('Flight time', { exact: true })
  await expect(cursor).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC', { timeout: 15000 })
  await click(page, 'Mountain Valley')
  await expect(button(page, 'Retry landscape')).toBeVisible()
  await expect(button(page, 'Open Prairie')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('reference')).toHaveText('Seen')
  await click(page, 'Retry landscape')
  await expect(page.getByTestId('reference')).toHaveText('Obscured')
  await expect(cursor).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
  expect(requests()).toBe(2)
})

test('the direct demo defers its horizon and holds 10× playback through failure and retry', async ({
  page,
}) => {
  const requests = await corruptFirstMask(page, 'open-prairie', false)
  await page.goto('/?demo')
  await button(page, 'Pause').waitFor()
  expect(requests()).toBe(0)
  await page.getByLabel('Playback speed').selectOption('10')
  await observationTitle(page).click()
  await expect(page.getByRole('alert')).toContainText('Cannot read the horizon')
  const elapsed = page.getByLabel('Elapsed time')
  const before = await elapsed.textContent()
  await page.waitForTimeout(300)
  await expect(elapsed).toHaveText(before!)
  await click(page, 'Retry')
  await expect(button(page, 'Start observation')).toBeVisible()
  expect(requests()).toBe(2)
  await page.keyboard.press('Escape')
  await expect(elapsed).not.toHaveText(before!)
  await observationTitle(page).click()
  await click(page, 'Start observation')
  await expect(page.getByLabel('Simulation UTC')).toBeVisible()
  expect(requests()).toBe(2)
})

test('a partial canvas read is rejected and a transient read error retries the verified image', async ({
  page,
}) => {
  let requests = 0
  await page.route('**/*open-prairie-mask*', (route) => {
    if (['image', 'fetch'].includes(route.request().resourceType())) requests++
    return route.continue()
  })
  await page.addInitScript(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData
    let reads = 0
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      if (args[2] === 2048 && args[3] === 364) {
        reads++
        if (reads === 2) return new ImageData(2048, 364)
        if (reads === 5) throw new DOMException('Temporary canvas failure')
      }
      return Reflect.apply(read, this, args)
    }
  })
  await page.goto('/?demo')
  await click(page, 'Pause', 'Explore', 'Watch Perseids')
  await expect(page.getByRole('alert')).toContainText('Cannot read the horizon')
  await click(page, 'Retry')
  await expect.poll(() => requests).toBe(2)
  await expect(page.getByRole('alert')).toContainText('Cannot read the horizon')
  await click(page, 'Retry')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute('datetime', /^2026-08-13/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await click(page, 'Leave example')
  await expect(button(page, 'Play')).toBeVisible()
  expect(requests).toBe(2)
})

test('Stay here cancels deferred horizon preparation before an example can launch', async ({
  page,
}) => {
  await page.goto('/?demo')
  await click(page, 'Pause', 'Rewind 10 seconds', 'Forward 10 seconds')
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/*open-prairie-mask*', async (route) => {
    await wait
    await route.continue()
  })
  try {
    await click(page, 'Explore', 'Watch Geminids', 'Stay here')
  } finally {
    release()
  }
  await page.unrouteAll({ behavior: 'wait' })
  await expect(page.getByLabel('Elapsed time')).toHaveText('00:00:10')
  await expect(page.getByLabel('Simulation UTC')).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
})

test('a bad setup mask preserves the entire settings draft for a fresh retry', async ({ page }) => {
  const requests = await corruptFirstMask(page, 'mountain-valley', false)
  await page.goto('/')
  await click(page, 'Pause')
  await observationTitle(page).click()
  const start = page.getByLabel('Start time (UTC)')
  await start.fill('09:44:13')
  await setupTab(page, 'Sky & display')
  const landscape = page.getByRole('combobox', { name: 'Landscape', exact: true })
  await landscape.selectOption('mountain-valley')
  await click(page, 'Restart observation')
  await expect(page.getByRole('alert')).toContainText('The horizon could not be verified.')
  await expect(start).toHaveValue('09:44:13')
  await expect(landscape).toHaveValue('mountain-valley')
  await click(page, 'Retry landscape')
  await openSubject(page, 'Atmosphere')
  await expect(button(page, 'Sky conditions')).toContainText('Mountain Valley')
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-12-14T09:44:13.000Z',
  )
  expect(requests()).toBe(2)
})
