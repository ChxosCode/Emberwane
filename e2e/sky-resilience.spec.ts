import { openObservationSettings, setupTab } from './setupRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { openActivity } from './observationRoutes'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function open(page: Page, thermal = false) {
  await page.goto('/?demo')
  await button(page, 'Pause').click()
  await openObservationSettings(page)
  await setupTab(page, 'Meteors')
  if (thermal) await page.getByLabel('Sky model').selectOption('thermal')
  await button(page, 'Start observation').click()
  if (!thermal) await openActivity(page)
}

type JobKind = 'report' | 'local' | 'exposure'
async function interrupt(page: Page, kind: JobKind, nth = 1, stall = false) {
  await page.addInitScript(
    ({ kind, nth, stall }) => {
      let count = 0
      Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
        apply(send, worker: Worker, args) {
          const { id, job } = args[0]
          if (job?.kind === kind && ++count === nth) {
            if (!stall)
              setTimeout(
                () =>
                  worker.dispatchEvent(
                    new MessageEvent('message', {
                      data: { id, error: 'Injected failure' },
                    }),
                  ),
                0,
              )
            return
          }
          return Reflect.apply(send, worker, args)
        },
      })
    },
    { kind, nth, stall },
  )
}

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('empty and interrupted minutes cannot open an unavailable timeline event', async ({
  page,
}) => {
  await interrupt(page, 'report', 2)
  await open(page)
  const minimum = page.getByLabel('Min. mass')
  await minimum.selectOption('1000')
  const local = button(page, 'Inspect nearest timeline entry')
  await expect(local).toBeDisabled()
  await local.dispatchEvent('click', { detail: 0 })
  await expect(page.getByLabel('Flight time')).toHaveCount(0)
  await minimum.selectOption('0.2')

  await button(page, 'All sky').click()
  const plot = button(page, 'Inspect nearest candidate')
  await expect(plot).toBeEnabled()
  await plot.focus()
  for (let i = 0; i < 6; i++) await page.keyboard.press('l')
  const retry = button(page, 'Retry sightings')
  await expect(retry).toBeVisible()
  await expect(plot).toBeFocused()
  await expect(plot).toBeDisabled()
  await page.keyboard.press('Space')
  await expect(page.getByLabel('Flight time')).toHaveCount(0)
  await expect(button(page, 'Play')).toBeVisible()
  await retry.press('Enter')
  await expect(plot).toBeEnabled()
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:01:00')
})

test('a solver limit offers a model correction without claiming an empty sky', async ({ page }) => {
  await page.addInitScript(() => {
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        const { id, job } = args[0]
        if (job?.kind === 'report') {
          const receive = worker.onmessage!
          worker.onmessage = (event) => {
            const { data } = event
            if (data.id === id && data.kind === 'report') {
              worker.onmessage = receive
              return receive.call(
                worker,
                new MessageEvent('message', {
                  data: { id, stamp: data.stamp, error: 'Calculation limit', issue: 'step-limit' },
                }),
              )
            }
            receive.call(worker, event)
          }
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  await open(page)
  await button(page, 'Find a meteor').click()
  await expect(page.getByRole('status').filter({ hasText: 'calculation limit' })).toHaveText(
    'A flight reached its calculation limit. Try a different sky model or breakup setting.',
  )
  await expect(button(page, 'Retry search')).toHaveCount(0)
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
})

test('a failed ranking can retry without changing the minute or local entry controls', async ({
  page,
}) => {
  await interrupt(page, 'local')
  await open(page, true)
  await openActivity(page)
  await expect(
    page.getByRole('status').filter({ hasText: 'Could not rank local entries' }),
  ).toBeVisible()
  await expect(button(page, 'Inspect flight')).toBeEnabled()
  await button(page, 'Retry ranking').click()
  await expect(button(page, 'Brightest geometric peak')).toBeEnabled({ timeout: 15000 })
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
})

for (const allSky of [true, false]) {
  test(
    (allSky ? 'All sky' : 'Find a meteor') +
      ' retries an interrupted search on the exact failed minute',
    async ({ page }) => {
      await interrupt(page, 'report', 2)
      await open(page)
      if (allSky) {
        await button(page, 'All sky').click()
        await button(page, 'Next reference sighting').click()
      } else await button(page, 'Find a meteor').click()
      await expect(page.getByText('Search interrupted.')).toBeVisible()
      await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
      await button(page, 'Retry search').click()
      await expect(page.getByLabel('Flight time')).toHaveAttribute(
        'aria-valuetext',
        '08:01:27.462 UTC',
        { timeout: 15000 },
      )
    },
  )
}
test('a stalled search remains cancellable and newer navigation retires the command', async ({
  page,
}) => {
  await page.clock.install()
  await interrupt(page, 'report', 1, true)
  await open(page)
  await button(page, 'Find a meteor').click()
  await page.clock.fastForward(9000)
  await expect(page.getByText(/search is taking longer/)).toBeVisible()
  await page.clock.fastForward(22000)
  await expect(button(page, 'Restart search')).toBeVisible()
  await expect(button(page, 'Cancel search')).toBeVisible()
  await button(page, 'Forward 10 seconds').click()
  await expect(button(page, 'Restart search')).toHaveCount(0)
  await expect(button(page, 'Find a meteor')).toBeVisible()
})

test('sky interruption stays actionable when controls are hidden and holds UTC across retry', async ({
  page,
}) => {
  await interrupt(page, 'exposure')
  await open(page, true)
  const retry = button(page, 'Retry sky')
  await expect(retry).toBeVisible()
  await page.keyboard.press('i')
  await expect(retry).toBeVisible()
  const original = page.viewportSize()!
  for (const size of [
    { width: 390, height: 844 },
    { width: 320, height: 256 },
  ]) {
    await page.setViewportSize(size)
    await expect(retry).toBeInViewport({ ratio: 1 })
    const bearing = (await button(page, 'Reset view').boundingBox())!
    const status = (await page.locator('.sky-status').boundingBox())!
    expect(status.y).toBeGreaterThan(bearing.y + bearing.height)
  }
  await page.setViewportSize(original)
  await button(page, 'Hide controls').click()
  await retry.press('Enter')
  await expect(page.locator('canvas')).toBeFocused()
  await expect(retry).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'false', { timeout: 15000 })
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
})

for (const kind of ['report', 'exposure'] as const) {
  test(
    'a malformed ' + kind + ' from the live worker can retry without stale navigation',
    async ({ page }) => {
      // Keep the actual request ID, settings and worker-derived stamp. Only
      // corrupt the returned payload, once, just before the client's listener.
      await page.addInitScript((kind) => {
        let armed = true
        Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
          apply(send, worker: Worker, args) {
            const { id, job } = args[0]
            if (armed && job?.kind === kind) {
              armed = false
              const receive = worker.onmessage!
              worker.onmessage = (event) => {
                const { data } = event
                if (data.id === id && data.kind === kind) {
                  worker.onmessage = receive
                  if (kind === 'report') data.report.candidates = [null]
                  else data.window.traces[1].knots = new Float64Array(1)
                  document.body.dataset.corruptedReply = kind
                }
                receive.call(worker, event)
              }
            }
            return Reflect.apply(send, worker, args)
          },
        })
      }, kind)
      await open(page, kind === 'exposure')
      if (kind === 'report') {
        await button(page, 'Find a meteor').click()
        await expect(page.locator('body')).toHaveAttribute('data-corrupted-reply', kind)
        await expect(page.getByText('Search interrupted.')).toBeVisible()
        await expect(page.getByLabel('Flight time')).toHaveCount(0)
        await button(page, 'Retry search').click()
        await expect(page.getByLabel('Flight time')).toHaveAttribute(
          'aria-valuetext',
          '08:01:27.462 UTC',
          { timeout: 15000 },
        )
      } else {
        await expect(page.locator('body')).toHaveAttribute('data-corrupted-reply', kind)
        await expect(page.getByRole('alert')).toContainText('Could not verify this interval')
        await button(page, 'Retry sky').click()
        await expect(page.locator('canvas')).toHaveAttribute('aria-busy', 'false', {
          timeout: 15000,
        })
        await expect(button(page, 'Retry sky')).toBeHidden()
        await expect(page.getByLabel('Simulation UTC')).toContainText('08:00:00')
      }
    },
  )
}
