import { test } from '../tools/release/browser'
import { verifyFragmentLimit, verifyThermalLayout } from './tools'

test('a genuine fragmentation limit offers a corrective edit and preserves the inspection time', async ({
  page,
}) => {
  await verifyFragmentLimit(page)
})

test.describe('Compact calculation layout', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  test('editing a real fragmentation limit preserves focus and the portrait sheet', async ({
    page,
  }) => {
    await verifyFragmentLimit(page)
  })
  for (const layout of ['portrait', 'landscape'] as const) {
    test(
      'Thermal failure and retry preserve focus and restore the ' + layout + ' layout',
      async ({ page }) => {
        await verifyThermalLayout(page, layout)
      },
    )
  }
})
