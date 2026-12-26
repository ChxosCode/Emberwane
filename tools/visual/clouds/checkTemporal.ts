// Local viewer contract. Only the explicit track can opt into consecutive
// samples while paused. Ordinary UI seeks must produce an independent sky.
import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import {
  button,
  change,
  comparisonChecks,
  crossingsAndTouch,
  hash,
  scene,
  select,
  settle,
} from './comparisonChecks.ts'
import type { TemporalProfile, TemporalView } from '../../../src/renderer/clouds/temporal.ts'

const { browser, open, finish, viewport, snap, warnings } = await comparisonChecks('c544b')
const stats = (p: Page) => p.evaluate(() => window.cloudResources!())
const end = (p: Page) => p.evaluate(() => window.temporalTrack!.end())
const series = async (p: Page) => {
  const { utc, view } = await change(p, {})
  const step = async (deg: number, ms = 0, reset = false) => {
    return p.evaluate(
      async (pose) => {
        await window.temporalTrack!.step(pose)
        return window.cloudResources!()
      },
      { view: { ...view, azimuth: view.azimuth + deg }, utcMs: utc + ms, reset },
    )
  }
  return { utc, view, step }
}
async function profiles(p: Page, byte: boolean) {
  await button(p, 'Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  await scene(p, 'CL24')
  await change(p, { split: false, temporalLeft: 'linear', precision: byte ? 'byte' : 'auto' })
  const { step, view, utc } = await series(p)
  const baseline = await hash(p)
  const historySize = 384 * 240 * ((await stats(p)).floating ? 8 : 4)
  const reports = []
  for (const profile of ['detail', 'smooth', 'linear', 'camera', 'sequence', 'wind'] as const) {
    await change(p, { temporalLeft: profile })
    const active = ['camera', 'sequence', 'wind'].includes(profile)
    const first = await step(0, 0, true)
    assert.equal(first.historyBytes, active ? historySize : 0)
    assert.deepEqual(first.historyUsed, [false])
    if (active) assert.equal(await hash(p), baseline, 'Cold image differs from Linear')
    const moving = await step(0.2)
    assert.equal(moving.historyUsed[0], active)
    const warm = await hash(p)
    await end(p)
    const direct = await hash(p)
    assert.equal((await stats(p)).historyUsed[0], false)
    if (active) assert.notEqual(warm, direct, 'Eligible reprojection made no difference')
    else assert.equal(warm, direct)
    await step(0, 0, true)
    await end(p)
    if (active) assert.equal(await hash(p), baseline)
    reports.push({ profile, warm, direct, historySize: first.historyBytes })
  }
  // Subtexel movement fits the guard band. Compare the halves to solo
  // sequences, then expand one half and check that no stale strip survives.
  const cut = byte ? 544 : 736
  async function run(side: TemporalProfile, split: boolean) {
    await change(p, {
      temporalLeft: side,
      temporalRight: 'wind',
      divide: (100 * cut) / viewport.width,
      split,
    })
    await step(0, 0, true)
    return step(0.04, 20)
  }
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  await run('camera', false)
  const left = await part(0, cut)
  await run('wind', false)
  const right = await part(cut, viewport.width - cut)
  const split = await run('camera', true)
  assert.equal(split.historyBytes, historySize * 2)
  assert.deepEqual(split.historyUsed, [true, true])
  assert.equal(await part(0, cut), left, 'Left history crossed the split')
  assert.equal(await part(cut, viewport.width - cut), right, 'Right history crossed the split')
  await change(p, { divide: 24 })
  assert(!(await stats(p)).historyUsed.some(Boolean))
  const moved = await hash(p)
  await end(p)
  assert.equal(await hash(p), moved)
  await change(p, { temporalLeft: 'wind', split: false, divide: 50 })
  await step(0, 0, true)
  assert((await step(0.05, 20)).historyUsed[0])
  assert.equal((await step(0.1, 10)).historyStatus[0], 'Time jump')
  assert.equal((await step(0.1, 300)).historyStatus[0], 'Time jump')
  assert.equal((await step(150, 320)).historyStatus[0], 'Rapid motion')
  await step(0, 0, true)
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  assert.equal((await step(0.1, 20)).historyStatus[0], 'Fresh')
  // Submit edits in the same task as the next pose so that no idle
  // draw can accidentally mask a missing history invalidation.
  await step(0.2, 40)
  const changes = await p.evaluate(async () => {
    const s = window.cloudStudy
    const current = s.settings.field!
    const status = []
    for (const field of [{ ...current, regions: [] }, current]) {
      s.settings.field = field
      await window.temporalTrack!.step({ view: { ...s.view }, utcMs: s.utcMs + 16, reset: false })
      status.push(window.cloudResources!().historyStatus[0])
    }
    return status
  })
  assert.deepEqual(changes, ['Fresh', 'Fresh'])
  await step(0.25, 88)
  await p.setViewportSize({ width: 1200, height: 760 })
  await settle(p)
  assert(!(await stats(p)).historyUsed.some(Boolean))
  await p.setViewportSize(viewport)
  await settle(p)
  await change(p, { historyStrength: 0 })
  await step(0.2, 40)
  assert.equal((await stats(p)).historyStatus[0], 'Disabled')
  await end(p)
  await change(p, { historyStrength: 65 })
  const rates = []
  for (const hz of [30, 60, 120]) {
    for (let i = 0; i <= hz / 10; i++) await step((i * 10) / hz, (i * 1000) / hz, i === 0)
    const before = await hash(p)
    await end(p)
    const paused = await hash(p)
    await p.evaluate(
      async ({ view, utc }) => {
        const s = window.cloudStudy
        s.seek(23000)
        s.view.azimuth += 65
        await s.settle()
        s.seek(utc + 100 - s.scene.startUtcMs)
        Object.assign(s.view, { ...view, azimuth: view.azimuth + 1 })
        await s.settle()
      },
      { view, utc },
    )
    assert.equal(await hash(p), paused)
    rates.push({ hz, before, paused })
  }
  assert.equal(new Set(rates.map((r) => r.paused)).size, 1)
  for (const method of ['off', 'A', 'C'] as const) {
    await change(p, { method })
    const independent = await hash(p)
    assert.equal((await stats(p)).historyBytes, 0)
    await change(p, { temporalLeft: 'camera' })
    assert.equal(await hash(p), independent)
    await change(p, { method: 'B', temporalLeft: 'wind' })
  }
  await p.keyboard.press('h')
  return { reports, rates }
}

async function diagnostics(p: Page) {
  await scene(p, 'CL24')
  await change(p, { temporalLeft: 'linear', temporalRight: 'camera', split: true, divide: 50 })
  const { step } = await series(p)
  await snap(p, 'desktop')
  await button(p, 'Hide controls').click()
  const maps = []
  for (const temporalView of ['weight', 'difference', 'rejected', 'rendered'] as TemporalView[]) {
    await change(p, { temporalView })
    await step(0, 0, true)
    const fresh = await hash(p)
    const warm = await step(0.18)
    assert.deepEqual(warm.historyUsed, [false, true])
    const result = await hash(p)
    assert.notEqual(result, fresh)
    assert.equal(warm.mapBytes, temporalView === 'rendered' ? 0 : 2 * 384 * 240)
    await snap(p, temporalView)
    maps.push({ temporalView, result })
    await end(p)
  }
  assert.equal(new Set(maps.map((m) => m.result)).size, maps.length)
  await change(p, { temporalView: 'final', temporalLeft: 'wind', split: false })
  for (const id of ['CL08', 'CL07']) {
    await scene(p, id)
    const { step } = await series(p)
    await step(0, 0, true)
    const lit = await step(0.05, 12)
    assert.equal(lit.historyStatus[0], 'Transient light', id)
    const image = await hash(p)
    await end(p)
    assert.equal(await hash(p), image)
    if (id === 'CL08') {
      // Cross the end of the flash, rather than just checking the bright
      // part. The last illuminated frame cannot seed an afterimage.
      await step(0, 0, true)
      let recovered = false
      for (let t = 50; t <= 1000; t += 50) {
        const frame = await step(0, t)
        if (frame.historyStatus[0] === 'Transient light') continue
        assert.equal(frame.historyStatus[0], 'Fresh')
        const after = await hash(p)
        await end(p)
        assert.equal(await hash(p), after)
        await snap(p, 'after-flash')
        recovered = true
        break
      }
      assert(recovered, 'Did not exercise the first frame after the flash')
    }
  }
  await p.keyboard.press('h')
  return maps
}

async function journey(p: Page) {
  const b = (name: string) => button(p, name),
    field = (name: string) => select(p, name)
  await scene(p, 'CL24')
  await b('Split view').click()
  await b('Adjust clouds').click()
  await b('Clean comparison').click()
  await expect(field('Left rendering')).toHaveValue('linear')
  await expect(field('Right rendering')).toHaveValue('camera')
  const before = await change(p, {})
  await b('Play camera pan').click()
  await p.waitForFunction(() => window.cloudResources!().historyUsed[1])
  await snap(p, 'pan')
  await b('Stop camera pan').click()
  await expect(b('Play camera pan')).toBeVisible()
  await settle(p)
  assert(!(await stats(p)).historyUsed.some(Boolean))
  assert.equal((await change(p, {})).utc, before.utc)
  await field('History strength').press('Home')
  await expect(field('History strength')).toHaveValue('0')
  await b('Reset history').click()
  await field('Right profile').selectOption('sequence')
  await b('Swap sides').click()
  await expect(field('Left rendering')).toHaveValue('sequence')
  await b('Clean comparison').click()
  await b('Lab').click()
  await snap(p, 'lab')
  await b('Close panel').click()
  await p.evaluate(() => {
    window.cloudStudy.setRate(10)
    window.cloudStudy.toggle()
  })
  await p.waitForFunction(() => window.cloudResources!().historyStatus[1] === 'Fast playback')
  await p.evaluate(() => {
    window.cloudStudy.setRate(1)
  })
  await p.waitForFunction(() => window.cloudResources!().historyUsed[1])
  await p.evaluate(() => window.cloudStudy.toggle())
  await settle(p)
  assert.equal((await stats(p)).historyStatus[1], 'Paused')
  const peaks = await crossingsAndTouch(p, snap, 'temporal')
  return { peaks }
}

try {
  const p = await open(1)
  const normal = await profiles(p, false)
  console.log('Independent and temporal resets, split, cadence and direct seek passed')
  const maps = await diagnostics(p)
  const controls = await journey(p)
  await p.close()
  const q = await open(1.25)
  const reduced = await profiles(q, true)
  await q.close()
  await finish({ normal, reduced, maps, controls })
  console.log(
    'Diagnostics, transient light, fast playback, peak navigation, touch and byte path passed',
    [...warnings],
  )
} finally {
  await browser.close()
}
