import { expect, test } from '../tools/release/browser'

for (const enhanced of [false, true]) {
  test(`mixed linear targets keep head and train optics separate at ${enhanced ? 40 : 1}×`, async ({
    page,
  }) => {
    await page.route('**/mixed-layers', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Mixed layers</title>',
      }),
    )
    await page.goto('/mixed-layers')
    const result = await page.evaluate(async (gain) => {
      const path = '/e2e/mixed-optics.ts'
      const fixture: typeof import('./mixed-optics') = await import(path)
      return fixture.mixedOptics(gain)
    }, enhanced)
    const same = { headMatches: true, trainMatches: true }
    const headChanged = { headMatches: false, trainMatches: true }
    const trainChanged = { headMatches: true, trainMatches: false }
    expect(result).toEqual({
      selected: same,
      background: same,
      historical: headChanged,
      explicit: trainChanged,
      reference: headChanged,
      resumed: trainChanged,
      reset: same,
    })
    expect(await page.pageErrors()).toEqual([])
    expect((await page.consoleMessages()).filter((m) => m.type() === 'error')).toEqual([])
  })
}
