import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import manifest from '../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { edit, mass, trial } from '../e2e-durability/experiment'
import { nameSky, openSky, rows } from '../e2e/fixtures/workspaceRows'
import { sha256 } from '../tools/release/artifact'
import { serve } from '../tools/release/server'
import {
  click,
  downloadReviewedFile,
  evidence,
  expect,
  importSky,
  readings,
  resume,
  start,
  test,
  type Page,
} from './profile'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function seed(page: Page) {
  const panel = button(page, 'Perseids activity')
  if ((await panel.getAttribute('aria-expanded')) === 'false') await panel.click()
  return page.getByRole('spinbutton', { name: 'Simulation seed', exact: true })
}

// Verify the loaded application, independently of the server's selected directory.
async function load(page: Page, expected: string) {
  const response = page.waitForResponse(/\/assets\/index-[\w-]+\.js$/)
  await Promise.all([response, start(page)])
  const bundle = sha256(await (await response).body())
  expect(bundle).toBe(expected)
  return bundle
}

if (process.env.EMBER_ENGINE === 'chromium') {
  test('Upgrade from 9B.4', async ({ profile }) => {
    const name = 'Summer before update'
    const title = 'August sky'
    const path = join(process.env.EMBER_EXCHANGE_DIR!, 'historical.emberwane.json')
    const { seed: workingSeed, events } = manifest.guidedObservations
    const entry = events.find((e) => e.shower.startsWith('PER.'))!
    const savedSeed = 37
    let server = await serve(process.env.EMBER_PRIOR_DIST!, 0, '/', process.env.EMBER_PRIOR_DIGEST!)
    async function stop() {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw Error('Missing historical address')
      const origin = 'http://127.0.0.1:' + address.port
      const old = await profile.launch(undefined, origin)
      const oldBundle = await load(old, process.env.EMBER_PRIOR_ENTRY!)
      await click(old, 'Explore', 'Watch Perseids', 'Pause', 'Rewind 10 seconds')
      const field = await seed(old)
      await field.fill(String(savedSeed))
      await field.press('Enter')
      await expect(button(old, 'Inspect featured Perseid')).toHaveCount(0)
      await click(old, 'Explore', 'Save current sky')
      await nameSky(old, name)
      const saved = (await rows(old)).skies[0]!
      expect(saved.scenario.sky.seed).toBe(savedSeed)
      // This part of the journey runs against the pinned 9B.4 build, before row Share.
      await click(old, 'Explore', 'My scenarios', 'More actions for ' + name, 'Export saved sky')
      await downloadReviewedFile(old, title, path)
      const bytes = readFileSync(path)
      expect(JSON.parse(bytes.toString('utf8'))).toStrictEqual({
        type: 'emberwane-scenario',
        fileVersion: 1,
        title,
        scenario: saved.scenario,
      })
      await click(old, 'Close library')
      await field.fill(String(workingSeed))
      await field.press('Enter')
      await click(old, 'Inspect featured Perseid', 'Edit experiment')
      await trial(old, 316, true)
      await click(old, 'Close panel', 'Jump to experiment emission peak')
      await button(old, 'Play').focus()
      const before = await readings(old)
      expect(before).toMatchObject({
        Entry: entry.id,
        'Flight model': 'Experiment',
        'Experiment calculation': 'Ready',
        Phase: 'Emission peak',
        'Emitted optical power': expect.stringMatching(/[1-9]/),
        'Received magnitude': expect.stringMatching(/\d+ mag/),
      })
      await click(old, 'Edit experiment')
      await edit(old, -1)
      await expect
        .poll(async () => (await rows(old)).named[0]?.snapshot)
        .toMatchObject({
          kind: 'flight',
          scenario: { sky: { seed: workingSeed } },
          investigation: {
            flight: { trial: { massMg: 316 }, entry: { id: entry.id } },
            drafts: [{ editor: 'experiment', field: 'massMg', text: '-1' }],
          },
        })
      const prior = await rows(old)
      expect(prior.skies).toEqual([saved])
      expect(prior.named).toHaveLength(1)
      expect(prior.named[0]!.owner).toBe(saved.id)
      const checkpoint = prior.named[0]!

      // Neither IndexedDB nor a serialized profile passes through the test runner.
      // Stop the writer and switch the bytes at precisely the same port.
      await profile.close()
      await stop()
      server = await serve(
        process.env.EMBER_DIST!,
        address.port,
        '/',
        process.env.EMBER_CANDIDATE_DIGEST!,
      )
      const current = await profile.launch(undefined, origin)
      const newBundle = await load(current, process.env.EMBER_CANDIDATE_ENTRY!)
      expect(newBundle).not.toBe(oldBundle)
      expect(await rows(current)).toEqual(prior)
      await openSky(current, name)
      await expect(await seed(current)).toHaveValue(String(savedSeed))
      await expect(current.getByLabel('Simulation UTC')).toHaveAttribute(
        'datetime',
        entry.watchStartUtc,
      )
      expect(await rows(current)).toEqual(prior)
      await resume(current, 'Flight', name)
      await expect(mass(current)).toHaveValue('-1')
      await expect(mass(current)).toHaveAccessibleDescription(/Last applied 316 milligrams/)
      await expect(button(current, 'Play')).toBeEnabled()
      expect(await rows(current)).toEqual(prior)
      await mass(current).press('Escape')
      await expect(mass(current)).toHaveValue('316')
      await click(current, 'Close panel')
      await button(current, 'Play').focus()
      const after = await readings(current)
      expect(after).toEqual(before)
      await click(current, 'Edit experiment')
      await trial(current, 710)
      await expect
        .poll(async () => (await rows(current)).named[0])
        .toMatchObject({
          workspaceId: checkpoint.workspaceId,
          owner: saved.id,
          snapshot: {
            investigation: {
              flight: {
                trial: { massMg: 710 },
                previous: { trial: { experiment: { massMg: 710 } } },
              },
              drafts: [],
            },
          },
        })
      await expect(button(current, 'Save underlying sky')).toHaveAttribute(
        'aria-description',
        /^Autosaved /,
      )
      const updated = await rows(current)
      expect(updated.named).toHaveLength(1)
      expect(updated.named[0]!.revision).not.toBe(checkpoint.revision)
      expect(updated.skies).toEqual(prior.skies)
      expect(updated.unnamed).toEqual(prior.unnamed)

      const again = await profile.launch(undefined, origin)
      await load(again, newBundle)
      await resume(again, 'Flight', name)
      await expect(mass(again)).toHaveValue('710')
      expect(await rows(again)).toEqual(updated)

      // The regular candidate origin in this profile has an empty library.
      const empty = { skies: [], named: [], unnamed: [] }
      const recipient = await profile.launch()
      await load(recipient, newBundle)
      expect(new URL(recipient.url()).origin).not.toBe(origin)
      expect(await rows(recipient)).toEqual(empty)
      await importSky(recipient, path)
      await expect(await seed(recipient)).toHaveValue(String(savedSeed))
      await expect(recipient.getByLabel('Simulation UTC')).toHaveAttribute(
        'datetime',
        entry.watchStartUtc,
      )
      expect(await rows(recipient)).toEqual(empty)
      expect(readFileSync(path)).toEqual(bytes)
      evidence({
        oldBundle,
        newBundle,
        historicalSHA256: sha256(bytes),
        savedSeed,
        workingSeed,
        before,
        after,
        draft: '-1',
        updatedMassMg: 710,
        openingUtc: entry.watchStartUtc,
      })
    } finally {
      if (server.listening) await stop()
    }
  })
}
