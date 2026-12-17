// Measure the visible catalog submission rate, not just scheduled animation frames.
// Use a running production preview. Optional DPR=1 or DPR=2, then a URL argument.
import { chromium, expect } from '@playwright/test'

const url = process.argv[2] ?? 'http://localhost:4173/'
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: Number(process.env.DPR ?? 2),
  })
  const click = async (...names) => {
    for (const name of names) await p.getByRole('button', { name, exact: true }).click()
  }
  await p.goto(url)
  await click('Pause', 'Rewind 10 seconds')
  await expect(p.locator('canvas[aria-label="Night sky"]')).toHaveAttribute(
    'data-milky-way',
    'ready',
  )
  const device = await p.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const draw = gl.drawArrays.bind(gl),
      elements = gl.drawElements.bind(gl),
      instances = gl.drawElementsInstanced.bind(gl),
      bind = gl.useProgram.bind(gl)
    const shaders = new WeakMap()
    let shader
    const probe = (window.skyBench = { stars: 0, planets: 0, sky: 0, guides: 0 })
    gl.useProgram = (program) => {
      if (program && !shaders.has(program))
        shaders.set(program, {
          sky: !!gl.getUniformLocation(program, 'worldToGalactic'),
          guides: !!gl.getUniformLocation(program, 'guideAlpha'),
        })
      shader = shaders.get(program)
      bind(program)
    }
    gl.drawArrays = (type, start, count) => {
      if (type === gl.POINTS && count === 8870) probe.stars++
      if (type === gl.POINTS && count === 5) probe.planets++
      draw(type, start, count)
    }
    gl.drawElements = (...args) => {
      if (shader?.sky) probe.sky++
      elements(...args)
    }
    gl.drawElementsInstanced = (...args) => {
      if (shader?.guides) probe.guides++
      instances(...args)
    }
    return [
      gl.drawingBufferWidth,
      gl.drawingBufferHeight,
      gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    ]
  })
  console.log(browser.version(), ...device)
  const rows = []
  async function measure(mode, pan = false, frames = 120) {
    const reading = await p.evaluate(
      async ({ pan, frames }) => {
        const frame = () => new Promise(requestAnimationFrame)
        const move = async (i) => {
          if (pan)
            window.dispatchEvent(
              new KeyboardEvent('keydown', { key: i % 2 ? 'ArrowLeft' : 'ArrowRight' }),
            )
          await Promise.resolve()
          await frame()
        }
        for (let i = 0; i < 12; i++) await move(i)
        const counts = window.skyBench
        counts.sky = counts.stars = counts.planets = counts.guides = 0
        const start = performance.now()
        let before = start
        const intervals = []
        for (let i = 0; i < frames; i++) {
          await move(i)
          const now = performance.now()
          intervals.push(now - before)
          before = now
        }
        return {
          catalogDraws: counts.stars,
          planetDraws: counts.planets,
          skyDraws: counts.sky,
          guideDraws: counts.guides,
          fps: +((1000 * counts.stars) / (before - start)).toFixed(1),
          p95ms: +intervals.sort((a, b) => a - b)[Math.ceil(0.95 * frames) - 1].toFixed(1),
        }
      },
      { pan, frames },
    )
    if (mode.startsWith('Paused') ? reading.catalogDraws !== 0 : !reading.catalogDraws)
      throw Error('Unexpected catalog draws: ' + mode)
    expect(reading.planetDraws).toBe(reading.catalogDraws)
    expect(reading.guideDraws).toBe(mode.startsWith('Guides') ? reading.catalogDraws : 0)
    rows.push({ mode, ...reading })
  }
  await measure('Paused', false, 20)
  await click('Play')
  await measure('Opening', false, 480)
  await click('Explore', 'Explore the night sky')
  await expect(p.getByRole('button', { name: 'Explore' })).toContainText('Sky map')
  await measure('Sky only')
  await p.getByRole('button', { name: /14 Dec 2026/ }).click()
  await click('Observing conditions')
  await p.getByRole('combobox', { name: 'Sky appearance' }).selectOption('detailed')
  await click('Done')
  await measure('Detailed')
  await measure('Panning', true)
  await click('Explore', 'View the Milky Way')
  await expect(p.getByRole('button', { name: /14 Jul 2026/ })).toBeVisible()
  await expect(p.getByRole('status').filter({ hasText: /Illustrative Milky Way/ })).toHaveCount(0)
  await measure('Galactic center')
  await measure('Galactic pan', true)
  // Same Chile view with all 88 figures in the projection set and each
  // astronomical label category enabled. No selected target or overlays.
  async function toggleGuides(visible) {
    const date = p.getByRole('button', { name: /14 Jul 2026/ })
    await date.click()
    const guides = p.getByRole('button', { name: 'Sky guides', exact: true })
    if ((await guides.getAttribute('aria-expanded')) !== 'true') await guides.click()
    const figures = p.getByRole('group', { name: 'Constellation figures' })
    await figures.getByRole('button', { name: visible ? 'All' : 'Off', exact: true }).click()
    for (const name of ['Constellation names', 'Bright star names', 'Planet names'])
      await p.getByRole('checkbox', { name, exact: true }).setChecked(visible)
    await date.click()
  }
  await toggleGuides(true)
  await expect(p.getByTestId('celestial-label').first()).toBeVisible()
  await measure('Guides')
  await measure('Guides pan', true)
  await click('Pause')
  await measure('Paused guides', false, 20)
  await toggleGuides(false)
  await click('Explore', 'Moonlit Geminids')
  await p.getByRole('button', { name: /14 Dec 2024/ }).click()
  await click('Observing conditions', 'Center Moon')
  await expect(
    p.getByRole('status').filter({ hasText: /Loading lunar surface|Lunar surface unavailable/ }),
  ).toHaveCount(0)
  await p.getByLabel('Field of view', { exact: true }).press('Home')
  await click('Done')
  await measure('Moon 2°')
  await measure('Moon pan 2°', true)
  await click('Pause')
  await measure('Paused', false, 20)
  console.table(rows)
  expect(await p.pageErrors()).toEqual([])
} finally {
  await browser.close()
}
