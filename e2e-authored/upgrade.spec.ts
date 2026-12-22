import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  click,
  expect,
  test,
  start,
  readings,
  resume,
  downloadSky,
  importSky,
  evidence,
  type Page,
} from '../e2e-persistence/profile'
import { trial, mass } from '../e2e-durability/experiment'
import { nameSky, openSky, rows } from '../e2e/fixtures/workspaceRows'
import { serve } from '../tools/release/server'
import { sha256 } from '../tools/release/artifact'
import { specials } from '../tools/release/authoredCases'
import { browserDiagnostics } from '../tools/release/browser'
import { readings as keys } from '../tools/release/replayCases'

async function boot(p: Page, hash: string) {
  const loaded = p.waitForResponse(/\/assets\/index-[\w-]+\.js$/)
  await start(p)
  expect(sha256(await (await loaded).body())).toBe(hash)
}
const dialog = (p: Page) => p.getByRole('dialog')
async function card(p: Page, which: number) {
  await click(p, 'Explore', 'Authored meteors')
  const cards = dialog(p).getByRole('article')
  await expect(cards).toHaveCount(2)
  return cards.nth(which)
}
async function inspect(p: Page, historical = false) {
  await (await card(p, 0)).getByRole('button', { name: 'Inspect', exact: true }).click()
  if (!historical) await click(p, 'Models')
  await click(p, 'Jump to experiment emission peak')
  if (!historical) await click(p, 'Watch')
  const sample = await readings(p)
  const result = Object.fromEntries([...keys, 'Captured UTC'].map((k) => [k, sample[k]]))
  expect(result['Captured UTC']).toBe('2026-08-13 08:18:22.244 UTC')
  expect(result['Received magnitude']).toBe('−2.92 mag')
  return result
}

if (process.env.EMBER_ENGINE === 'chromium') {
  test(specials[0], async ({ profile, browser, baseURL }, info) => {
    const oldBundle = process.env.EMBER_PRIOR_ENTRY!
    const newBundle = process.env.EMBER_CANDIDATE_ENTRY!
    const name = 'Summer lights'
    const copy = 'Summer variation'
    const path = join(process.env.EMBER_AUTHORED_DIR!, 'variation.emberwane.json')
    let server = await serve(process.env.EMBER_PRIOR_DIST!, 0, '/', process.env.EMBER_PRIOR_DIGEST!)
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing historical origin')
    const origin = 'http://127.0.0.1:' + address.port + '/'
    async function stop() {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    try {
      const old = await profile.launch(undefined, origin)
      await boot(old, oldBundle)
      await click(old, 'Explore', 'Inspect a Perseid', 'Edit experiment')
      await trial(old, 316, true)
      await click(old, 'Apply to sky')
      await dialog(old).getByRole('button', { name: 'Apply to sky' }).click()
      await click(old, 'View example sky', 'Explore', 'Authored meteors', 'More', 'Duplicate')
      await dialog(old).getByLabel('Schedule atmospheric entry').selectOption('relative')
      await dialog(old).getByLabel('Seconds from scenario start').fill('15.125')
      await click(old, 'Location')
      await dialog(old).getByLabel('Entry location').selectOption('coordinates')
      await dialog(old).getByLabel('Latitude (°)', { exact: true }).fill('42.2')
      await dialog(old).getByLabel('Longitude (°)', { exact: true }).fill('-88.1')
      await click(old, 'Add duplicate', 'Close meteor dialog', 'Explore', 'Save current sky')
      await nameSky(old, name)
      const before = await inspect(old, true)
      await click(old, 'Edit experiment')
      await trial(old, 710, true)
      await click(old, 'Update meteor')
      await dialog(old).getByRole('button', { name: 'Update meteor' }).click()
      await expect(dialog(old)).toHaveCount(0)
      await trial(old, 880, true)
      await expect
        .poll(async () => (await rows(old)).named[0]?.snapshot.investigation?.flight.trial?.massMg)
        .toBe(880)
      const original = await rows(old)
      const saved = original.skies[0]!
      const events = saved.scenario.meteors!
      expect(events).toMatchObject([
        { version: 1, id: before.Entry, experiment: { massMg: 316 } },
        {
          version: 2,
          role: 'addition',
          placement: { latitudeDeg: 42.2, longitudeDeg: -88.1 },
          time: { kind: 'relative', offsetMs: 15125 },
        },
      ])
      expect(original.named[0]!.snapshot.scenario.meteors![0]!.experiment.massMg).toBe(710)
      await profile.close()
      await stop()
      server = await serve(
        process.env.EMBER_DIST!,
        address.port,
        '/',
        process.env.EMBER_CANDIDATE_DIGEST!,
      )
      const current = await profile.launch(undefined, origin)
      await boot(current, newBundle)
      expect(newBundle).not.toBe(oldBundle)
      expect(await rows(current)).toEqual(original)
      await openSky(current, name)
      expect(await rows(current)).toEqual(original)
      const after = await inspect(current)
      expect(after).toEqual(before)
      await click(current, 'Back to observation')
      await resume(current, 'Flight', name)
      expect(await rows(current)).toEqual(original)
      await expect(mass(current)).toHaveValue('880')
      await click(current, 'View applied version')
      await expect(dialog(current)).toContainText('710 mg')
      await click(current, 'Return to experiment', 'Back to observation')
      await (await card(current, 0)).getByRole('button', { name: 'More', exact: true }).click()
      await click(current, 'Rename')
      await dialog(current).getByRole('textbox', { name: 'Meteor name' }).fill('Summer flash')
      await click(current, 'Save name', 'Close meteor dialog', 'Explore', 'Save a copy')
      await nameSky(current, copy)
      await downloadSky(current, copy, copy, path)
      const bytes = readFileSync(path)
      const version = JSON.parse(bytes.toString('utf8'))
      expect(version).toMatchObject({
        fileVersion: 2,
        scenario: {
          meteors: [
            { name: 'Summer flash', version: 3, id: before.Entry, experiment: { massMg: 710 } },
            events[1],
          ],
        },
      })
      const local = await rows(current)
      expect(local.skies.find((s) => s.id === saved.id)).toEqual(saved)
      expect(local.skies.find((s) => s.name === copy)!.scenario).toEqual(version.scenario)
      await profile.close()
      const fresh = await browser.newContext({ baseURL: baseURL!, reducedMotion: 'reduce' })
      const diagnostics = browserDiagnostics(info, baseURL)
      try {
        const p = await fresh.newPage()
        await diagnostics.observe(p)
        await boot(p, newBundle)
        await importSky(p, path)
        await expect(await card(p, 0)).toContainText('Summer flash')
        await expect(dialog(p)).toContainText('710 mg')
        expect(await rows(p)).toEqual({ skies: [], named: [], unnamed: [] })
      } finally {
        await fresh.close()
        await diagnostics.verify()
      }
      evidence({
        oldBundle,
        newBundle,
        before,
        after,
        saved: 316,
        applied: 710,
        privateTrial: 880,
        ids: events.map((e) => e.id),
        file: sha256(bytes),
      })
    } finally {
      if (server.listening) await stop()
    }
  })
}
