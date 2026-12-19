import { test } from '../tools/release/browser'
import { tablet, verifyTabletExperiment } from '../e2e/keyboardViewport'

test.use(tablet)
test('the packaged Flight keeps the tablet keyboard clear of correction and playback', async ({
  page,
}) => {
  await verifyTabletExperiment(page)
})
