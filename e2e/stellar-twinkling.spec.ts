import { expect, test } from '../tools/release/browser'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

type StarDraw = { count: number; phase: number; gain: number }

test('Twinkling respects motion preferences, freezes on pause and stays smooth at 60×', async ({
  page,
}) => {
  const instant = Date.parse('2026-12-14T08:01:20.137Z')
  await page.clock.install({ time: new Date(instant - 1000) })
  await page.clock.pauseAt(new Date(instant))
  // Observe the uniforms actually submitted with the Hipparcos points.
  // The five planets and cached diffuse sky are independent draws.
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    const draw = proto.drawArrays
    const stars: StarDraw = { count: 0, phase: 0, gain: 0 }
    Object.assign(window, { stars })
    proto.drawArrays = function (...args) {
      if (args[0] === this.POINTS && args[2] === 8870) {
        const program = this.getParameter(this.CURRENT_PROGRAM)
        const read = (name: string) =>
          this.getUniform(program, this.getUniformLocation(program, name)!)
        stars.count++
        stars.phase = read('phaseTime')
        stars.gain = read('scintillation')
      }
      draw.apply(this, args)
    }
  })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const speed = page.getByLabel('Playback speed', { exact: true })
  const toggle = page.getByRole('checkbox', { name: 'Twinkling' })
  // Keep the open panel, its switches and all playback controls outside the crop.
  const sky = () => page.screenshot({ clip: { x: 540, y: 110, width: 640, height: 500 } })
  async function frame(elapsed = 50) {
    await page.clock.fastForward(elapsed)
    return page.evaluate(() => (window as Window & typeof globalThis & { stars: StarDraw }).stars)
  }
  function phase(utc: number, rate: number) {
    const period = 1024000 * Math.max(1, Math.abs(rate))
    return Math.fround((utc % period) / period)
  }

  await page.goto('/')
  await button('Pause').click()
  await button('Sky').click()
  await button('Meteors').click()
  await button('Show meteors').click()
  await expect(button('Show meteors')).toHaveAttribute('aria-pressed', 'false')
  for (const label of ['Back to Highlights', 'View all', 'Stars & planets', 'Sky display'])
    await button(label).click()
  await expect(toggle).not.toBeChecked()
  // Finish the survey upload before comparing the same pixels across redraws.
  await expect
    .poll(async () => {
      await frame(650)
      return page.getByLabel('Night sky', { exact: true }).getAttribute('data-milky-way')
    })
    .toBe('ready')
  expect((await frame()).gain).toBe(0)
  const steady = await sky()
  await toggle.check()
  const normal = await frame()
  expect(normal).toMatchObject({ gain: 1, phase: phase(instant, 1) })
  const twinkling = await sky()
  expect(twinkling.equals(steady)).toBe(false)
  expect(await frame(5000)).toEqual(normal)

  // With flights, markers and grass off, only the stellar layer requests
  // the paused redraw when playback speed changes.
  await speed.selectOption('60')
  const fast = await frame()
  expect(fast.phase).toBe(phase(instant, 60))
  expect(fast.gain).toBeGreaterThan(0)
  expect(fast.gain).toBeLessThan(1)
  await button('Forward 10 seconds').click()
  expect((await frame()).phase).toBe(phase(instant + 10000, 60))
  await button('Rewind 10 seconds').click()
  expect((await frame()).phase).toBe(fast.phase)
  await speed.selectOption('1')
  expect(await frame()).toMatchObject({ gain: 1, phase: normal.phase })
  expect((await sky()).equals(twinkling)).toBe(true)
  await toggle.uncheck()
  expect((await frame()).gain).toBe(0)
  expect((await sky()).equals(steady)).toBe(true)

  // At 60× the sky advances 15 seconds while scintillation advances by
  // just a quarter second, even with only one animation callback.
  await toggle.check()
  await speed.selectOption('60')
  await button('Play').click()
  const playing = await frame(250)
  expect(playing.phase).toBe(phase(instant + 15000, 60))
  expect(playing.gain).toBe(fast.gain)
  await button('Pause').click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    new Date(instant + 15000).toISOString(),
  )
})
