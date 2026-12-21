import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '../tools/release/browser'
import { scanAccessibility } from '../tools/release/accessibility'
import { createScenario } from '../src/scenarios'
import { reviewSavedSky } from '../src/scenarios/file'
import { referenceMeteor, valid } from '../src/scenarios/meteors/fixture'
import { createMeteor } from '../src/scenarios/meteors'
import { guideScenario } from './fixtures/guideScenario'
import { nameSky, rows } from './fixtures/workspaceRows'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const cards = (p: Page) => dialog(p).getByRole('article')
const clock = (p: Page) => p.getByLabel('Simulation UTC')
async function click(p: Page, ...labels: string[]) {
  for (const name of labels) await button(p, name).click()
}
const winter = guideScenario()
const { values, epoch } = referenceMeteor()
function collection(count = 2) {
  const meteors = Array.from(
    { length: count },
    (_, i) =>
      valid(
        createMeteor(
          {
            ...values,
            id: ('authored:pair' + i) as `authored:${string}`,
            name: i ? 'Northern fragment' : 'Opening flash',
            time: i ? { kind: 'relative', offsetMs: 125789 + 5000 * i } : values.time,
            role: i ? 'addition' : 'replacement',
            ...(i && { placement: { latitudeDeg: -40, longitudeDeg: 96 } }),
          },
          epoch,
        ),
      ).definition,
  )
  const result = createScenario({
    sky: winter.sky,
    opening: winter.opening,
    presentation: winter.presentation,
    meteors,
  })
  if (!result.ok) throw Error('Missing authored fixture')
  return reviewSavedSky('Winter test', result.scenario)
}
const pair = collection()
async function choose(p: Page, value: unknown = pair, label = 'Open scenario file') {
  const chooser = p.waitForEvent('filechooser')
  await click(p, label)
  await (
    await chooser
  ).setFiles({
    name: 'pair.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(value)),
  })
}
async function load(p: Page, value: unknown = pair) {
  await click(p, 'Explore', 'My scenarios')
  await choose(p, value)
  await click(p, 'Open sky')
  await expect(dialog(p)).toHaveCount(0, { timeout: 20000 })
}
test.beforeEach(async ({ page: p }) => {
  await p.goto('/')
  await click(p, 'Pause', 'Rewind 10 seconds')
})

test('a keyboard rename, its undo and a distinct copy preserve the opened sky and saved events', async ({
  page: p,
}) => {
  test.slow()
  await load(p, {
    ...pair,
    scenario: { ...pair.scenario, meteors: [...pair.scenario.meteors!].reverse() },
  })
  await click(p, 'Explore', 'Save a copy')
  await nameSky(p, 'Winter')
  const saved = (await rows(p)).skies[0]!
  expect(saved.scenario).toEqual(pair.scenario)
  await click(p, 'Explore', 'Authored meteors')
  await expect(cards(p).last()).toContainText('Below the horizon')
  await expect(cards(p).last().getByRole('button', { name: 'Watch' })).toBeDisabled()
  await expect(cards(p).last().getByRole('button', { name: 'Inspect' })).toBeEnabled()
  const card = cards(p).first()
  const more = card.getByRole('button', { name: 'More' })
  const name = dialog(p).getByRole('textbox', { name: 'Meteor name' })
  await more.press('Enter')
  await button(p, 'Rename').press('Enter')
  await expect(name).toBeFocused()
  await name.fill('🌠'.repeat(49))
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  await expect(button(p, 'Save name')).toBeDisabled()
  await name.press('Escape')
  await expect(card).toBeFocused()
  await expect(card).toContainText('Opening flash')
  await more.press('Enter')
  await button(p, 'Rename').press('Enter')
  await name.fill('Flash <b>A</b>')
  await name.press('Enter')
  await expect(card).toBeFocused()
  await expect(card).toContainText('Flash <b>A</b>')
  await expect(card.locator('b')).toHaveCount(0)
  await click(p, 'Undo meteor change', 'Undo change', 'Explore', 'Authored meteors')
  await expect(card).toContainText('Opening flash')
  await more.click()
  await click(p, 'Duplicate', 'Add duplicate')
  await expect(cards(p).nth(1)).toContainText('Opening flash copy')
  await expect(cards(p).nth(1)).toBeFocused()
  await click(p, 'Close meteor dialog')
  await expect.poll(async () => (await rows(p)).named[0]?.snapshot.scenario.meteors?.length).toBe(3)
  await click(p, 'Explore', 'My scenarios')
  const row = p.getByRole('group', { name: 'Winter', exact: true })
  await expect(row).toContainText('Saved sky · 2 authored meteors')
  await expect(row).toContainText('Working sky · 3 authored meteors')
  await click(p, 'More actions for Winter', 'Export saved sky')
  await expect(dialog(p)).toContainText('Your current changes are excluded')
  const download = p.waitForEvent('download')
  await click(p, 'Download file')
  const result = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(result.scenario).toEqual(pair.scenario)
  expect((await rows(p)).skies[0]).toEqual(saved)
})

test('the location disclosure and long names fit a phone in both orientations with keyboard access', async ({
  page: p,
}) => {
  test.slow()
  await p.setViewportSize({ width: 390, height: 844 })
  await click(p, 'Explore', 'My scenarios')
  await choose(p, {
    ...pair,
    scenario: { ...pair.scenario, opening: { ...pair.scenario.opening, rate: 10, autoplay: true } },
  })
  await expect(dialog(p)).toContainText('Autoplay hides authored flights')
  await expect(button(p, 'Open sky')).toHaveAccessibleDescription(/Original sources/)
  await dialog(p).getByText('Review included meteors').click()
  await expect(dialog(p)).toContainText('Relocated entry · 40° S · 96° E')
  await expect(dialog(p)).toContainText('Original entry')
  await scanAccessibility(p, 'Authored file review')
  await click(p, 'Open sky', 'Pause', 'Explore', 'Authored meteors')
  const card = cards(p).last()
  await card.getByRole('button', { name: 'More' }).click()
  await click(p, 'Rename')
  await p.setViewportSize({ width: 568, height: 320 })
  const input = dialog(p).getByRole('textbox', { name: 'Meteor name' })
  await input.fill('W'.repeat(48))
  await expect(button(p, 'Save name')).toBeInViewport()
  await scanAccessibility(p, 'Rename meteor')
  await click(p, 'Save name')
  await expect(card).toBeFocused()
  await p.setViewportSize({ width: 320, height: 568 })
  await expect(card).toContainText('W'.repeat(48))
  expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await scanAccessibility(p, 'Authored cards')
  await card.getByRole('button', { name: 'More' }).click()
  await click(p, 'Rename')
  await input.fill('')
  await click(p, 'Save name')
  await expect(card).not.toContainText('W'.repeat(48))
  await expect(card).toContainText('Geminid · Addition')
})

test('a late failure or cancellation keeps the previous guide and parked authored sky until retry succeeds', async ({
  page: p,
}) => {
  test.slow()
  await load(p)
  await click(p, 'Explore', 'Save a copy')
  await nameSky(p, 'Parked')
  await p.keyboard.press('t')
  await click(p, 'Explore', 'Watch Perseids', 'Pause', 'Explore', 'Save current sky')
  await nameSky(p, 'Current visit')
  await p.keyboard.press('g')
  const instant = await clock(p).getAttribute('datetime')
  const before = (await rows(p)).skies
  await p.evaluate(() => {
    let count = 0
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker: Worker, args) {
        if (args[0]?.entry?.draws) {
          const n = ++count
          if (n === 2) return
          if (n === 4) {
            queueMicrotask(() =>
              worker.dispatchEvent(
                new MessageEvent('message', {
                  data: { serial: args[0].serial, error: 'Interrupted' },
                }),
              ),
            )
            return
          }
        }
        return Reflect.apply(send, worker, args)
      },
    })
  })
  const approve = async (action = 'Open sky') => {
    await click(p, action)
    await expect(dialog(p)).toContainText('Current visit')
    await click(p, 'Discard and continue')
    await expect(dialog(p)).toContainText('Parked')
    await click(p, 'Discard and continue')
  }
  await click(p, 'Explore', 'My scenarios')
  await choose(p)
  await approve()
  await expect(dialog(p)).toContainText('Preparing authored meteors · 2 of 2')
  await click(p, 'Cancel')
  await expect(button(p, 'Open sky')).toBeEnabled()
  await expect(clock(p)).toHaveAttribute('datetime', instant!)
  await approve()
  await expect(dialog(p).getByRole('alert')).toContainText('Meteor 2 of 2')
  await expect(clock(p)).toHaveAttribute('datetime', instant!)
  expect((await rows(p)).skies).toEqual(before)
  await approve('Retry')
  await expect(dialog(p)).toHaveCount(0)
  await click(p, 'Explore', 'Authored meteors')
  await expect(cards(p)).toHaveCount(2)
  expect((await rows(p)).skies).toEqual(before)
})

test('a full collection is reviewable without storage, and invalid files cannot load a partial sky', async ({
  page: p,
}) => {
  test.slow()
  await p.evaluate(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Unavailable', 'SecurityError')
    }
  })
  await click(p, 'Explore', 'My scenarios')
  const before = await clock(p).getAttribute('datetime')
  const [first, second] = pair.scenario.meteors!
  await choose(p, {
    ...pair,
    scenario: { ...pair.scenario, meteors: [first, { ...second, id: first!.id }] },
  })
  await expect(dialog(p).getByRole('alert')).toContainText('Meteor 2 conflicts')
  await expect(button(p, 'Open sky')).toHaveCount(0)
  await expect(clock(p)).toHaveAttribute('datetime', before!)
  await choose(p, collection(32), 'Choose another file')
  await expect(dialog(p)).toContainText('32 meteors · 1 replacement · 31 additions')
  await click(p, 'Open sky')
  await expect(dialog(p)).toHaveCount(0, { timeout: 30000 })
  await click(p, 'Explore', 'Authored meteors')
  await expect(cards(p)).toHaveCount(32)
  await expect(dialog(p)).toContainText('32 of 32 slots used')
  await cards(p).last().getByRole('button', { name: 'More' }).click()
  await expect(button(p, 'Duplicate')).toBeDisabled()
  await expect(button(p, 'Rename')).toBeEnabled()
})
