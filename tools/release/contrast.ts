import type { Page } from './browser'

// Sample composited backgrounds, including the glass gradient. Mask only
// glyphs so antialiasing and shadows cannot inflate the measured contrast.
export async function measure(page: Page, selectors: string[]) {
  const png = await page.screenshot({
    scale: 'css',
    style: `
      canvas { visibility: hidden !important }
      main { background: white !important }
      * { -webkit-text-fill-color: transparent !important; text-shadow: none !important }
    `,
  })
  return page.evaluate(
    async ({ data, selectors }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', {
        willReadFrequently: true,
      })!
      ctx.drawImage(image, 0, 0)
      image.close()
      function luminance(x: number, y: number) {
        const pixel = ctx.getImageData(x, y, 1, 1).data
        function linear(channel: number) {
          const value = channel / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * linear(pixel[0]!) + 0.7152 * linear(pixel[1]!) + 0.0722 * linear(pixel[2]!)
      }
      function ratio(a: number, b: number) {
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      }
      const readings = selectors.flatMap((selector) => {
        const elements = [...document.querySelectorAll(selector)]
        if (!elements.length) throw new Error('Missing label ' + selector)
        return elements.map((el) => {
          const box = el.getBoundingClientRect()
          if (
            !box.width ||
            !box.height ||
            box.x < 0 ||
            box.y < 0 ||
            box.right > ctx.canvas.width ||
            box.bottom > ctx.canvas.height
          )
            throw new Error('Label outside screenshot ' + selector)
          const background = luminance(box.x + box.width / 2, box.y + box.height / 2)
          ctx.fillStyle = getComputedStyle(el).color
          ctx.fillRect(0, 0, 1, 1)
          return { selector, ratio: ratio(background, luminance(0, 0)) }
        })
      })
      // The default FOV knob is near two thirds. Check both sides of the scale.
      const slider = document.querySelector('.fov input')?.getBoundingClientRect()
      if (!slider?.width) return { readings, tracks: [] }
      const y = slider.y + slider.height / 2
      const tracks = [0.15, 0.92].map((fraction) => {
        const x = slider.left + slider.width * fraction
        return ratio(luminance(x, y), luminance(x, y + 10))
      })
      return { readings, tracks }
    },
    { data: png.toString('base64'), selectors },
  )
}
