import { expect, test, type Page } from '../tools/release/browser'
import { winterSky } from '../src/observer/winterSky'
import { createScenario } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'
import { defaultClouds } from '../src/simulation/clouds/config'
import { cloudBrowser } from './fixtures/cloudWeather'
import { waitForSurvey } from './tools'

cloudBrowser()
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const clock = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const sequence = (p: Page) => p.getByRole('group', { name: 'Event sequence' })
const samples = (p: Page) => sequence(p).locator('.event-frame img')

// The real viewer imports a paused sky just before the brightest crossing.
// Keep the normal render path, exposure, weather and worker preparation.
async function openWinter(p: Page, cloudy: boolean) {
  const winter = winterSky()
  const result = createScenario({
    sky: winter.sky,
    presentation: { ...winter.presentation, twinkling: false, grassMotion: false },
    opening: { ...winter.opening, autoplay: false, time: { kind: 'relative', offsetMs: 19000 } },
    aurora: winter.aurora!,
    meteors: winter.meteors!,
    ...(cloudy && { clouds: { ...defaultClouds('sparse'), enabled: true } }),
  })
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  await p.goto('/')
  await button(p, 'Pause').click()
  await waitForSurvey(p)
  await button(p, 'Explore').click()
  await button(p, 'My scenarios').click()
  const chooser = p.waitForEvent('filechooser')
  await button(p, 'Open scenario file').click()
  await (
    await chooser
  ).setFiles({
    name: 'winter.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(reviewSavedSky('Winter', result.scenario))),
  })
  await button(p, 'Open sky').click()
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 30000 })
  await expect(clock(p)).toHaveAttribute('datetime', '2026-12-14T08:01:39.000Z')
  await expect(button(p, 'Play')).toBeVisible()
}
async function view(p: Page) {
  return {
    utc: await clock(p).getAttribute('datetime'),
    az: await p.getByTestId('azimuth').innerText(),
    alt: await p.getByTestId('altitude').innerText(),
    fov: await p.getByLabel('Field of view', { exact: true }).inputValue(),
  }
}
// Keep overlays in layout, preserving the actual projection and intersections.
// Compare the entire visible canvas at native resolution, excluding UI pixels.
async function pixels(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  return p.screenshot({
    style: 'main > :not(canvas), dialog[open], dialog[open]::backdrop { opacity: 0 !important }',
  })
}

for (const cloudy of [false, true]) {
  test(
    'thumbnail draws preserve the held ' +
      (cloudy ? 'cloudy rehearsal' : 'observation') +
      ' and exact replay pixels',
    async ({ page: p }) => {
      test.slow()
      await openWinter(p, cloudy)
      const original = await view(p)
      const observation = await pixels(p)
      // Let IntersectionObserver request real tiles only after the cold capture.
      const offscreen = await p.addStyleTag({ content: '.event-frame { display:none !important }' })
      await button(p, 'Scenario overview').click()
      await expect(sequence(p)).toBeVisible()
      const slider = p.getByRole('slider', { name: 'Preview position' })
      const frame = p.getByRole('group', { name: 'Preview sky' })
      if (cloudy) {
        await button(p, 'Preview').click()
        await expect(button(p, 'Play preview')).toBeEnabled({ timeout: 30000 })
        await sequence(p)
          .getByRole('button', { name: /^Go to Last light/ })
          .click()
        await expect(slider).not.toHaveValue('0')
        await frame.press('ArrowRight')
      }
      const cursor = cloudy ? await slider.inputValue() : null
      const camera = cloudy ? await frame.textContent() : null
      const cold = await pixels(p)
      await expect(samples(p)).toHaveCount(0)
      await offscreen.evaluate((el) => {
        el.parentNode?.removeChild(el)
      })
      await expect(samples(p)).toHaveCount(3, { timeout: 20000 })
      await samples(p).evaluateAll((nodes) =>
        Promise.all(nodes.map((n) => (n as HTMLImageElement).decode())),
      )
      expect((await pixels(p)).equals(cold)).toBe(true)
      if (cloudy) {
        await expect(slider).toHaveValue(cursor!)
        expect(await frame.textContent()).toBe(camera)
        await slider.press('End')
        await expect(slider).not.toHaveValue(cursor!)
        expect((await pixels(p)).equals(cold)).toBe(false)
        await sequence(p)
          .getByRole('button', { name: /^Go to Last light/ })
          .click()
        await expect(slider).toHaveValue(cursor!)
        expect((await pixels(p)).equals(cold)).toBe(true)
        await button(p, 'Cancel').click()
      }
      await button(p, 'Close scenario').click()
      await expect(button(p, 'Play')).toBeVisible()
      expect(await view(p)).toEqual(original)
      expect((await pixels(p)).equals(observation)).toBe(true)
    },
  )
}
