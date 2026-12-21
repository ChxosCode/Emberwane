import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '../tools/release/browser'
import { click, importSky, start, readings } from '../e2e-persistence/profile'
import { rows, nameSky } from '../e2e/fixtures/workspaceRows'
import { specials } from '../tools/release/authoredCases'
import type { ScenarioFile } from '../src/scenarios/file'
const path = (id: string) => join(process.env.EMBER_AUTHORED_DIR!, id + '.emberwane.json')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const modal = (p: Page) => p.getByRole('dialog')
const cards = (p: Page) => modal(p).getByRole('article')
const time = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
async function ids(p: Page) {
  await click(p, 'Explore', 'Authored meteors')
  await expect(cards(p).first()).toBeVisible()
  const result = await cards(p).evaluateAll((list) => list.map((e) => e.getAttribute('data-event')))
  await click(p, 'Close meteor dialog')
  return result
}
async function results(p: Page) {
  const activity = button(p, 'Geminids activity')
  if ((await activity.getAttribute('aria-expanded')) === 'false') await activity.click()
  const local = p.getByLabel('Local entry by UTC')
  const entries = await local
    .locator('option')
    .evaluateAll((opts) => opts.map((o) => o.getAttribute('value')))
  await click(p, 'All sky')
  const report = p.getByRole('group', { name: 'All sky timeline' })
  await expect(report.getByText('72 generated · 2 authored')).toBeVisible()
  const candidates = await p
    .getByLabel('Candidate by best contrast UTC')
    .locator('option')
    .evaluateAll((opts) => opts.map((o) => o.getAttribute('value')))
  const detections = await report.getByTestId('sightings').locator('dd').allInnerTexts()
  await click(p, 'Brightest received')
  await expect(p.getByTestId('received-mag')).toHaveText('−2.92')
  const current = await readings(p)
  await click(p, 'Back to observation', 'Local entries')
  return {
    entries,
    candidates,
    detections,
    entry: current.Entry,
    mag: current['Received magnitude'],
    at: current['Captured UTC'],
  }
}
async function configure(p: Page, restore: boolean) {
  await click(p, 'Observation settings')
  const form = modal(p)
  await form.getByLabel('Meteor shower').selectOption(restore ? 'GEM' : 'PER')
  await click(p, 'Use Chicago preset')
  await form.getByLabel('Start time (UTC)').fill(restore ? '08:01:20' : '08:19:15')
  if (!restore) {
    await form.getByLabel('Latitude (°)').fill('64')
    await form.getByLabel('Longitude (°)').fill('-22')
  }
  await form
    .getByLabel('Landscape', { exact: true })
    .selectOption(restore ? 'open-prairie' : 'mountain-valley')
  const advanced = form.getByText('Advanced shower settings', { exact: true })
  await advanced.click()
  await form
    .getByLabel('Generated min. mass', { exact: true })
    .selectOption(restore ? '0.2' : '1000')
  const seed = form.getByLabel('Simulation seed', { exact: true })
  await seed.fill(restore ? '837294' : '37')
  await seed.press('Enter')
  await form
    .getByRole('button', {
      name: /^(Start custom observation|Restart observation|Start observation)$/,
    })
    .click()
  if (restore) await click(p, 'Discard and continue')
  await expect(form).toHaveCount(0)
  await expect(time(p)).toHaveAttribute(
    'datetime',
    restore ? '2026-12-14T08:01:20.000Z' : '2026-08-13T08:19:15.000Z',
  )
}
if (process.env.EMBER_ENGINE === 'chromium') {
  test(specials[1], async ({ page: p }, info) => {
    await start(p)
    await importSky(p, path('A08'))
    const initial = await results(p)
    const events = ['authored:primary', 'authored:summer']
    expect(await ids(p)).toEqual(events)
    expect(initial.entries).toHaveLength(26)
    expect(initial.candidates).toEqual(expect.arrayContaining(events))
    await click(p, 'Explore', 'Save a copy')
    await nameSky(p, 'Winter')
    const original = (await rows(p)).skies[0]!
    await configure(p, false)
    await click(p, 'Explore', 'Authored meteors')
    await expect(cards(p).first()).toContainText('2026-08-13 08:19:30.533 UTC')
    await expect(cards(p).last()).toContainText('2026-12-14 08:01:26.533 UTC')
    await expect(cards(p).last()).toContainText('Original excluded')
    await expect(modal(p).getByRole('button', { name: 'Watch', disabled: true })).toHaveCount(2)
    await click(p, 'Close meteor dialog')
    await configure(p, true)
    expect(await ids(p)).toEqual(events)
    const restored = await results(p)
    expect(restored).toEqual(initial)
    await click(p, 'Explore', 'Save current sky')
    await nameSky(p, 'Winter again')
    const saves = (await rows(p)).skies
    expect(saves).toContainEqual(original)
    const variation = saves.find((s) => s.name === 'Winter again')!
    expect(variation.id).not.toBe(original.id)
    expect(variation.scenario.meteors).toEqual(original.scenario.meteors)
    expect(variation.scenario.sky).toEqual(original.scenario.sky)
    info.annotations.push({
      type: 'authored',
      description: JSON.stringify({ initial, restored, events }),
    })
  })

  test(specials[2], async ({ page: p }, info) => {
    // Count only authored physics workers. Observe normal posts and termination.
    await p.addInitScript(() => {
      const pending = new Set<Worker>()
      let peak = 0,
        started = 0
      Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
        apply(send, w: Worker, args) {
          if (args[0]?.entry?.draws) {
            pending.add(w)
            started++
            peak = Math.max(peak, pending.size)
          }
          return Reflect.apply(send, w, args)
        },
      })
      Worker.prototype.terminate = new Proxy(Worker.prototype.terminate, {
        apply(stop, w: Worker, args) {
          pending.delete(w)
          return Reflect.apply(stop, w, args)
        },
      })
      Object.defineProperty(window, 'authoredWorkers', {
        get: () => ({ peak, started, pending: pending.size }),
      })
    })
    await start(p)
    const times: number[] = []
    const input: ScenarioFile = JSON.parse(readFileSync(path('A10'), 'utf8'))
    const expected = input.scenario.meteors!.map((m) => m.id)
    for (let cycle = 0; cycle < 3; cycle++) {
      const since = performance.now()
      await importSky(p, path('A10'))
      times.push(performance.now() - since)
      expect(await ids(p)).toEqual(expected)
      if (cycle < 2) {
        await importSky(p, path('A01'))
        expect(await ids(p)).toEqual(['authored:primary'])
      }
    }
    const canvas = p.getByLabel('Night sky', { exact: true })
    const previous = await time(p).getAttribute('datetime')
    await canvas.evaluate((el: HTMLCanvasElement) => {
      const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      window.addEventListener('resume-authored', () => ext.restoreContext(), { once: true })
      ext.loseContext()
    })
    await expect(p.locator('dialog[data-interruption] [role=alert]')).toContainText(
      'Graphics interrupted',
    )
    await p.evaluate(() => window.dispatchEvent(new Event('resume-authored')))
    await expect(p.locator('dialog[data-interruption]')).toBeHidden()
    await expect(time(p)).toHaveAttribute('datetime', previous!)
    expect(await ids(p)).toEqual(expected)
    await click(p, 'Explore', 'My scenarios')
    const chooser = p.waitForEvent('filechooser')
    await click(p, 'Open scenario file')
    await (await chooser).setFiles(path('budget'))
    await click(p, 'Open sky')
    await expect(modal(p).getByRole('alert')).toContainText('32 MiB')
    await click(p, 'Cancel', 'Close library')
    expect(await ids(p)).toEqual(expected)
    expect(await rows(p)).toEqual({ skies: [], named: [], unnamed: [] })
    const workers = await p.evaluate(() => Reflect.get(window, 'authoredWorkers'))
    expect(workers).toEqual({ peak: 1, started: 103, pending: 0 })
    await importSky(p, path('A01'))
    await click(p, 'Explore', 'Authored meteors', 'More', 'Restore original')
    await modal(p).getByRole('button', { name: 'Restore original', exact: true }).click()
    await click(p, 'Explore', 'Save a copy')
    await nameSky(p, 'Restored')
    const saved = (await rows(p)).skies[0]!.scenario
    expect(saved.formatVersion).toBe(1)
    expect(saved).not.toHaveProperty('meteors')
    info.annotations.push({
      type: 'authored',
      description: JSON.stringify({
        workers,
        times,
        events: expected.length,
        restored: saved.formatVersion,
      }),
    })
  })
}
