import { seekUtc } from './observationRoutes'
import { openObservationSettings } from './setupRoutes'
import { allowFault, test, expect, type Page } from '../tools/release/browser'
import { defaultLandscape, landscapes } from '../src/landscapes/registry'
import { openTool } from './tools'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const graphics = (page: Page) => page.locator('dialog[data-interruption]')
const click = async (p: Page, ...names: string[]) => {
  for (const name of names) await button(p, name).click()
}
async function enter(p: Page, url = '/') {
  await p.goto(url)
  await expect(p).toHaveTitle(/Emberwane/)
  await button(p, 'Pause').click()
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
})

test('Open Sky keeps an unobstructed, level horizon through daylight and darkness', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await enter(page)
  await click(page, 'Camera')
  const tilt = page.getByRole('spinbutton', { name: 'Altitude', exact: true })
  await tilt.fill('0')
  await tilt.press('Enter')
  await button(page, 'Close camera').click()
  await expect(page.getByTestId('altitude')).toHaveText('0°')
  const capture = async (iso: string) => {
    await seekUtc(page, iso)
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    )
    const data = await page.screenshot({
      clip: { x: 536, y: 398, width: 208, height: 192 },
      scale: 'css',
    })
    return page.evaluate(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(image.width, image.height)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      image.close()
      // The first two rows see the atmosphere. Everything below them
      // faces Earth, with a subtle falloff and no panorama or light leaks.
      return [0, 2, 26, 190].map((y) =>
        Array.from(ctx.getImageData(0, y, canvas.width, 1).data).filter((_, i) => i % 4 !== 3),
      )
    }, data.toString('base64'))
  }
  const night = await capture('2026-12-14T08:01:20.000Z')
  const day = await capture('2026-12-14T18:01:20.000Z')
  expect(Math.min(...day[0]!)).toBeGreaterThan(64)
  expect(day[0]).not.toEqual(night[0])
  expect(day.slice(1)).toEqual(night.slice(1))
  expect(Math.max(...day[1]!)).toBeLessThan(50)
  expect(Math.min(...day[1]!)).toBeGreaterThan(Math.max(...day[2]!))
  expect(Math.min(...day[2]!)).toBeGreaterThan(Math.max(...day[3]!))
})

test('reports a broken catalog and retries in place', async ({ page }) => {
  let broken = true
  await page.route('**/*catalog-hyg41*', (route) => {
    if (broken && ['fetch', 'image'].includes(route.request().resourceType())) {
      allowFault(page, route.request().url())
      return route.fulfill({ status: 200, body: 'invalid file' })
    }
    return route.continue()
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Star catalog unavailable')
  await expect(button(page, 'Pause')).toHaveCount(0)
  broken = false
  await button(page, 'Retry').click()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(graphics(page)).toBeHidden()
})
for (const kind of ['mask', 'panorama'] as const) {
  test('Open Sky skips the ' + kind + ' and a failed guide retries in place', async ({ page }) => {
    let requests = 0
    const pattern = kind === 'mask' ? '-mask' : '-*.webp'
    await page.route(`**/*${defaultLandscape}${pattern}*`, (route) => {
      if (['image', 'fetch'].includes(route.request().resourceType()) && ++requests === 1) {
        allowFault(page, route.request().url())
        return route.fulfill({ status: 200, body: 'invalid file' })
      }
      return route.continue()
    })
    await enter(page)
    expect(requests).toBe(0)
    await click(page, 'Explore', 'Watch Geminids')
    const transition = page.getByRole('dialog', { name: 'Landscape change' })
    await expect(transition).toContainText('Could not load Open Prairie')
    await expect(transition).toContainText(
      'Your previous landscape and observation are still available.',
    )
    await button(page, 'Retry landscape').click()
    await expect(transition).toBeHidden()
    await expect(button(page, 'Pause')).toBeVisible()
    expect(requests).toBe(2)
  })
}
for (const alpha of ['transparent', 'opaque'] as const) {
  test('retry replaces a correctly sized but ' + alpha + ' guided mask', async ({ page }) => {
    const { width, height } = landscapes[defaultLandscape].mask
    const png = await page.evaluate(
      ({ width, height, alpha }) => {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        if (alpha === 'opaque') canvas.getContext('2d')!.fillRect(0, 0, width, height)
        return canvas.toDataURL().split(',')[1]!
      },
      { width, height, alpha },
    )
    let requests = 0
    await page.route(`**/*${defaultLandscape}-mask*`, (route) => {
      if (['image', 'fetch'].includes(route.request().resourceType()) && ++requests === 1) {
        allowFault(page, route.request().url())
        return route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') })
      }
      return route.continue()
    })
    await enter(page)
    expect(requests).toBe(0)
    await click(page, 'Explore', 'Watch Geminids')
    await expect(page.getByRole('alert')).toContainText('The horizon could not be verified.')
    await button(page, 'Retry landscape').click()
    await expect(button(page, 'Pause')).toBeVisible()
    expect(requests).toBe(2)
    await expect(graphics(page)).toBeHidden()
  })
}

test('holds the starting clock until the first frame and reports WebGL support separately', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    let unavailable = true
    HTMLCanvasElement.prototype.getContext = new Proxy(get, {
      apply(fn, canvas, args) {
        if (unavailable && args[0] === 'webgl2') {
          unavailable = false
          return null
        }
        return Reflect.apply(fn, canvas, args)
      },
    })
  })
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/*catalog-hyg41*', async (route) => {
    if (route.request().resourceType() === 'fetch') await delayed
    await route.continue()
  })
  const heavy: string[] = []
  page.on('request', (request) => {
    if (
      ['fetch', 'image'].includes(request.resourceType()) &&
      /catalog-hyg41|open-prairie-|milky-way/.test(request.url())
    )
      heavy.push(request.url())
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('alert')).toContainText('WebGL 2 unavailable')
  expect(heavy).toEqual([])
  const firstTime = page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const observer = new MutationObserver(() => {
          const time = document.querySelector('time[aria-label="Simulation UTC"]')
          if (!time) return
          observer.disconnect()
          resolve(time.getAttribute('datetime'))
        })
        observer.observe(document.body, { childList: true, subtree: true })
      }),
  )
  await button(page, 'Retry').click()
  await expect(page.getByRole('status')).toContainText('Loading stars')
  release()
  await expect(button(page, 'Pause')).toBeVisible()
  expect(await firstTime).toBe('2026-12-14T08:01:20.000Z')
})

test('terrain failure preserves the demo and permits retrying setup', async ({ page }) => {
  await page.addInitScript(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData
    let failures = 2
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      if (failures-- > 0) {
        throw new DOMException('Mask test')
      }
      return Reflect.apply(read, this, args)
    }
  })
  await enter(page, '/?demo')
  await click(page, 'Rewind 10 seconds', 'Forward 10 seconds')
  await openObservationSettings(page)
  await expect(page.getByRole('alert')).toContainText('Cannot read the horizon')
  await click(page, 'Stay here')
  await expect(page.getByLabel('Elapsed time')).toHaveText('00:00:10')
  await openObservationSettings(page)
  await click(page, 'Retry', 'Start observation')
  await expect(page.getByLabel('Simulation UTC')).toBeVisible()
})

test('workspace load failure is actionable and keeps the selected event', async ({ page }) => {
  let broken = true
  await page.route('**/*FlightInspector*', (route) => {
    if (broken && route.request().resourceType() === 'script') {
      allowFault(page, route.request().url())
      return route.abort()
    }
    return route.continue()
  })
  await enter(page)
  await click(page, 'Explore', 'Inspect a Geminid')
  await expect(graphics(page)).toContainText('Could not open Flight')
  broken = false
  await graphics(page).getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByLabel('Flight time')).toHaveAttribute(
    'aria-valuetext',
    '08:01:27.711 UTC',
    { timeout: 15000 },
  )
  await expect(graphics(page)).toBeHidden()
})

test('fullscreen denial keeps the actual browser state and accessible label', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Denied'))
  })
  await enter(page)
  await click(page, 'Fullscreen')
  await expect(page.getByText(/Fullscreen unavailable/)).toBeVisible()
  await expect(button(page, 'Fullscreen')).toBeVisible()
})

async function visibility(p: Page, hidden: boolean) {
  await p.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}
async function lose(p: Page) {
  const available = await p.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (!extension) return false
    window.addEventListener('test-restore', () => extension.restoreContext(), { once: true })
    extension.loseContext()
    return true
  })
  expect(available).toBe(true)
  await expect(graphics(p)).toContainText('Graphics interrupted')
}
async function restore(p: Page) {
  await p.evaluate(() => {
    window.dispatchEvent(new Event('test-restore'))
  })
  await expect(graphics(p)).toBeHidden()
}

test('paused Flight and Recovery keep edits, time and focus across graphics loss', async ({
  page: p,
}) => {
  await enter(p)
  await click(p, 'Explore', 'Inspect a Geminid')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  await openTool(p, 'Edit experiment')
  const mass = p.getByLabel('Mass', { exact: true })
  await mass.fill('212')
  await lose(p)
  await restore(p)
  await expect(mass).toBeFocused()
  await expect(mass).toHaveValue('212')
  await expect(p.getByText(/Unapplied edits/)).toBeVisible()
  await mass.press('Escape')
  await click(p, 'Close panel')
  await expect(p.getByLabel('Flight time')).toHaveAttribute('aria-valuetext', '08:01:27.711 UTC')
  await p.keyboard.press('o')
  await click(p, 'Observer B', '+5s')
  await lose(p)
  await restore(p)
  await expect(button(p, 'Observer B')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('recovery-age')).toHaveText('+5.000 s')
  await expect(button(p, 'Play recovery')).toBeVisible()
})

test('the running clock waits for both graphics and tab visibility, even with a hidden HUD', async ({
  page: p,
}) => {
  await enter(p)
  await p.getByLabel('Playback speed').selectOption('10')
  await click(p, 'Play')
  const elapsed = p.getByLabel('Simulation UTC')
  await expect(elapsed).not.toContainText('08:01:20')
  await visibility(p, true)
  const time = await elapsed.textContent()
  await p.waitForTimeout(300)
  await expect(elapsed).toHaveText(time!)
  await visibility(p, false)
  await expect(elapsed).not.toHaveText(time!)
  await click(p, 'Hide controls')
  await lose(p)
  const interrupted = await elapsed.textContent()
  await visibility(p, true)
  await p.waitForTimeout(300)
  await expect(elapsed).toHaveText(interrupted!)
  await visibility(p, false)
  await p.waitForTimeout(300)
  await expect(elapsed).toHaveText(interrupted!)
  await restore(p)
  await expect(elapsed).not.toHaveText(interrupted!)
  await p.keyboard.press('Escape')
  await click(p, 'Pause')
  await expect(button(p, 'Play')).toBeVisible()
  // The transport changes immediately. Read the clock after its scheduled
  // final draw, which can cross a displayed second at 10× playback.
  await p.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())))
  const paused = await elapsed.textContent()
  await visibility(p, true)
  await visibility(p, false)
  await p.waitForTimeout(300)
  await expect(elapsed).toHaveText(paused!)
  await expect(button(p, 'Play')).toBeVisible()
})

test('a failed frame can rebuild only the graphics and keep the paused clock', async ({
  page: p,
}) => {
  await enter(p, '/?demo')
  await click(p, 'Rewind 10 seconds', 'Forward 10 seconds')
  await button(p, 'Hide controls').press('Enter')
  await p.evaluate(() => {
    // Arm the failure in the turn's input task. A pending frame from the
    // time jump can otherwise open the interruption dialog before ArrowLeft.
    window.addEventListener(
      'keydown',
      () => {
        const proto = WebGL2RenderingContext.prototype
        const draw = proto.drawElements
        proto.drawElements = function (...args) {
          proto.drawElements = draw
          throw new Error('Injected draw failure ' + args[0])
        }
      },
      { once: true, capture: true },
    )
  })
  await p.keyboard.press('ArrowLeft')
  await expect(p.getByRole('alert')).toContainText('The sky could not be drawn')
  await expect(graphics(p)).toContainText('discards all experiments')
  // A later draw error should be recoverable using the committed landscape.
  await p.route(`**/*${defaultLandscape}*`, (route) => route.abort())
  await click(p, 'Retry')
  await expect(graphics(p)).toBeHidden()
  await expect(p.locator('canvas')).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(button(p, 'Show controls')).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(button(p, 'Hide controls')).toBeFocused()
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.getByLabel('Elapsed time')).toHaveText('00:00:10')
  await expect(p.getByTestId('azimuth')).toHaveText('355°')
})

test('a canceled workspace download cannot open over the previous sky', async ({ page: p }) => {
  let release!: () => void
  const deferred = new Promise<void>((resume) => {
    release = resume
  })
  await p.route('**/*FlightInspector*', async (route) => {
    if (route.request().resourceType() === 'script') await deferred
    await route.continue()
  })
  await enter(p)
  await openObservationSettings(p)
  await click(p, 'Restart observation', 'Geminids activity', 'Inspect flight')
  await expect(graphics(p)).toContainText('Opening Flight')
  await graphics(p).getByRole('button', { name: 'Back to observation' }).click()
  const downloaded = p.waitForResponse(
    (r) => r.url().includes('FlightInspector') && r.request().resourceType() === 'script',
  )
  release()
  await downloaded
  await expect(button(p, 'Inspect flight')).toBeVisible()
  await expect(p.getByLabel('Flight time')).toHaveCount(0)
})
