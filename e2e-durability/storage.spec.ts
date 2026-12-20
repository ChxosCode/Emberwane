import { createStudy } from './experiment'
import { measureCheckpoints } from '../e2e/fixtures/checkpointTransactions'
import { nameSky, rows } from '../e2e/fixtures/workspaceRows'
import { click, test, expect, evidence, resume, start, type Page } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const commits = (p: Page) => p.locator('html').getAttribute('data-checkpoint-commits').then(Number)
const title = (n: number) => 'Trial ' + n

test('Idle playback', async ({ profile }) => {
  const p = await profile.launch()
  await measureCheckpoints(p)
  await start(p)
  await p.keyboard.press('t')
  await expect.poll(() => commits(p)).toBe(1)
  const stored = await rows(p)
  const duration = await p.locator('html').getAttribute('data-checkpoint-duration')
  expect(duration).toMatch(/^\d+\.\d$/)
  const transactionMs = Number(duration)
  const next = await profile.launch()
  await measureCheckpoints(next)
  const epoch = new Date('2026-01-01T00:00:00Z')
  await next.clock.install({ time: epoch })
  await start(next)
  await resume(next, 'Observation')
  await expect(button(next, 'Play')).toBeVisible()
  await next.clock.fastForward(6000)
  expect(await commits(next)).toBe(0)
  await click(next, 'Play')
  await next.clock.fastForward(60_000)
  await next.clock.fastForward(2000)
  expect(await commits(next)).toBe(0)
  expect(await rows(next)).toEqual(stored)
  await click(next, 'Pause')
  await expect.poll(() => commits(next)).toBe(1)
  const paused = (await rows(next)).unnamed[0]!
  expect(paused.workspaceId).toBe(stored.unnamed[0]!.workspaceId)
  expect(
    paused.snapshot.observation.utcMs - stored.unnamed[0]!.snapshot.observation.utcMs,
  ).toBeGreaterThanOrEqual(62_000)
  evidence({ transactionMs, passiveSeconds: 62, idleWrites: 0, pauseWrites: 1 })
})

// Time the click event through the appearance of all enabled actions in the
// DOM. Exclude Playwright's locator polling. These are measurements, not budgets.
async function elapsed(p: Page, label: string, selector: string, count: number) {
  const target = button(p, label)
  await target.evaluate(
    (el, { selector, count, label }) => {
      el.addEventListener(
        'click',
        () => {
          performance.mark('browse-start')
          const observer = new MutationObserver(() => {
            if (document.querySelectorAll(selector).length !== count) return
            observer.disconnect()
            performance.measure(label, 'browse-start')
          })
          observer.observe(document.body, { subtree: true, childList: true, attributes: true })
        },
        { capture: true, once: true },
      )
    },
    { selector, count, label },
  )
  await target.click()
  await expect(p.locator(selector)).toHaveCount(count)
  return p.evaluate(
    (key) => Number(performance.getEntriesByName(key).at(-1)!.duration.toFixed(1)),
    label,
  )
}

test('Library growth', async ({ profile }) => {
  test.setTimeout(240_000)
  let app = await profile.launch()
  await createStudy(app, title(1))
  const measurements = []
  let size = 1
  for (const count of [1, 25, 100]) {
    // Each copy has a distinct owner and workspace, with a real Flight trial.
    while (size < count) {
      await click(app, 'Save underlying sky', 'Save a copy')
      await nameSky(app, title(++size))
    }
    const stored = await rows(app)
    expect(stored.unnamed).toHaveLength(0)
    expect(stored.named).toHaveLength(count)
    expect(stored.skies).toHaveLength(count)
    expect(new Set(stored.named.map((w) => w.workspaceId)).size).toBe(count)
    expect(stored.named.every((w) => w.snapshot.investigation?.flight.trial?.massMg === 316)).toBe(
      true,
    )
    app = await profile.launch()
    await measureCheckpoints(app)
    await start(app)
    const exploreMs = await elapsed(
      app,
      'Explore',
      'dialog[open] button[aria-label^="Resume work · Flight"]:enabled',
      1,
    )
    await expect(button(app, 'Resume work · Flight · ' + title(count))).toBeEnabled()
    const libraryMs = await elapsed(
      app,
      'My scenarios',
      'dialog[open] [data-resume]:enabled',
      count,
    )
    await click(app, 'Resume Flight · ' + title(count))
    await expect(app.getByRole('dialog')).toHaveCount(0)
    await expect(app.getByRole('spinbutton', { name: 'Mass', exact: true })).toHaveValue('316')
    expect(await commits(app)).toBe(0)
    expect(await rows(app)).toEqual(stored)
    measurements.push({
      count,
      exploreMs,
      libraryMs,
      checkpointBytes: Buffer.byteLength(JSON.stringify(stored.named[0])),
      totalCheckpointBytes: stored.named.reduce(
        (bytes, w) => bytes + Buffer.byteLength(JSON.stringify(w)),
        0,
      ),
    })
  }
  evidence({ measurements })
})
