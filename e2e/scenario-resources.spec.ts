import { expect, test, type Page } from '../tools/release/browser'
import { installProbe } from '../tools/release/performance/probe'
import { createScenario, type Scenario } from '../src/scenarios'
import { waitForSurvey } from './tools'

async function sample(page: Page) {
  return page.evaluate(async () => {
    await new Promise<void>((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => done())),
    )
    const { textureBytes, textures, bitmapBytes, peakTextureBytes, peakBitmapBytes, unknown } =
      window.emberProbe.sample()
    return { textureBytes, textures, bitmapBytes, peakTextureBytes, peakBitmapBytes, unknown }
  })
}

test('scenario round trips release the outgoing panorama after first presentation', async ({
  page,
}, info) => {
  test.setTimeout(60_000)
  await page.addInitScript(installProbe)
  await page.goto('/e2e/fixtures/scenario.html')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await waitForSurvey(page)
  const current = await page.evaluate(() => window.scenarios.captureScenario())
  if (!current.ok) throw Error(current.message)
  const prairie = current.scenario
  const valley = createScenario({
    sky: { ...prairie.sky, landscapeId: 'mountain-valley' },
    presentation: prairie.presentation,
    opening: prairie.opening,
  })
  if (!valley.ok) throw Error(JSON.stringify(valley.issues))
  const open = async (sky: Scenario) => {
    const result = await page.evaluate((input) => window.scenarios.activateScenario(input), sky)
    expect(result.ok).toBe(true)
    return sample(page)
  }
  const first = await sample(page)
  const rounds = []
  for (let i = 0; i < 3; i++) {
    const mountain = await open(valley.scenario)
    const returned = await open(prairie)
    expect(returned).toMatchObject({
      textureBytes: first.textureBytes,
      textures: first.textures,
      bitmapBytes: first.bitmapBytes,
      unknown: 0,
    })
    expect(mountain.textures).toBe(first.textures)
    expect(mountain.unknown).toBe(0)
    expect(mountain.peakTextureBytes).toBeGreaterThan(
      Math.max(first.textureBytes, mountain.textureBytes),
    )
    rounds.push({ mountain, returned })
  }
  expect(rounds[2]).toEqual(rounds[1])
  await info.attach('Scenario resources', {
    body: JSON.stringify({ first, rounds }),
    contentType: 'application/json',
  })
  expect(await page.pageErrors()).toEqual([])
})
