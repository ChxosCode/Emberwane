// Production-only measurements. No study clocks, image readback or screenshots
// during a timing window. The Gold probe counts actual stellar submissions.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Browser, type Page } from '@playwright/test'
import { visit } from '../../release/performance/capture.ts'
import { continuous } from '../../release/performance/qualification.ts'
import { summarized, validateReading, type Reading } from '../../release/performance/metrics.ts'

export const skies = {
  H1: { name: 'Hale-Bopp', date: '1997-03-30T03:28:', minutes: 5 },
  N4: { name: 'NEOWISE', date: '2020-07-15T03:30:', minutes: 5 },
  M2: { name: 'McNaught', date: '2007-01-19T10:20:', minutes: 10 },
} as const
export type Scene = keyof typeof skies

export function dustWorkers(page: Page) {
  return page.workers().filter((w) => /\/dustWorker-[\w-]+\.js$/.test(w.url())).length
}

export async function openComet(page: Page, scene: Scene, clouds = false) {
  const { name, date } = skies[scene]
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const card = page.getByRole('region', { name: 'Selected object' })
  await button('Explore').click()
  await button('Watch ' + name).click()
  await expect(page.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    new RegExp('^' + date),
  )
  await expect(button('Pause')).toBeVisible()
  await expect(page.getByLabel('Playback speed', { exact: true })).toHaveValue('1')
  if (clouds) {
    await page.getByRole('button', { name: /^Sky map \d/ }).click()
    await button('Atmosphere').click()
    await page.getByRole('checkbox', { name: 'Clouds', exact: true }).check()
    await expect(page.getByLabel('Cloud preset', { exact: true })).toHaveValue('scattered', {
      timeout: 60000,
    })
    await button('Close sky controls').click()
  }
  await button('Find').click()
  const field = page.getByRole('searchbox')
  await field.fill(name)
  await field.press('Enter')
  await expect(card).toContainText(name)
  await expect(card).not.toContainText('Preparing dust')
  await card.getByRole('button', { name: 'Details', exact: true }).click()
  await expect(card).toContainText('Received coma')
  if (clouds) await expect(card).toContainText('Head through clouds')
  await expect(card).not.toContainText('Dust tail unavailable')
  await expect(button('Pause')).toBeVisible()
  await expect(page.locator('canvas[aria-label="Night sky"]')).toHaveAttribute(
    'data-milky-way',
    'ready',
  )
  assert.equal(dustWorkers(page), 1)
  return card
}

export function validateSoak(scene: Scene, rows: Reading[], idle: Reading | null) {
  const expected = skies[scene]
  assert.equal(rows.length, expected.minutes)
  assert(rows[0]!.raw.utc?.startsWith(expected.date))
  for (const [index, row] of rows.entries()) {
    assert.equal(row.name, 'P15 ' + scene + ' minute ' + (index + 1))
    assert(row.raw.end - row.raw.start >= 59990, 'Missing observation time')
    validateReading(row)
  }
  if (scene === 'M2') {
    assert(idle && idle.raw.end - idle.raw.start >= 59990, 'Missing settled pause')
    assert.equal(idle.name, 'P16 Settled pause')
    validateReading(idle)
  }
  const pace = continuous(rows)
  const first = rows[0]!
  const stable = rows.every(
    (row) =>
      row.workers === first.workers &&
      row.raw.textures === first.raw.textures &&
      row.raw.textureBytes === first.raw.textureBytes,
  )
  return { pace, stable, minutes: rows.map(summarized), idle: idle && summarized(idle) }
}

export async function soak(browser: Browser, url: string, scene: Scene, dir: string) {
  const rows: Reading[] = []
  let paused: Reading | null = null
  await visit(browser, url, 1, async (page, device, read) => {
    const card = await openComet(page, scene, scene === 'N4')
    await page.waitForTimeout(1800)
    console.log(
      scene,
      device.renderer,
      'starting',
      skies[scene].minutes,
      'minutes',
      new Date().toISOString(),
    )
    await read('settle')
    for (let index = 1; index <= skies[scene].minutes; index++) {
      await page.waitForTimeout(60_000)
      const row = await read('P15 ' + scene + ' minute ' + index)
      writeFileSync(join(dir, scene + '-' + index + '.json'), JSON.stringify({ device, row }), {
        flag: 'wx',
      })
      validateReading(row)
      assert.equal(dustWorkers(page), 1)
      await expect(card).not.toContainText('Dust tail unavailable')
      rows.push(row)
      const { frames, longTasks } = summarized(row)
      console.log(
        scene,
        index,
        row.raw.endUtc,
        frames.perSecond.toFixed(2),
        frames.p95,
        'p95,',
        frames.over33,
        'gaps,',
        longTasks,
        'long tasks',
      )
    }
    if (scene === 'M2') {
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
      await page.waitForTimeout(1200)
      await read('settle')
      await page.waitForTimeout(60000)
      paused = await read('P16 Settled pause')
      writeFileSync(join(dir, scene + '-idle.json'), JSON.stringify({ device, row: paused }), {
        flag: 'wx',
      })
    }
  })
  const result = validateSoak(scene, rows, paused)
  writeFileSync(join(dir, scene + '.json'), JSON.stringify(result, null, 2), { flag: 'wx' })
  console.log(scene, result.pace.detail, 'stable resources', result.stable)
  return result
}
