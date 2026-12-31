import { expect, test } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'

test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
test('the mounted app loads historical dust only when needed and keeps the selection through cloud changes', async ({
  page: p,
}) => {
  // This journey also compiles the cloud renderer on software WebGL.
  const firstCloudDraw = 120_000
  test.setTimeout(firstCloudDraw + 60_000)
  const workers: string[] = []
  p.on('worker', (w) => {
    if (w.url().includes('dustWorker')) workers.push(new URL(w.url()).pathname)
  })
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const card = p.getByRole('region', { name: 'Selected object' })
  await p.goto('./')
  await button('Pause').click()
  const origin = await p.getByLabel('Simulation UTC').getAttribute('datetime')
  expect(workers).toEqual([])
  await button('Find').click()
  await p.getByRole('searchbox').fill('Hale-Bopp')
  await button('Hale-Bopp').click()
  await expect(card).toContainText('Outside modeled dates')
  expect(workers).toEqual([])
  await button('Visit example').click()
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', /^1997-03-30T03:28:/)
  await button('Pause').click()
  await expect.poll(() => workers.length).toBe(1)
  expect(workers[0]).toMatch(/^\/Emberwane\/assets\/dustWorker-[\w-]+\.js$/)
  await p.keyboard.press('n')
  await p.getByRole('searchbox').fill('C/1995 O1')
  await p.getByRole('searchbox').press('Enter')
  await expect(card).toContainText('Hale-Bopp')
  await expect(card).not.toContainText('Preparing dust tail')
  await expect(card).not.toContainText('Dust tail unavailable')
  await card.getByRole('button', { name: 'Details' }).click()
  await expect(card).toContainText('Received coma')
  await scanAccessibility(p, 'Historical comet card')
  await button('Center Hale-Bopp').click()
  await button('Sky').click()
  await button('Environment').click()
  await p.getByRole('checkbox', { name: 'Clouds', exact: true }).check()
  await expect(p.getByLabel('Cloud preset', { exact: true })).toHaveValue('scattered', {
    timeout: firstCloudDraw,
  })
  await button('Close sky controls').click()
  await expect(card).toContainText('Hale-Bopp')
  await card.getByRole('button', { name: 'Details' }).click()
  await expect(card).toContainText('Head through clouds')
  await button('Leave visit').click()
  // Adding weather is an edit. Only discard the temporary example after
  // checking that it receives the same protection as other edited skies.
  await button('Leave without saving').click()
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', origin!)
  await expect(button('Play')).toBeVisible()
})
