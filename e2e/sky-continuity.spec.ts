import { test } from '../tools/release/browser'
import { verifyHiddenPerseid, verifyHiddenTrain } from './skyContinuity'

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' })

test('a tracked Perseid retains the same sky pixels across two hidden rotations', async ({
  page,
}) => {
  await verifyHiddenPerseid(page)
})

test('rotating a hidden Train keeps a deliberate camera turn and zoom', async ({ page }) => {
  await verifyHiddenTrain(page)
})
