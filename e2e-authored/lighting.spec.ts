import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { click, start } from '../e2e-durability/profile'
import { primary, revised } from '../e2e/fixtures/authored'
import { lightingPeakMs } from '../e2e/fixtures/lighting'
import { openTool } from '../e2e/tools'
import type { ScenarioFile } from '../src/scenarios/file'
import { sha256 } from '../tools/release/artifact'
import { expect, test } from '../tools/release/browser'
import { button, open, recoverGraphics, setFlashes } from './observation'

import { offAxis as view, terrainFrame as frame, sampleTerrain as sample } from './terrain'

for (const landscape of ['open-prairie', 'mountain-valley'] as const) {
  test('D02 lighting · ' + landscape, async ({ page: p }, info) => {
    const input = readFileSync(join(process.env.EMBER_AUTHORED_DIR!, 'D02.emberwane.json'))
    const file: ScenarioFile = JSON.parse(input.toString())
    const scene = file.scenario
    const events = scene.meteors!
    expect(events).toHaveLength(2)
    const visit = (meteors = events) =>
      open(p, {
        ...file,
        scenario: revised(scene, {
          sky: { ...scene.sky, landscapeId: landscape, minimumMg: 1000 },
          presentation: {
            ...scene.presentation,
            milkyWay: false,
            grassMotion: false,
            twinkling: false,
          },
          opening: { ...scene.opening, time: { kind: 'absolute', utcMs: lightingPeakMs }, view },
          meteors,
        }),
      })
    const attach = (name: string, body: Buffer) =>
      info.attach(name, { contentType: 'image/png', body })
    await start(p)
    await visit()
    const direct = await frame(p)
    await attach('direct', direct)
    await setFlashes(p, false)
    const control = await frame(p)
    await attach('control', control)
    const dark = await sample(p, landscape, control)
    const added = async (image: Buffer) => {
      const lit = await sample(p, landscape, image)
      return { sky: lit.sky - dark.sky, terrain: lit.terrain - dark.terrain }
    }
    const pair = await added(direct)
    const singles = []
    for (const event of events) {
      await visit([event])
      if (!singles.length) {
        // A local off choice survives opening another file in this tab.
        expect((await frame(p)).equals(control), 'unlit after opening').toBe(true)
        await setFlashes(p, true)
      }
      const single = await added(await frame(p))
      for (const patch of ['sky', 'terrain'] as const) {
        expect(single[patch], patch + ' for ' + event.id).toBeGreaterThan(0.1)
        // Screen codes compress highlights. The additivity test uses the
        // physical field before tone mapping in authoredLighting.test.ts.
        expect(pair[patch], 'combined ' + patch).toBeGreaterThan(single[patch])
      }
      singles.push(single)
    }

    await visit()
    await button(p, 'Play').press('v')
    expect((await frame(p)).equals(control), 'flight layer off').toBe(true)
    await button(p, 'Play').press('v')
    await p.getByLabel('Playback speed', { exact: true }).selectOption('10')
    expect((await frame(p)).equals(direct), 'paused at navigation speed').toBe(true)
    await click(p, 'Forward 10 seconds')
    const clock = p.getByLabel('Simulation UTC', { exact: true })
    const tick = Math.floor(lightingPeakMs / 1000) * 1000
    await expect(clock).toHaveAttribute('datetime', new Date(tick + 10000).toISOString())
    expect((await sample(p, landscape, await frame(p))).terrain).toBeCloseTo(dark.terrain, 1)
    await click(p, 'Rewind 10 seconds')
    await expect(clock).toHaveAttribute('datetime', new Date(tick).toISOString())
    const recovered = await frame(p)
    await attach('recovered', recovered)
    expect(recovered.equals(direct), 'combined flash after rewind').toBe(true)

    if (info.project.name === 'chromium') {
      await recoverGraphics(p)
      expect((await frame(p)).equals(direct), 'combined flash after graphics recovery').toBe(true)
    }
    await click(p, 'Explore', 'Authored meteors')
    await p
      .locator('article[data-event="' + primary + '"]')
      .getByRole('button', { name: 'Inspect', exact: true })
      .click()
    await click(p, 'Models', 'Jump to experiment emission peak', 'Watch')
    await openTool(p, 'Illumination')
    await expect(button(p, 'Off')).toHaveAttribute('aria-pressed', 'true')
    await click(p, 'Inspect')
    await expect(p.getByTestId('flash-power')).toHaveText('11.44 MW')
    await click(p, 'Close panel', 'Back to observation')
    expect((await frame(p)).equals(direct), 'private lighting gain stays in Flight').toBe(true)
    info.annotations.push({
      type: 'authored',
      description: JSON.stringify({
        id: 'D02',
        landscape,
        utcMs: lightingPeakMs,
        input: sha256(input),
        ...pair,
        singles,
      }),
    })
  })
}
