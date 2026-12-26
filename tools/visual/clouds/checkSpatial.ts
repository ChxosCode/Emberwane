import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import {
  crossingsAndTouch,
  comparisonChecks,
  button,
  select,
  change,
  settle,
  hash,
  scene,
} from './comparisonChecks.ts'
import type { SpatialChoice } from '../../../src/renderer/clouds/spatial.ts'
import { control, candidate, views } from './spatial.ts'
import { profiles } from './spatialTiming.ts'

const { browser, open, finish, viewport, snap, warnings } = await comparisonChecks('c544a')
const stats = async (p: Page) => {
  await settle(p)
  return p.evaluate(() => window.cloudResources!())
}
async function pairs(p: Page, byte: boolean) {
  await button(p, 'Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  const cut = byte ? 544 : 736
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  const reports = []
  const cases: [string, SpatialChoice, SpatialChoice][] = [
    ['CL24', control, candidate],
    ['CL31', profiles.direction, { ...profiles.refine, width: 320 }],
    ['CL33', profiles.edge, profiles.midpoint],
    ['CL23', control, profiles.radiant],
  ]
  for (const [id, left, right] of cases) {
    await scene(p, id)
    const set = (spatialLeft: SpatialChoice, split: boolean) =>
      change(p, {
        split,
        spatialMode: 'combined',
        spatialLeft,
        spatialRight: right,
        divide: (100 * cut) / viewport.width,
        precision: byte ? 'byte' : 'auto',
        method: 'B',
        spatialView: 'final',
      })
    const at = await set(left, false)
    const a = await part(0, cut),
      solo = await hash(p)
    assert.deepEqual(await set(right, false), at)
    const b = await part(cut, viewport.width - cut)
    assert.notEqual(await hash(p), solo, id + ' inactive comparison')
    assert.deepEqual(await set(left, true), at)
    assert.equal(await part(0, cut), a, id + ' left vs solo')
    assert.equal(await part(cut, viewport.width - cut), b, id + ' right vs solo')
    const split = await hash(p),
      r = await stats(p)
    assert.deepEqual(r.widths, [left.width, right.width])
    assert.equal(r.diffuseFormat, byte || !r.floatSupported ? 'RGBA8' : 'RGBA16F')
    await p.evaluate(async () => {
      const s = window.cloudStudy
      s.seek(63000)
      s.view.azimuth += 139
      await s.settle()
      s.resetView()
      s.seek(s.scene.peakMs)
      await s.settle()
    })
    assert.equal(await hash(p), split, id + ' direct seek or reversal')
    reports.push({ id, left, right, a, b, split, resources: r })
  }
  const filters = await p.evaluate(() => window.probeSpatialFilter!())
  for (const f of filters) {
    for (const row of f.values) {
      const { edge, uniform, faint, transmission } = row
      assert(Math.abs(uniform - (f.floating ? 0.25 : (128 / 255) ** 2)) < 0.0002, JSON.stringify(f))
      assert(Math.abs(edge + transmission - 1) < 0.005, JSON.stringify(f))
      assert(
        edge >= 0 &&
          edge <= 1 &&
          transmission >= 0 &&
          transmission <= 1 &&
          faint >= 0 &&
          faint <= 0.0011,
      )
    }
    assert(f.values[0]!.edge > 0.49 && f.values[0]!.edge < 0.51)
  }
  await scene(p, 'CL24')
  for (const method of ['C', 'A', 'off'] as const) {
    await change(p, { method, split: false, spatialLeft: control })
    const before = await hash(p)
    await change(p, { spatialLeft: { ...candidate, glow: 'radiant' } })
    assert.equal(await hash(p), before, 'Unmatched ' + method)
    assert.equal((await stats(p)).noiseBytes, 0)
  }
  await change(p, { method: 'B', spatialLeft: profiles.midpoint })
  const midpoint = await hash(p)
  await change(p, { spatialLeft: { ...control, pattern: 'blue', jitter: 0 } })
  assert.equal(await hash(p), midpoint, 'Zero jitter')
  assert.equal((await stats(p)).noiseBytes, 0)
  await change(p, { spatialLeft: control })
  const linear = await hash(p)
  await change(p, { spatialLeft: { ...profiles.edge, strength: 0 } })
  assert.equal(await hash(p), linear, 'Zero filter weight')
  await change(p, { spatialLeft: control, split: true, spatialRight: candidate, divide: 50 })
  if (!byte) {
    for (const spatialView of Object.keys(views) as (keyof typeof views)[]) {
      await change(p, {
        spatialView,
        method: spatialView === 'transmission' ? 'A' : 'B',
        spatialRight: spatialView === 'refined' ? profiles.refine : candidate,
      })
      await snap(p, 'CL24-' + spatialView)
    }
    await change(p, { method: 'B', spatialView: 'final', spatialRight: candidate })
  }
  await p.keyboard.press('h')
  return { filters, reports }
}
async function controls(p: Page) {
  const b = (name: string) => button(p, name),
    field = (name: string) => select(p, name)
  await snap(p, 'desktop')
  const snapshot = () => change(p, {})
  const parked = await snapshot()
  assert.deepEqual((await stats(p)).widths, [512, 384])
  const slider = p.getByRole('slider', { name: 'Comparison divider' })
  await slider.press('ArrowRight')
  await b('Swap sides').press('Enter')
  assert.deepEqual((await stats(p)).widths, [384, 512])
  await b('Swap sides').click()
  await field('Comparison mode').selectOption('placement')
  await field('Right rendering').selectOption('direction')
  assert.equal((await stats(p)).noiseBytes, 0)
  await b('Adjust clouds').click()
  await field('Right jitter').press('Home')
  await expect(field('Right jitter')).toHaveValue('0')
  await field('Right pattern').selectOption('midpoint')
  await expect(field('Right jitter')).toBeDisabled()
  await field('Comparison mode').selectOption('reconstruction')
  await field('Right filter').selectOption('refine')
  await field('Right strength').press('End')
  await field('Right sensitivity').press('Home')
  await field('Comparison mode').selectOption('resolution')
  await field('Left resolution').selectOption('320')
  await field('Right resolution').selectOption('448')
  assert.deepEqual((await stats(p)).widths, [320, 448])
  await b('Clean comparison').click()
  assert.deepEqual(await snapshot(), parked)
  for (const path of ['pan', 'vertical', 'diagonal', 'zoom', 'seam', 'zenith']) {
    await field('Camera path').selectOption(path)
    await b('Next camera step').click()
    await settle(p)
    const pose = await snapshot()
    assert.equal(pose.utc, parked.utc)
    assert.notDeepEqual(pose.view, parked.view)
    await field('Camera step').press('End')
    if (path === 'diagonal') assert.deepEqual((await snapshot()).view, parked.view)
    await b('Restore camera').click()
    assert.deepEqual(await snapshot(), parked)
  }
  await b('Lab').click()
  await expect(p.locator('aside')).toContainText('512 / 384')
  await snap(p, 'lab')
  await b('Close panel').click()
  await scene(p, 'CL23')
  await field('Comparison mode').selectOption('glow')
  await field('Right rendering').selectOption('luminous')
  await b('Adjust clouds').click()
  for (const t of [0, 28, 8]) {
    await b(t + ' s').click()
    await settle(p)
    assert.deepEqual(
      await p.evaluate(() => [window.cloudStudy.elapsedMs, window.cloudStudy.playing]),
      [1000 * t, false],
    )
  }
  await b('Clean comparison').click()
  await b('Close panel').click()
  await p.keyboard.press('t')
  assert.equal((await stats(p)).noiseBytes, 0)
  await p.keyboard.press('o')
  assert.equal((await stats(p)).bytes, 0)
  await p.keyboard.press('b')
  assert.equal((await stats(p)).noiseBytes, 4096)
  const peaks = await crossingsAndTouch(p, snap, true)
  return { peaks }
}
try {
  const p = await open(1)
  const normal = await pairs(p, false)
  console.log('Split, direct seek, filters and diagnostics passed')
  const journey = await controls(p)
  await p.close()
  const q = await open(1.25)
  const reduced = await pairs(q, true)
  await q.close()
  await finish({ normal, reduced, journey })
  console.log('Camera, linked comparisons, peak navigation, touch and byte path passed', [
    ...warnings,
  ])
} finally {
  await browser.close()
}
