import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import type { dustStudy } from './dustStatus'
import { references, type PlateId } from './reference.ts'

type StudyWindow = typeof window & { dustStudy: typeof dustStudy }

// Compare final sky pixels against the same instant without the source.
// A comparison between two different twilights would mostly measure the sky.
export async function reviewEnvironment(
  p: Page,
  url: URL,
  snap: (name: string) => Promise<Buffer>,
  rgb: (a: Buffer, b: Buffer, from?: number, to?: number) => Promise<number>,
) {
  const sky = p.getByLabel('Night sky', { exact: true })
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const select = (name: string) => p.getByRole('combobox', { name, exact: true })
  const tap = async (...labels: string[]) => {
    for (const name of labels) await button(name).click()
  }
  const time = () => p.evaluate(() => window.cometStudy.utcMs)
  const view = () => p.evaluate(() => ({ ...window.cometStudy.view }))
  const readout = p.getByRole('region', { name: 'Visibility reading' })
  async function settle() {
    await p.evaluate(() => window.cometStudy.settle())
    await p.waitForFunction(() => !window.cometStudy.clouds.pending)
    const error = await p.evaluate(() => window.cometStudy.clouds.error || window.cometStudy.error)
    assert(!error, error)
  }
  async function visible() {
    await settle()
    await p.waitForFunction(() => {
      const s = (window as StudyWindow).dustStudy
      return s.ready || s.error
    })
    await settle()
    assert.equal(await p.evaluate(() => (window as StudyWindow).dustStudy.error), '')
  }
  async function open(id?: PlateId) {
    await p.goto(id ? new URL('?phase=d&scene=' + id, url).href : url.href)
    await p.waitForFunction(() => window.cometStudy?.ready)
    await visible()
    assert.equal(await time(), Date.parse(references[id ?? 'N3'].utc))
  }
  async function frame(label: string) {
    await sky.press('h')
    const image = await snap('D-' + label)
    await sky.press('h')
    return image
  }
  async function signal(label: string) {
    await visible()
    const light = await frame(label)
    await sky.press('o')
    const dark = await frame(label + '-sky')
    await sky.press('i')
    await visible()
    return { light, signal: await rgb(light, dark) }
  }
  await open()
  await expect(p).toHaveTitle('Emberwane · Comet study')
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await expect(select('Comet')).toHaveValue('neowise')
  assert.equal(await p.evaluate(() => window.cometStudy.settings.mode), 'integrated')
  await snap('D-opening')
  const early = await signal('N3')
  await tap('Sky controls', 'Read visibility')
  await expect(readout).toContainText('Difficult')
  await expect(readout).toContainText('48.82%')
  await tap('Close panel')
  await select('Playback speed').selectOption('10')
  await tap('Replay twilight')
  await p.waitForFunction(() => window.cometStudy.replaying && window.cometStudy.rate === 180)
  await p.waitForFunction(() => !window.cometStudy.replaying, null, { timeout: 35000 })
  await visible()
  assert.equal(await time(), Date.parse(references.N4.utc))
  assert.deepEqual(await p.evaluate(() => [window.cometStudy.playing, window.cometStudy.rate]), [
    false,
    10,
  ])
  const late = await signal('N4')
  assert(late.signal > early.signal, 'The tail did not emerge at dusk')
  await tap('Split')
  const pair = await frame('split')
  await sky.press('2')
  const original = await frame('II')
  assert.equal(await rgb(pair, late.light, 0, 638), 0)
  assert.equal(await rgb(pair, original, 642), 0)
  assert((await rgb(late.light, original)) > 0)
  await sky.press('i')
  await select('Jump to').selectOption('N4')
  await visible()
  assert.equal(await rgb(late.light, await frame('direct-N4')), 0)
  const camera = await view()
  await tap('Sky controls')
  await expect(readout).toContainText('Earlier reading')
  await tap('Refresh visibility')
  await expect(readout).toContainText('Prominent')
  await expect(readout).toContainText('38.15%')
  await snap('D-reading')
  await tap('Save reference')
  await select('Atmospheric clarity').selectOption('0.45')
  await select('Sky brightness preset').selectOption('17')
  await expect(readout).toContainText('Earlier reading')
  await tap('Close panel')
  const urban = await signal('urban-haze')
  assert(urban.signal < late.signal)
  await tap('Sky controls', 'Show reference')
  await visible()
  await expect(select('Atmospheric clarity')).toHaveValue('0.2')
  await expect(select('Sky brightness preset')).toBeDisabled()
  await tap('Close panel')
  assert.equal(await rgb(late.light, await frame('reference')), 0)
  await tap('Reference · Show working sky')
  await visible()
  assert.deepEqual(await view(), camera)
  assert.equal(await time(), Date.parse(references.N4.utc))
  assert.equal(await rgb(urban.light, await frame('working')), 0)
  await tap('Sky controls', 'Reset environment')
  await visible()
  await select('Clouds').selectOption('clear')
  await settle()
  await tap('Add cloud')
  await settle()
  await tap('Close panel')
  const covered = await signal('head-cloud')
  assert(covered.signal < late.signal && covered.signal > 0, 'Expected a partially exposed tail')
  // The compact beam and diffuse composite must stay on their own sides.
  await tap('Split')
  const weatherPair = await frame('cloud-split')
  assert.equal(await rgb(weatherPair, covered.light, 0, 638), 0)
  await sky.press('2')
  assert.equal(await rgb(weatherPair, await frame('cloud-II'), 642), 0)
  await sky.press('i')
  await tap('Sky controls', 'Clear a gap')
  await settle()
  await tap('Close panel')
  const gap = await signal('gap')
  assert(gap.signal > covered.signal, 'Opening the sightline should recover light')
  await tap('Sky controls', 'Remove placements')
  await settle()
  await select('Clouds').selectOption('off')
  await settle()
  await tap('Close panel')
  assert.equal(await rgb(late.light, await frame('clear-return')), 0)
  await open('M3')
  await frame('M3')
  await select('Jump to').selectOption('M4')
  assert((await signal('M4')).signal > 0)
  await tap('Sky controls', 'Read visibility')
  await expect(readout).toContainText('Below the horizon')
  await expect(readout).toContainText('Blocked')
  await open('H1')
  const dark = await signal('H1')
  await tap('Sky controls')
  await select('Sky brightness preset').selectOption('17')
  await tap('Close panel')
  assert((await signal('H1-city')).signal < dark.signal)
  await open('M2')
  const prairie = await signal('M2')
  await tap('Sky controls')
  await select('Terrain').selectOption('mountain-valley')
  await settle()
  await tap('Close panel')
  const valley = await signal('M2-valley')
  assert(valley.signal > 0 && valley.signal < prairie.signal)
  await open('N1')
  const moon = await signal('N1')
  await tap('Sky controls')
  await p.getByLabel('Moonlight', { exact: true }).uncheck()
  await tap('Close panel')
  const noMoon = await signal('N1-moon-off')
  assert(noMoon.signal >= moon.signal, 'The Moon brightened the comet')
  async function daylight(mark: 'M2' | 'N4', utc: string) {
    await open(mark)
    await p.evaluate(
      (t) => window.cometStudy.seek(t - window.cometStudy.scene.startUtcMs),
      Date.parse(utc),
    )
    await settle()
    await tap('Center head')
    await visible()
    return (await signal(mark + '-day')).signal
  }
  const ordinary = await daylight('N4', '2020-07-15T17:00Z')
  const exceptional = await daylight('M2', '2007-01-14T02:00Z')
  assert(
    ordinary < late.signal * 0.01 && exceptional > ordinary,
    'Lost the daylight contrast range ' +
      JSON.stringify({ ordinary, exceptional, dusk: late.signal }),
  )
}
