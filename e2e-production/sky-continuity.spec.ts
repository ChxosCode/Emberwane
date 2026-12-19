import { test } from '../tools/release/browser'
import { verifyHiddenPerseid } from '../e2e/skyContinuity'

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' })

test('the packaged sky keeps the tracked Perseid visible through hidden rotation', async ({
  page,
}) => {
  await verifyHiddenPerseid(page)
})
