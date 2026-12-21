import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { allowFault, expect, test, type Page } from '../tools/release/browser'
import { rows } from '../e2e/fixtures/workspaceRows'
import { createStudy } from '../e2e-durability/experiment'
import { click, start } from './profile'
import type { ScenarioFile } from '../src/scenarios/file'

const summer = join(process.env.EMBER_TRANSFER_FILES!, 'PER-empirical.emberwane.json')
const winter = join(process.env.EMBER_TRANSFER_FILES!, 'GEM-empirical.emberwane.json')
const picker = 'Open scenario file'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const seed = (p: Page) => p.getByLabel('Simulation seed', { exact: true })

async function choose(p: Page, label: string, input: string | Buffer) {
  const selecting = p.waitForEvent('filechooser')
  await click(p, label)
  const chooser = await selecting
  await chooser.setFiles(
    typeof input === 'string'
      ? input
      : {
          name: 'test.emberwane.json',
          mimeType: 'application/json',
          buffer: input,
        },
  )
}

// Use the app's own writes. A fresh visit leaves the first study in its named
// slot while a separate sky acquires the unnamed checkpoint with a live draft.
async function populate(p: Page) {
  await createStudy(p, 'Private study')
  await start(p)
  await click(p, 'Geminids activity')
  await seed(p).fill('-17')
  await seed(p).press('Enter')
  await expect(seed(p)).toHaveAttribute('aria-invalid', 'true')
  await expect
    .poll(() => rows(p))
    .toMatchObject({
      skies: [{ name: 'Private study' }],
      named: [{ snapshot: { investigation: { flight: { trial: { massMg: 316 } } } } }],
      unnamed: [{ snapshot: { observation: { drafts: [{ field: 'seed', text: '-17' }] } } }],
    })
  const before = await rows(p)
  const utc = await p.getByLabel('Simulation UTC').getAttribute('datetime')
  const azimuth = await p.getByTestId('azimuth').innerText()
  const altitude = await p.getByTestId('altitude').innerText()
  const fov = await p.getByLabel('Field of view').inputValue()
  await click(p, 'Explore', 'My scenarios')
  return {
    async unchanged() {
      expect(await rows(p)).toEqual(before)
      await expect(p.getByLabel('Simulation UTC')).toHaveAttribute('datetime', utc!)
      await expect(p.getByTestId('azimuth')).toHaveText(azimuth)
      await expect(p.getByTestId('altitude')).toHaveText(altitude)
      await expect(p.getByLabel('Field of view')).toHaveValue(fov)
      await expect(seed(p)).toHaveValue('-17')
      await expect(seed(p)).toHaveAttribute('aria-invalid', 'true')
    },
    before,
  }
}

async function opened(p: Page, evidence: Record<string, unknown>) {
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute('aria-busy', 'false')
  await expect(button(p, 'Explore')).toContainText('Perseids')
  await expect(button(p, 'Play')).toBeEnabled()
  await expect(p.getByLabel('Simulation UTC')).toHaveAttribute(
    'datetime',
    '2026-08-13T08:18:15.000Z',
  )
  test.info().annotations.push({
    type: 'persistence-recovery',
    description: JSON.stringify({ ...evidence, opened: 'PER' }),
  })
}

test('Rejected files preserve local work', async ({ page: p }) => {
  const { unchanged, before } = await populate(p)
  const text = readFileSync(summer, 'utf8')
  const file: ScenarioFile = JSON.parse(text)
  const { scenario } = file
  const mixed: ScenarioFile = JSON.parse(
    readFileSync(join(process.env.EMBER_TRANSFER_FILES!, 'Aurora-pair.emberwane.json'), 'utf8'),
  )
  const aurora = mixed.scenario.aurora!
  const json = (value: unknown) => Buffer.from(JSON.stringify(value))
  const mixedBytes = (change: object) =>
    json({ ...mixed, scenario: { ...mixed.scenario, ...change } })
  const failures = [
    ['syntax', Buffer.from('{'), /valid JSON/],
    ['size', Buffer.alloc(131073), /128 KiB/],
    ['encoding', Buffer.from([0xc3, 0x28]), /UTF-8/],
    ['duplicate', Buffer.from('{"\\u0074itle":"unpublished",' + text.slice(1)), /duplicate fields/],
    ['private', json({ ...file, workspace: 'unpublished' }), /unexpected fields/],
    ['file-version', json({ ...file, fileVersion: 99 }), /file version/],
    [
      'scenario-version',
      json({ ...file, scenario: { ...scenario, formatVersion: 99 } }),
      /scenario format/,
    ],
    [
      'revision',
      json({
        ...file,
        scenario: {
          ...scenario,
          compatibility: { ...scenario.compatibility, generator: 'unpublished' },
        },
      }),
      /generation revision/,
    ],
    [
      'aurora-revision',
      mixedBytes({ aurora: { ...aurora, revision: 99 } }),
      /aurora model revision/,
    ],
    [
      'aurora-anchor',
      mixedBytes({ aurora: { ...aurora, placement: { ...aurora.placement, anchor: null } } }),
      /aurora configuration/,
    ],
    [
      'duplicate-event',
      mixedBytes({ meteors: [mixed.scenario.meteors![0], mixed.scenario.meteors![0]] }),
      /conflicts with an earlier event/,
    ],
  ] as const
  let label = picker
  const rejections: string[] = []
  for (const [key, bytes, reason] of failures) {
    await choose(p, label, bytes)
    const dialog = p.getByRole('dialog', { name: picker })
    await expect(dialog.getByRole('alert')).toContainText(reason)
    await expect(dialog).not.toContainText('unpublished')
    await expect(button(p, 'Open sky')).toHaveCount(0)
    label = 'Choose another file'
    await expect(button(p, label)).toBeFocused()
    await unchanged()
    rejections.push(key)
  }
  await choose(p, label, summer)
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog', { name: 'Unsaved sky' })).toBeVisible()
  await click(p, 'Cancel')
  await expect(button(p, 'Open sky')).toBeEnabled()
  await unchanged()
  await click(p, 'Open sky', 'Discard and continue')
  await opened(p, { rejections, protectedStores: 3 })
  expect(await rows(p)).toEqual(before)
})

if (process.env.EMBER_ENGINE === 'chromium') {
  test('Activation cancellation and retry', async ({ page: p }) => {
    const { unchanged, before } = await populate(p)
    // Complete the abandoned read only after the next file is ready.
    await p.evaluate(() => {
      const read = File.prototype.arrayBuffer
      File.prototype.arrayBuffer = async function () {
        File.prototype.arrayBuffer = read
        await new Promise((resolve) =>
          window.addEventListener('finish-read', resolve, { once: true }),
        )
        const result = await read.call(this)
        document.body.dataset.finished = 'true'
        return result
      }
    })
    await choose(p, picker, winter)
    await expect(p.getByRole('status').filter({ hasText: 'Checking scenario file' })).toBeVisible()
    await click(p, 'Cancel')
    await choose(p, picker, summer)
    const selected = p.getByRole('heading', { name: 'PER empirical' })
    await expect(selected).toBeFocused()
    await p.evaluate(() => window.dispatchEvent(new Event('finish-read')))
    await expect(p.locator('body')).toHaveAttribute('data-finished', 'true')
    await expect(selected).toBeFocused()
    await unchanged()

    const mountain = /\/mountain-valley-(?:4096|8192)-[\w-]+\.webp$/
    let attempts = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    await p.route(mountain, async (route) => {
      attempts++
      if (attempts === 1) await gate
      else if (attempts === 2) {
        allowFault(p, route.request().url())
        return route.abort()
      }
      await route.continue()
    })
    try {
      const pending = p.waitForRequest(mountain)
      await click(p, 'Open sky', 'Discard and continue')
      await pending
      await click(p, 'Cancel')
      await expect(button(p, 'Open sky')).toBeEnabled()
      await unchanged()
    } finally {
      release()
    }
    await click(p, 'Open sky', 'Discard and continue')
    await expect(p.getByRole('dialog').getByRole('alert')).toBeVisible()
    expect(attempts).toBe(2)
    await unchanged()
    await click(p, 'Retry', 'Discard and continue')
    await opened(p, {
      staleReadIgnored: true,
      canceled: true,
      failed: true,
      retried: true,
      protectedStores: 3,
    })
    expect(attempts).toBe(3)
    expect(await rows(p)).toEqual(before)
  })

  test('Temporary opening without storage', async ({ page: p }) => {
    await start(p)
    await p.evaluate(() => {
      IDBFactory.prototype.open = function () {
        throw new DOMException('Unavailable', 'SecurityError')
      }
    })
    await click(p, 'Explore', 'My scenarios')
    await expect(p.getByRole('alert')).toContainText(/storage|unavailable/i)
    await choose(p, picker, summer)
    await click(p, 'Open sky')
    await opened(p, { denied: true })
    await click(p, 'Explore')
    await expect(p.getByRole('dialog')).toContainText('Opened from file')
    await expect(button(p, 'Save a copy')).toHaveCount(0)
    await expect(p.getByRole('alert')).toContainText(/storage|unavailable/i)
  })
}
