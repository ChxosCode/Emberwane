import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { button, scene, settle } from './comparisonChecks.ts'

// Exercise the real workers, including invalidation and rereading a cached
// recovery pair. Keep the viewer paused and return the observed UI values.
export async function checkD2Observer(p: Page) {
  const click = (name: string) => button(p, name).click()
  const result = p.locator('.observer-result')
  const sight = result.locator('dl[aria-label="Sighting result"]')
  const stimulus = result.locator('dl[aria-label="Recovery stimulus"]')
  const table = result.getByRole('table', { name: 'Observer recovery' })
  const now = () => p.evaluate(() => window.cloudStudy.utcMs)
  const read = async (id: string) => {
    await scene(p, id)
    await click('Integrated')
    await click('Adjust clouds')
    await click('Readings')
    await expect(result).toHaveCount(0)
  }

  async function assess(mode: 'Integrated' | 'Clear') {
    await click('Assess sighting')
    await expect(sight).toBeVisible({ timeout: 20000 })
    await expect(result.locator('strong')).toContainText(mode)
    const fields = await sight.locator('dd').allTextContents()
    const peak = async (name: string) =>
      Number(await button(p, 'Visit ' + name).getAttribute('data-utc'))
    return {
      probability: fields[0],
      clearProbability: fields[1],
      draw: fields[3],
      magnitude: fields[5],
      emitted: await peak('Emission'),
      received: await peak('Received'),
      best: await peak('Best contrast'),
    }
  }

  await read('CL50')
  const integrated = await assess('Integrated')
  assert(integrated.received < integrated.emitted - 50)
  assert.notEqual(integrated.best, integrated.received)
  await click('Visit Best contrast')
  await settle(p)
  assert.equal(await now(), integrated.best)
  await click('Clear')
  await expect(sight).toHaveCount(0)
  const clear = await assess('Clear')
  assert.equal(clear.emitted, integrated.emitted)
  assert.equal(clear.draw, integrated.draw)
  assert.equal(clear.probability, integrated.clearProbability)
  assert.notEqual(clear.probability, integrated.probability)
  assert.notEqual(clear.magnitude, integrated.magnitude)
  await click('Integrated')
  await expect(sight).toHaveCount(0)
  await click('Close panel')

  await read('CL51')
  const peak = await now()
  await click('Measure recovery')
  await expect(stimulus).toBeVisible({ timeout: 20000 })
  async function snapshot(offset: number, expected: string) {
    if (offset) await click('+' + offset + ' s')
    // A previous snapshot remains labeled while the next one is pending.
    await expect(button(p, 'Measure recovery')).toBeEnabled({ timeout: 20000 })
    await expect(table.locator('tbody tr').first().locator('td')).toHaveText([expected, expected])
    await settle(p)
    assert(Math.abs((await now()) - peak - offset * 1000) < 1)
    const values = await stimulus.locator('dd').allTextContents()
    const rows = await table
      .locator('tbody tr')
      .evaluateAll((rows) =>
        rows.map((row) =>
          Array.from(row.querySelectorAll('td'), (cell) => cell.textContent?.trim()),
        ),
      )
    return {
      at: await now(),
      transmission: values[0],
      margin: values[2],
      target: rows[0],
      deficit: rows[1],
      recovered: rows[3],
    }
  }
  const flash = await snapshot(0, 'Flash contrast')
  const covered = await snapshot(20, 'Below baseline')
  const visible = await snapshot(60, 'Visible')
  assert.equal(flash.transmission, '100.00%')
  assert(parseFloat(covered.transmission!) < 1)
  assert.equal(visible.transmission, '100.00%')
  assert.deepEqual(flash.recovered, covered.recovered)
  assert.deepEqual(flash.recovered, visible.recovered)
  assert(parseFloat(covered.deficit![0]!) < 0.05 && parseFloat(covered.deficit![1]!) > 0.05)
  await click('Direct')
  await expect(result).toHaveCount(0)
  await click('Integrated')
  await click('Close panel')
  return { integrated, clear, flash, covered, visible }
}
