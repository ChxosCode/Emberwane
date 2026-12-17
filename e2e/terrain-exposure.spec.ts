import { expect, test } from '../tools/release/browser'
import { frames, profiles, scenes } from '../tools/visual/scenes'
import type { CaptureStage } from '../tools/visual/stage'

declare const window: Window & { baseline: CaptureStage }
const scene = scenes.find((s) => s.id === 'V07')!
const shots = frames(scene)
const clear = shots.find((s) => s.prairie)!
const hidden = shots.find((s) => !s.prairie)!

test('V11 and V12 change terrain without shifting the stars or the observation', async ({
  page,
}) => {
  const prairie = scenes.find((s) => s.id === 'V11')!
  const valley = scenes.find((s) => s.id === 'V12')!
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/tools/visual/index.html')
  await page.evaluate((s) => window.baseline.prepare(s), prairie)
  async function view(recipe: typeof prairie) {
    const meta = await page.evaluate((s) => window.baseline.show(s), frames(recipe)[0]!)
    // The center of the upper strip clears both masks at 72° vertical FOV.
    const stars = await page.screenshot({ clip: { x: 380, y: 0, width: 520, height: 120 } })
    const ground = await page.screenshot({ clip: { x: 380, y: 365, width: 520, height: 255 } })
    return { stars, ground, meta }
  }
  const a = await view(prairie),
    b = await view(valley)
  expect(a.meta.utcMs).toEqual(b.meta.utcMs)
  expect(a.meta.view).toEqual(b.meta.view)
  expect(a.meta.terrain).not.toBe(b.meta.terrain)
  expect(a.stars.equals(b.stars)).toBe(true)
  expect(a.ground.equals(b.ground)).toBe(false)
  const replay = await view(prairie)
  expect(replay.stars.equals(a.stars)).toBe(true)
  expect(replay.ground.equals(a.ground)).toBe(true)
  expect(await page.pageErrors()).toEqual([])
})

// A single check at the head misses the glow through neighboring openings.
// Compare the entire drawing buffer and repeat at the most sensitive DPR.
for (const [id, { width, height, dpr }] of Object.entries(profiles)) {
  test.describe('V07 ' + id, () => {
    test.use({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      hasTouch: id === 'portrait' || id === 'landscape',
    })
    test('terrain hides the entire direct image and preserves the open crossing', async ({
      page,
    }) => {
      await page.goto('/tools/visual/index.html')
      const settings = await page.evaluate((s) => window.baseline.prepare(s), scene)
      expect(settings.event?.id).toBe(scene.entry)
      async function render(shot: typeof clear, skyOnly = false) {
        const meta = await page.evaluate(
          ({ shot, skyOnly }) => window.baseline.show(shot, skyOnly),
          { shot, skyOnly },
        )
        expect(meta.utcMs).toBe(Date.parse(scene.epoch))
        expect(meta.direction?.blocked).toBe(!shot.prairie)
        expect([meta.width, meta.height]).toEqual([width * dpr, height * dpr])
        return page.screenshot()
      }
      const open = await render(clear)
      const obscured = await render(hidden)
      expect(open.equals(await render(clear))).toBe(true)
      expect(open.equals(await render(clear, true))).toBe(false)
      expect(obscured.equals(await render(hidden, true))).toBe(true)
      expect(await page.pageErrors()).toEqual([])
    })
  })
}
