import { test, expect, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const alert = (page: Page) => page.locator('dialog[data-interruption] [role=alert]')

test.describe('graphics recovery on a high density canvas', () => {
  test.use({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 })
  test('three restorations, resize and panorama change preserve the study and reuse CPU assets', async ({
    page,
  }) => {
    test.setTimeout(60000)
    const assets: string[] = []
    page.on('request', (request) => {
      if (
        request.resourceType() === 'fetch' &&
        /catalog-hyg41|milky-way|open-prairie-/.test(request.url())
      )
        assets.push(request.url())
    })
    await page.goto('/')
    for (const name of ['Pause', 'Explore', 'Compare landscapes']) await button(page, name).click()
    const canvas = page.locator('canvas[data-milky-way]')
    await expect(canvas).toHaveAttribute('data-milky-way', 'ready')
    const time = page.getByLabel('Flight time', { exact: true })
    await expect(time).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
    const original = assets.slice()
    await canvas.evaluate((element) => element.setAttribute('data-same-canvas', 'yes'))
    for (let cycle = 0; cycle < 3; cycle++) {
      await canvas.evaluate((element: HTMLCanvasElement) => {
        const ext = element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
        window.addEventListener('restore-test', () => ext.restoreContext(), { once: true })
        ext.loseContext()
      })
      await expect(alert(page)).toContainText('Graphics interrupted')
      await page.evaluate(() => window.dispatchEvent(new Event('restore-test')))
      await expect(page.locator('dialog[data-interruption]')).toBeHidden()
      await expect(canvas).toHaveAttribute('data-same-canvas', 'yes')
      await expect(canvas).toHaveAttribute('data-milky-way', 'ready')
      await expect(canvas).toHaveAttribute('width', '1600')
      await expect(time).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
    }
    expect(assets).toEqual(original)
    await page.setViewportSize({ width: 1152, height: 720 })
    await expect(canvas).toHaveAttribute('width', '2304')
    await button(page, 'Mountain Valley').click()
    await expect(page.getByTestId('reference')).toHaveText('Obscured')
    await expect(time).toHaveAttribute('aria-valuetext', '08:03:48.871 UTC')
  })
})

test('failed uploads and successful replacements retain just the active panorama', async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.addInitScript(() => {
    const bitmaps = new Set<ImageBitmap>()
    const textures = new Set<WebGLTexture>()
    const decode = window.createImageBitmap.bind(window)
    const close = ImageBitmap.prototype.close
    window.createImageBitmap = new Proxy(decode, {
      async apply(fn, receiver, args) {
        const bitmap: ImageBitmap = await Reflect.apply(fn, receiver, args)
        if (bitmap.width >= 4096) bitmaps.add(bitmap)
        return bitmap
      },
    })
    ImageBitmap.prototype.close = function () {
      bitmaps.delete(this)
      close.call(this)
    }
    let reject = false
    const gl = WebGL2RenderingContext.prototype
    const storage = gl.texStorage2D
    const release = gl.deleteTexture
    gl.texStorage2D = function (...args) {
      storage.apply(this, args)
      if (args[2] !== this.RGBA8 || args[3] < 4096 || args[1] === 1) return
      textures.add(this.getParameter(this.TEXTURE_BINDING_2D))
      if (reject) {
        reject = false
        const get = this.getError
        this.getError = () => {
          this.getError = get
          return this.INVALID_OPERATION
        }
      }
    }
    gl.deleteTexture = function (texture) {
      if (texture) textures.delete(texture)
      release.call(this, texture)
    }
    window.addEventListener('reject-upload', () => {
      reject = true
    })
    window.addEventListener('sample-retention', () => {
      document.body.dataset.retained = bitmaps.size + ',' + textures.size
    })
  })
  const retained = async () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event('sample-retention'))
      return document.body.dataset.retained
    })
  await page.goto('/')
  for (const name of ['Pause', 'Explore', 'Compare landscapes']) await button(page, name).click()
  const reading = page.getByTestId('reference')
  await expect(reading).toHaveText('Seen', { timeout: 15000 })
  expect(await retained()).toBe('1,1')
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.evaluate(() => window.dispatchEvent(new Event('reject-upload')))
    await button(page, 'Mountain Valley').click()
    await expect(button(page, 'Retry landscape')).toBeVisible()
    await expect(reading).toHaveText('Seen')
    expect(await retained()).toBe('1,1')
    await button(page, 'Retry landscape').click()
    await expect(reading).toHaveText('Obscured')
    expect(await retained()).toBe('1,1')
    await button(page, 'Open Prairie').click()
    await expect(reading).toHaveText('Seen')
    expect(await retained()).toBe('1,1')
  }
})
test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('a graphics limit below Compact stops before any astronomy downloads', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (
      ['image', 'fetch'].includes(r.resourceType()) &&
      /open-prairie-|catalog-hyg41|milky-way/.test(r.url())
    )
      requests.push(r.url())
  })
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const get = gl.getParameter
    gl.getParameter = function (key) {
      return key === this.MAX_TEXTURE_SIZE ? 2048 : get.call(this, key)
    }
  })
  await page.goto('/')
  await expect(alert(page)).toContainText('4,096')
  expect(requests).toEqual([])
})

test('the device viewport and render target constrain each axis on resize', async ({ page }) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    const get = gl.getParameter
    gl.getParameter = function (key) {
      return key === this.MAX_VIEWPORT_DIMS ? new Int32Array([1200, 1000]) : get.call(this, key)
    }
  })
  await page.setViewportSize({ width: 1600, height: 800 })
  await page.goto('/')
  await button(page, 'Pause').click()
  const size = () =>
    page
      .locator('canvas')
      .first()
      .evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height])
  await expect.poll(size).toEqual([1200, 600])
  await page.setViewportSize({ width: 600, height: 1200 })
  await expect.poll(size).toEqual([500, 1000])
})

test('context loss while loading the first catalog can recover before the opening frame', async ({
  page,
}) => {
  let first = true
  await page.route('**/*catalog-hyg41*', async (route) => {
    if (first && route.request().resourceType() === 'fetch') {
      first = false
      await page.evaluate(() => {
        const gl = document.querySelector('canvas')!.getContext('webgl2')!
        const ext = gl.getExtension('WEBGL_lose_context')!
        window.addEventListener('restore-test', () => ext.restoreContext(), { once: true })
        ext.loseContext()
      })
    }
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await expect(alert(page)).toContainText('Graphics interrupted')
  await expect(button(page, 'Pause')).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('restore-test')))
  await button(page, 'Pause').click()
  await expect(alert(page)).toBeHidden()
})

for (const fault of ['shader', 'framebuffer', 'compact'] as const) {
  test('reports and rebuilds a failed ' + fault + ' without a page reload', async ({ page }) => {
    await page.addInitScript((fault) => {
      const api = WebGL2RenderingContext.prototype
      if (fault === 'shader') {
        const source = api.shaderSource
        api.shaderSource = function (shader, code) {
          api.shaderSource = source
          source.call(this, shader, code + '\ninvalid_shader_token')
        }
      } else if (fault === 'framebuffer') {
        const status = api.checkFramebufferStatus
        api.checkFramebufferStatus = function () {
          api.checkFramebufferStatus = status
          return this.FRAMEBUFFER_INCOMPLETE_ATTACHMENT
        }
      } else {
        const storage = api.texStorage2D
        api.texStorage2D = function (...args) {
          storage.apply(this, args)
          if (args[3] === 4096 && args[4] === 819) {
            api.texStorage2D = storage
            const get = this.getError
            this.getError = () => {
              this.getError = get
              return this.OUT_OF_MEMORY
            }
          }
        }
      }
    }, fault)
    await page.setViewportSize({ width: 500, height: 650 })
    await page.goto('/')
    await expect(alert(page)).toContainText(fault === 'shader' ? 'shader' : 'graphics memory')
    await button(page, 'Retry').click()
    await button(page, 'Pause').click()
    await expect(alert(page)).toBeHidden()
  })
}
