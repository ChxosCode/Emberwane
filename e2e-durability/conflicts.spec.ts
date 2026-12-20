import { createStudy, mass, trial } from './experiment'
import { nameSky, rows } from '../e2e/fixtures/workspaceRows'
import { libraryDatabaseName } from '../src/persistence/databaseName'
import { click, evidence, expect, type Page, resume, start, test } from './profile'

const original = 'Winter crossing'
const variation = 'Second calculation'
const save = (p: Page) => p.getByRole('button', { name: 'Save underlying sky', exact: true })

async function createOriginal(p: Page) {
  await createStudy(p, original)
  const initial = await rows(p)
  expect(initial.named).toHaveLength(1)
  expect(initial.named[0]?.snapshot.investigation?.flight.previous.trial?.experiment.massMg).toBe(
    316,
  )
  return initial
}

async function reopen(p: Page, name: string, mg: number) {
  await start(p)
  await resume(p, 'Flight', name)
  await expect(mass(p)).toHaveValue(String(mg))
  await expect(p.getByRole('button', { name: 'Play', exact: true })).toBeEnabled()
}

test('Competing studies', async ({ profile }) => {
  const initial = await createOriginal(await profile.launch())
  const basis = initial.named[0]!

  // Both tabs explicitly resume before either has attempted a write.
  const first = await profile.launch()
  await reopen(first, original, 316)
  const second = await profile.tab()
  await reopen(second, original, 316)
  expect(await rows(second)).toEqual(initial)

  await trial(first, 710)
  await expect
    .poll(
      async () =>
        (await rows(first)).named[0]?.snapshot.investigation?.flight.previous.trial?.experiment
          .massMg,
    )
    .toBe(710)
  const winner = await rows(first)
  expect(winner.named[0]?.workspaceId).toBe(basis.workspaceId)
  expect(winner.named[0]?.revision).not.toBe(basis.revision)
  expect(winner.skies).toEqual(initial.skies)

  await trial(second, 880)
  await click(second, 'Review work')
  await expect(second.getByRole('dialog')).toContainText(original)
  expect(await rows(second)).toEqual(winner)
  await click(second, 'Save current work as a copy')
  await nameSky(second, variation)
  const both = await rows(second)
  expect(both.unnamed).toHaveLength(0)
  expect(both.skies).toHaveLength(2)
  expect(both.named).toHaveLength(2)
  expect(both.skies).toContainEqual(initial.skies[0])
  expect(both.named).toContainEqual(winner.named[0])
  const copy = both.skies.find((s) => s.name === variation)!
  const fork = both.named.find((work) => work.owner === copy.id)!
  expect(fork.workspaceId).not.toBe(basis.workspaceId)
  expect(fork.snapshot.investigation?.flight.entry).toEqual(
    basis.snapshot.investigation?.flight.entry,
  )
  expect(fork.snapshot.investigation?.flight.trial?.massMg).toBe(880)

  const restarted = await profile.launch()
  await reopen(restarted, original, 710)
  await reopen(await profile.tab(), variation, 880)
  expect(await rows(restarted)).toEqual(both)
  evidence({ initialMg: 316, winnerMg: 710, copyMg: 880, workspaces: both.named.length })
})

test('Aborted write', async ({ profile }) => {
  const p = await profile.launch()
  const initial = await createOriginal(p)
  // Keep aborting even if hiding this page triggers another flush at shutdown.
  // Only intervene after a real checkpoint put succeeds, before commit.
  await save(p).evaluate((button, name) => {
    const data = document.documentElement.dataset
    // A transient success followed by a failure would also mislead people.
    const watch = new MutationObserver(() => {
      if (button.getAttribute('aria-description')?.startsWith('Autosaved '))
        data.falseSuccess = 'true'
    })
    watch.observe(button, { attributeFilter: ['aria-description'] })
    IDBObjectStore.prototype.put = new Proxy(IDBObjectStore.prototype.put, {
      apply(write, store: IDBObjectStore, args) {
        const request = Reflect.apply(write, store, args)
        const tx = store.transaction
        if (store.name === 'workspaces' && tx.db.name === name) {
          request.addEventListener('success', () => {
            tx.addEventListener('abort', () => {
              data.aborts = String(Number(data.aborts ?? 0) + 1)
            })
            tx.abort()
          })
        }
        return request
      },
    })
  }, libraryDatabaseName)
  await trial(p, 710)
  const retry = p.getByRole('button', { name: 'Retry autosave' })
  await expect(retry).toBeEnabled()
  await expect(save(p)).toHaveAttribute('aria-description', /could not be autosaved/)
  const aborted = async () => Number(await p.locator('html').getAttribute('data-aborts'))
  const failures = await aborted()
  expect(failures).toBeGreaterThan(0)
  await retry.click()
  await expect.poll(aborted).toBeGreaterThan(failures)
  await expect(retry).toBeEnabled()
  await expect(save(p)).toHaveAttribute('aria-description', /could not be autosaved/)
  await expect(mass(p)).toHaveValue('710')
  await expect(p.locator('html')).not.toHaveAttribute('data-false-success', 'true')
  expect(await rows(p)).toEqual(initial)
  const aborts = await aborted()

  const restarted = await profile.launch()
  await reopen(restarted, original, 316)
  expect(await rows(restarted)).toEqual(initial)
  evidence({ aborts, rejectedMg: 710, recoveredMg: 316 })
})
