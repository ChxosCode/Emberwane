import { test } from '../tools/release/browser'
import { phone, verifyFlightInsets } from '../e2e/safeArea'

test.use(phone)

test('the packaged Flight retains readable controls with a cutout and changing browser height', async ({
  page,
}) => {
  await verifyFlightInsets(page)
})
