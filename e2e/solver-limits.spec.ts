import { test } from '../tools/release/browser'
import { verifyFragmentLimit } from './tools'

test('a genuine fragmentation limit offers a corrective edit and preserves the inspection time', async ({
  page,
}) => {
  await verifyFragmentLimit(page)
})
