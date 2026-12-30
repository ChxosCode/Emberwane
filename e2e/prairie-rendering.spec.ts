import { openObservationSettings, setupTab } from './setupRoutes'
import { openConditions } from './observationRoutes'
import { expect, test, type Page } from '../tools/release/browser'
import { landscapes } from '../src/landscapes/registry'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const valleyVisible = landscapes['mountain-valley'].previewVisiblePercent.toFixed(1) + '%'
const prairieVisible = landscapes['open-prairie'].previewVisiblePercent.toFixed(1) + '%'

// Use the compact display texture but the same independent mask.
test.use({ viewport: { width: 1180, height: 720 }, hasTouch: true })
test('GPU upload failure retains the valley and repeated swaps release old panoramas', async ({
  page: p,
}) => {
  await p.goto('/')
  await button(p, 'Pause').click()
  await openObservationSettings(p)
  await setupTab(p, 'Meteors')
  await p.getByLabel('Show Geminid flights').uncheck()
  await setupTab(p, 'Sky & display')
  const choice = p.getByRole('combobox', { name: 'Landscape', exact: true })
  await choice.selectOption('mountain-valley')
  await button(p, 'Restart observation').click()
  await button(p, 'Reset view').click()
  await openConditions(p)
  const sky = p.getByTestId('landscape-visible')
  await expect(sky).toContainText(valleyVisible)

  // Sample the center of the horizon clear of panels, labels and transport.
  async function sample() {
    await p.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    return p.screenshot({ clip: { x: 445, y: 530, width: 280, height: 76 } })
  }
  const original = await sample()
  const counts = await p.evaluateHandle(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const getError = gl.getError.bind(gl)
    const allocate = gl.createTexture.bind(gl)
    const free = gl.deleteTexture.bind(gl)
    let created = 0,
      disposed = 0
    gl.createTexture = () => {
      created++
      return allocate()
    }
    gl.deleteTexture = (t) => {
      disposed++
      free(t)
    }
    // Emulate allocation failure on just the next upload.
    gl.getError = () => {
      gl.getError = getError
      return gl.OUT_OF_MEMORY
    }
    return () => ({ created, disposed })
  })
  await choice.selectOption('open-prairie')
  await expect(button(p, 'Retry landscape')).toBeVisible()
  await expect(choice).toHaveValue('mountain-valley')
  await expect(sky).toContainText(valleyVisible)
  expect((await sample()).equals(original)).toBe(true)
  expect(await counts.evaluate((read) => read())).toEqual({ created: 1, disposed: 1 })

  for (const first of [true, false]) {
    if (first) await button(p, 'Retry landscape').click()
    else await choice.selectOption('open-prairie')
    await expect(sky).toContainText(prairieVisible)
    expect((await sample()).equals(original)).toBe(false)
    await choice.selectOption('mountain-valley')
    await expect(sky).toContainText(valleyVisible)
    expect((await sample()).equals(original)).toBe(true)
  }
  expect(await counts.evaluate((read) => read())).toEqual({ created: 5, disposed: 5 })
  expect(await p.pageErrors()).toEqual([])
})
