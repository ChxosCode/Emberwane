import { strict as assert } from 'node:assert'
import { expect, type Page } from '@playwright/test'
import type { dustStudy } from './dustStatus'
import { dustFrameBytes } from '../../../src/astronomy/comets/dustProtocol.ts'
import { references } from './reference.ts'

type DustWindow = typeof window & { dustStudy: typeof dustStudy }

// Gate only reconstruction requests on this page. Waiting for a slow worker
// by chance would leave the missing-map frame untested on a fast machine.
async function delayDust(p: Page) {
  return p.evaluateHandle(() => {
    const dispatch = Worker.prototype.postMessage
    const jobs: (() => void)[] = []
    Worker.prototype.postMessage = new Proxy(dispatch, {
      apply(send, worker, args) {
        const request = args[0]?.request
        if (request?.id === 'mcnaught' && request.site && Number.isFinite(request.utcMs)) {
          jobs.push(() => Reflect.apply(send, worker, args))
        } else Reflect.apply(send, worker, args)
      },
    })
    return () => {
      Worker.prototype.postMessage = dispatch
      for (const send of jobs) send()
      return jobs.length
    }
  })
}

export async function reviewDust(
  p: Page,
  url: URL,
  snap: (label: string) => Promise<Buffer>,
  rgb: (a: Buffer, b: Buffer, from?: number, to?: number) => Promise<number>,
  verifyFan: (loaded: Buffer, pending: Buffer) => Promise<void>,
) {
  const sky = p.getByLabel('Night sky', { exact: true })
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const menu = (name: string) => p.getByRole('combobox', { name, exact: true })
  const tap = async (...names: string[]) => {
    for (const name of names) await button(name).click()
  }
  const image = async (label: string) => {
    await sky.press('h')
    const frame = await snap('dust-' + label)
    await sky.press('h')
    return frame
  }
  const utc = () => p.evaluate(() => window.cometStudy.utcMs)
  const settle = () => p.evaluate(() => window.cometStudy.settle())
  const jump = async (label: string) => {
    await menu('Jump to').selectOption(label)
    await settle()
  }
  const ready = async () => {
    await settle()
    await p.waitForFunction(() => {
      const d = (window as DustWindow).dustStudy
      return d.ready || d.error
    })
    await settle()
    const stats = await p.evaluate(() => {
      const { ready, count, bytes, error } = (window as DustWindow).dustStudy
      return { ready, count, bytes, error }
    })
    assert.equal(stats.error, '')
    assert(stats.ready && stats.count >= 2 && stats.count <= 4)
    assert.equal(stats.bytes, stats.count * dustFrameBytes)
  }

  const baseline = new URL('?phase=c22', url)
  await p.goto(baseline.href)
  await p.waitForFunction(() => window.cometStudy?.ready)
  await expect(menu('Comet')).toHaveValue('mcnaught')
  assert.equal(await utc(), Date.parse(references.M2.utc))
  assert.equal(await p.evaluate(() => window.cometStudy.settings.mode), 'refined')
  await ready()
  await snap('dust-opening')
  const refined = await image('M2')
  await tap('Split')
  await ready()
  await snap('dust-comparison')
  const split = await image('M2-split')
  await sky.press('e')
  const evolving = await image('M2-evolving')
  assert.equal(await rgb(refined, split, 0, 638), 0, 'Refined left side changed')
  assert.equal(await rgb(evolving, split, 642), 0, 'Evolving right side changed')
  assert((await rgb(refined, evolving)) > 0, 'No change from the template')
  await tap('Compare', 'Historical dust', 'Close panel')
  await ready()
  const historical = await image('M2-historical')
  assert((await rgb(refined, historical)) > 0, 'No visible Hybrid refinement')
  await tap('Compare', 'Refined Hybrid')
  for (const value of ['age', 'synchrones', 'syndynes', 'axes', 'off']) {
    await menu('Dust diagnostic').selectOption(value)
    await ready()
    if (value !== 'off') await snap('dust-M2-' + value)
  }
  await tap('Close panel')
  assert.equal(await rgb(refined, await image('M2-restored')), 0)

  // The same cold M1 frame must be independent of the previous fan.
  // Supersede a pending perihelion seek on the first pass only.
  const coldSeek = async (supersede: boolean) => {
    const release = await delayDust(p)
    try {
      if (supersede) await jump('Perihelion')
      await jump('M1')
      assert.equal(await utc(), Date.parse(references.M1.utc))
      assert(await p.evaluate(() => (window as DustWindow).dustStudy.pending))
      await expect(p.locator('.dust-notice')).toBeVisible()
      if (supersede) await snap('dust-cold-seek')
      return await image(supersede ? 'M1-pending' : 'M1-pending-again')
    } finally {
      assert.equal(await release.evaluate((resume) => resume()), 1)
      await release.dispose()
    }
  }
  const cold = await coldSeek(true)
  await ready()
  const m1 = await image('M1')
  assert((await rgb(cold, m1)) > 0, 'The fan did not arrive')
  await sky.press('o')
  const empty = await image('M1-sky')
  assert((await rgb(cold, empty)) > 0, 'No visible comet during a cold seek')
  await tap('Compare', 'Refined Hybrid', 'Close panel')
  await jump('Perihelion')
  await ready()
  assert.equal(await rgb(cold, await coldSeek(false)), 0, 'Stale dust after a cold seek')
  await ready()
  assert.equal(await rgb(m1, await image('M1-direct')), 0, 'Obsolete worker reply reached M1')
  await jump('M2')
  await ready()
  assert.equal(await rgb(refined, await image('M2-return')), 0)

  for (const hold of ['Hold appearance', 'Hold sky']) {
    await tap('Compare', hold, 'Close panel')
    await jump('M1')
    await ready()
    const held = await image(hold === 'Hold sky' ? 'sky-held' : 'appearance-held')
    assert((await rgb(held, m1)) > 0 && (await rgb(held, refined)) > 0, 'Clock lost ' + hold)
    await tap('Release hold')
    await ready()
    assert.equal(
      await rgb(m1, await image(hold === 'Hold sky' ? 'sky-released' : 'appearance-released')),
      0,
    )
    await jump('M2')
    await ready()
  }

  // Cross an hourly map boundary and land between whole seconds.
  await p.evaluate(() => {
    const s = window.cometStudy
    s.setRate(3600)
    s.seek(s.elapsedMs + 750)
  })
  await ready()
  const target = await utc()
  const direct = await image('direct')
  await p.evaluate(() => {
    const s = window.cometStudy
    s.replayWindow(s.elapsedMs - 3_600_000, s.elapsedMs)
  })
  await p.waitForFunction(() => !window.cometStudy.replaying)
  await ready()
  assert.equal(await utc(), target)
  assert.equal(await rgb(direct, await image('replayed')), 0, 'Replay changed the dust')

  await tap('Location')
  await menu('Reference site').selectOption('M3')
  await tap('Apply location')
  await settle()
  assert.equal(await p.evaluate(() => window.cometStudy.scene.site.name), 'Paranal')
  await jump('M3')
  await ready()
  await image('M3')
  await jump('M4')
  await ready()
  await expect(button('Center head')).toBeDisabled()
  const tail = await image('M4')
  await sky.press('o')
  assert((await rgb(tail, await image('M4-sky'))) > 0, 'The entire tail set with the head')
  await tap('Compare', 'Refined Hybrid', 'Close panel')
  for (const [id, mark] of [
    ['neowise', 'N4'],
    ['hale-bopp', 'H1'],
  ] as const) {
    await menu('Comet').selectOption(id)
    await p.waitForFunction(
      (name) => window.cometStudy.ready && window.cometStudy.scene.history?.id === name,
      id,
    )
    await ready()
    assert.equal(await utc(), Date.parse(references[mark].utc))
    await image(mark)
  }
  // Loading in portrait is distinct from rotating while a camera is parked.
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(baseline.href)
  await p.waitForFunction(() => window.cometStudy?.ready)
  await ready()
  await tap('Sky controls')
  await p.getByLabel('Locate head').check()
  await tap('Close panel')
  const head = await p.locator('.target-ring').boundingBox()
  const controls = await button('Center head').boundingBox()
  assert(
    head && controls && head.x > 0 && head.y + head.height < controls.y,
    'M2 head hidden in portrait',
  )
  await snap('dust-portrait')
  await p.setViewportSize({ width: 1280, height: 800 })

  await p.goto(new URL('?phase=c22r', url).href)
  await p.waitForFunction(() => window.cometStudy?.ready)
  await expect(p).toHaveTitle('Emberwane · Comet study')
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await expect(menu('Comet')).toHaveValue('mcnaught')
  assert.equal(await utc(), Date.parse(references.M2.utc))
  assert.equal(await p.evaluate(() => window.cometStudy.settings.mode), 'refined2')
  await ready()
  await snap('dust-II-opening')
  const candidate = await image('II-M2')
  assert((await rgb(candidate, refined)) > 0, 'Missing McNaught refinement')
  await tap('Split')
  await ready()
  const pair = await image('II-split')
  assert.equal(await rgb(candidate, pair, 0, 638), 0, 'Candidate left side changed')
  assert.equal(await rgb(refined, pair, 642), 0, 'Reference right side changed')
  await tap('Compare')
  await menu('Dust diagnostic').selectOption('primary')
  await tap('Close panel')
  await ready()
  const primary = await image('II-primary')
  assert((await rgb(primary, pair, 0, 638)) > 0, 'Primary-only left the complete candidate visible')
  assert.equal(await rgb(primary, pair, 642), 0, 'Primary-only changed the reference')
  await sky.press('v')
  await ready()
  assert.equal(await rgb(refined, await image('II-reference')), 0, 'C.2.2 reference changed')
  await sky.press('2')
  await ready()
  assert.equal(await rgb(candidate, await image('II-return')), 0, 'Candidate did not return')

  // M3 and M4 share hourly knots. Relocate from M2, then jump to M4
  // directly so the worker must build both missing maps at the new site.
  await tap('Location')
  await menu('Reference site').selectOption('M3')
  await tap('Apply location')
  await ready()
  assert.equal(await p.evaluate(() => window.cometStudy.scene.site.name), 'Paranal')
  // Wait out adjacent prefetch before intercepting the next worker request.
  await p.waitForFunction(() => (window as DustWindow).dustStudy.count === 4)
  const view = () => p.evaluate(() => ({ ...window.cometStudy.view }))
  const beforeJump = await view()
  const release = await delayDust(p)
  let pending: Buffer
  try {
    await jump('M4')
    assert.equal(await utc(), Date.parse(references.M4.utc))
    await expect(button('Center head')).toBeDisabled()
    assert(await p.evaluate(() => (window as DustWindow).dustStudy.pending))
    // Keep the same clock, plasma and coma. Only the dust is missing.
    pending = await image('II-M4-pending')
  } finally {
    assert.equal(await release.evaluate((resume) => resume()), 1)
    await release.dispose()
  }
  await ready()
  assert.equal(await utc(), Date.parse(references.M4.utc))
  assert.deepEqual(await view(), beforeJump)
  await verifyFan(await image('II-M4'), pending)
}
