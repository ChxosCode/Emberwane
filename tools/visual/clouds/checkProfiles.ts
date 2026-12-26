// Run independently of GPU benchmarks. The frame hashes compare images from
// one browser and precision path, never different engines or machines.
import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { withRegions } from './lab.ts'
import {
  button,
  change,
  comparisonChecks,
  hash,
  scene,
  select,
  settle,
} from './comparisonChecks.ts'
import type { BenchmarkProfile as Profile } from './profiles.ts'

const { browser, open, finish, viewport, snap, warnings } = await comparisonChecks('c545')
const stats = async (p: Page) => {
  await settle(p)
  return p.evaluate(() => window.cloudResources!())
}
const widths = { detail: 512, linear: 384, smooth: 384, balanced: 448 } satisfies Record<
  Profile,
  number
>

// These timings include the viewer's settling frames. They measure wall
// time to a settled view and must not be added to the steady GPU estimates.
async function firstUse(p: Page) {
  const original = await change(p, {})
  assert(original.weather && !original.weather.regions.length)
  const placed = withRegions(original.weather, original.view, original.utc, 1)
  const elapsed = await p.evaluate(async (placed) => {
    const s = window.cloudStudy
    const untouched = s.settings.field!
    const readings: { action: string; ms: number; bytes: number }[] = []
    const measure = async (action: string) => {
      const start = performance.now()
      await s.settle()
      readings.push({
        action,
        ms: performance.now() - start,
        bytes: window.cloudResources!().bytes,
      })
    }
    for (const pass of ['first', 'repeat']) {
      for (const key of ['smooth', 'balanced', 'linear', 'detail'] as const) {
        s.settings.profileLeft = key
        await measure(pass + ' switch to ' + key)
      }
      s.settings.field = placed
      await measure(pass + ' placement')
      s.settings.field = untouched
      await measure(pass + ' remove placement')
    }
    return readings
  }, placed)
  assert.deepEqual(await change(p, {}), original)
  assert.deepEqual(
    elapsed.slice(0, 6).map((r) => r.bytes),
    elapsed.slice(6).map((r) => r.bytes),
  )
  return elapsed
}

async function pairs(p: Page, byte: boolean) {
  await button(p, 'Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  // At 1.25× use a divider on an exact device pixel, including both
  // edges of the cut. Any overlap or stale texel changes the half hash.
  const cut = byte ? 544 : 736
  const part = async (x: number, width: number) =>
    sha256(await p.screenshot({ clip: { x, y: 0, width, height: viewport.height } }))
  const reports = []
  const cases: [string, Profile, Profile][] = [
    ['CL03', 'linear', 'smooth'],
    ['CL24', 'balanced', 'detail'],
    ['CL31', 'smooth', 'balanced'],
    ['CL29', 'linear', 'detail'],
    ['CL33', 'detail', 'linear'],
    ['CL34', 'balanced', 'smooth'],
  ]
  for (const [id, left, right] of cases) {
    await scene(p, id)
    const set = (profileLeft: Profile, split: boolean) =>
      change(p, {
        profileLeft,
        profileRight: right,
        split,
        divide: (100 * cut) / viewport.width,
        precision: byte ? 'byte' : 'auto',
        method: 'B',
        profileView: 'final',
      })
    const at = await set(left, false)
    assert.equal(at.field, id === 'CL03' ? 'sculpted' : 'specialized')
    const a = await part(0, cut)
    assert.deepEqual(await set(right, false), at)
    const b = await part(cut, viewport.width - cut)
    assert.deepEqual(await set(left, true), at)
    const r = await stats(p)
    assert.equal(r.diffuseFormat, byte || !r.floatSupported ? 'RGBA8' : 'RGBA16F')
    assert.equal(r.historyBytes, 0)
    assert.deepEqual(r.widths, [widths[left], widths[right]])
    assert.equal(await part(0, cut), a, id + ' left vs solo')
    assert.equal(await part(cut, viewport.width - cut), b, id + ' right vs solo')
    const split = await hash(p)
    if (id === 'CL29') await snap(p, byte ? 'moonless-byte' : 'moonless-auto')
    await p.evaluate(async () => {
      const s = window.cloudStudy
      s.view.azimuth += 89
      s.seek(32000)
      await s.settle()
      s.resetView()
      s.seek(s.scene.peakMs)
      await s.settle()
    })
    assert.equal(await hash(p), split, id + ' rewind')
    reports.push({ id, left, right, a, b, split, resources: r })
  }
  await scene(p, 'CL23')
  await change(p, { split: false })
  const diagnostics = []
  for (const profileView of [
    'raw',
    'rendered',
    'sources',
    'samples',
    'transmission',
    'final',
  ] as const) {
    await change(p, { profileView, method: profileView === 'transmission' ? 'A' : 'B' })
    diagnostics.push({ profileView, hash: await hash(p) })
    if (!byte) await snap(p, profileView)
  }
  assert.equal(new Set(diagnostics.map((v) => v.hash)).size, diagnostics.length)
  for (const method of ['C', 'A', 'off'] as const) {
    await change(p, { method, profileLeft: 'linear' })
    const reference = await hash(p)
    await change(p, { profileLeft: 'detail' })
    assert.equal(await hash(p), reference, method + ' must be independent of profile')
  }
  assert.equal((await stats(p)).bytes, 0)
  await change(p, { method: 'B', profileRight: 'smooth', divide: 50 })
  await p.keyboard.press('h')
  return { reports, diagnostics }
}

async function allocation(p: Page) {
  const records = []
  for (const size of [
    viewport,
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    viewport,
  ]) {
    await p.setViewportSize(size)
    await settle(p)
    const dimensions = await p
      .locator('canvas[aria-label="Night sky"]')
      .evaluate((c: HTMLCanvasElement) => ({ width: c.width, height: c.height }))
    for (const profileLeft of ['detail', 'linear', 'smooth', 'balanced'] as const) {
      await change(p, { profileLeft })
      const r = await stats(p)
      assert.deepEqual(r.widths, [widths[profileLeft]])
      assert.equal(r.skyBytes, 4 * dimensions.width * dimensions.height)
      assert.equal(r.targets, 1)
      assert.equal(
        r.bytes,
        r.skyBytes + r.diffuseBytes + r.densityBytes + r.noiseBytes + r.boundsBytes,
      )
      records.push({ size, dimensions, profileLeft, bytes: r.bytes })
    }
    await change(p, { method: 'off' })
    assert.equal((await stats(p)).bytes, 0)
    await change(p, { method: 'B' })
  }
  assert.deepEqual(records.slice(0, 4), records.slice(-4), 'Retained targets after resize cycle')
  return records
}

async function blindReview(p: Page) {
  const b = (name: string) => button(p, name)
  const field = (name: string) => select(p, name)
  const summary = p.getByRole('region', { name: 'Session summary' })
  const divider = p.getByRole('slider', { name: 'Comparison divider' })
  await scene(p, 'CL24')
  const before = await change(p, {})
  await b('Adjust clouds').click()
  await b('Compare').click()
  await b('Pin solo profile').click()
  await expect(field('Rendering')).toBeDisabled()
  await b('Pin solo profile').click()
  await expect(field('Rendering')).toBeEnabled()
  await b('Close panel').click()
  await b('Split view').click()
  await divider.press('ArrowRight')
  await expect(divider).toHaveAttribute('aria-valuenow', '51')
  await b('Adjust clouds').click()
  await b('Compare').click()
  await b('Pin left profile').click()
  await expect(field('Left rendering')).toBeDisabled()
  await field('Right profile').selectOption('balanced')
  await b('Swap sides').press('Enter')
  await expect(field('Right profile')).toBeDisabled()
  await expect(field('Right rendering')).toHaveValue('detail')
  await expect(b('Pin right profile')).toHaveAttribute('aria-pressed', 'true')
  assert.deepEqual((await stats(p)).widths, [448, 512])
  assert.deepEqual(await change(p, {}), before)
  await snap(p, 'pinned')
  await b('Weather').click()
  await field('Generated coverage').press('ArrowRight')
  const edited = await change(p, {})
  assert.equal(edited.weather?.low.coverage, before.weather!.low.coverage + 1)
  await b('Compare').click()
  await b('Start blind comparison').click()
  async function concealed() {
    await expect(summary).toBeHidden()
    await expect(b('Prefer A')).toBeVisible()
    await expect(b('Lab')).toBeDisabled()
    await expect(field('Diagnostic view')).toBeHidden()
    await expect(field('Left rendering')).toBeHidden()
    await expect(b('Pin right profile')).toBeHidden()
    const exposed =
      /\b(Detail|Smooth|Linear|Balanced)\s*(?:·\s*)?(384|448|512)\b|\b(384|448|512) px/i
    assert.doesNotMatch(await p.locator('main').ariaSnapshot(), exposed)
    assert.doesNotMatch(await p.locator('main').innerText(), exposed)
  }
  await concealed()
  await expect(divider).toHaveAttribute('aria-valuetext', /^A .*B /)
  const pair = (await stats(p)).widths
  assert.deepEqual([...pair].sort(), [448, 512])
  await snap(p, 'blind')
  await b('Swap sides').click()
  await expect(divider).toHaveAttribute('aria-valuetext', /^B .*A /)
  await b('Close comparison').click()
  assert.deepEqual((await stats(p)).widths, [pair[1]])
  await b('Swap sides').click()
  assert.deepEqual((await stats(p)).widths, [pair[0]])
  await b('Split view').click()
  await b('Swap sides').click()
  assert.deepEqual(await change(p, {}), edited)
  await p.evaluate(() => window.cloudStudy.seek(900))
  await b('Replay last 15 seconds').click()
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await p.waitForFunction(() => !window.cloudStudy.replaying)
  await expect(divider).toHaveAttribute('aria-valuetext', /^B .*A /)
  assert.deepEqual(
    await p.evaluate(() => [window.cloudStudy.elapsedMs, window.cloudStudy.playing]),
    [900, false],
  )
  await b('Prefer A').click()
  const entries = summary.getByRole('listitem')
  await expect(entries).toHaveCount(1)
  await expect(entries.first()).toContainText('CL24')
  await expect(entries.first()).toContainText(pair[0] === 512 ? 'A Detail 512' : 'A Balanced 448')
  await expect(entries.first()).toContainText('Prefer A')
  await expect(b('Reveal without voting')).toBeHidden()
  for (const vote of ['No preference', 'Reveal without voting']) {
    await b('Start blind comparison').click()
    await concealed()
    await b(vote).click()
  }
  await expect(entries).toHaveCount(3)
  await expect(summary).toContainText('No preference')
  await expect(summary).toContainText('Skipped')
  await b('Start blind comparison').click()
  await field('Scene').selectOption('CL04')
  await p.waitForFunction(() => window.cloudStudy.ready && window.cloudStudy.scene.id === 'CL04')
  await concealed()
  await b('Prefer B').click()
  await expect(entries).toHaveCount(4)
  await expect(entries.first()).toContainText('CL04')
  await expect(entries.first()).toContainText('Prefer B')
  const votes = await entries.allTextContents()
  await summary.scrollIntoViewIfNeeded()
  await snap(p, 'summary')
  await p.locator('button[aria-label^="Pin "][aria-pressed="true"]').click()
  await b('Close panel').click()
  return votes
}

async function crossings(p: Page) {
  const b = (name: string) => button(p, name)
  const peaks = []
  for (const id of ['CL06', 'CL22']) {
    await scene(p, id)
    await change(p, { profileLeft: 'detail', profileRight: 'linear', split: true })
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Measure meteor').click()
    await expect(b('Cloudy peak')).toBeEnabled()
    const times = []
    for (const label of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
      const utc = Number(await b(label).getAttribute('data-utc'))
      await b(label).click()
      await settle(p)
      assert.deepEqual(
        await p.evaluate(() => [window.cloudStudy.utcMs, window.cloudStudy.playing]),
        [utc, false],
      )
      times.push(utc)
    }
    assert.equal(times[2]! - times[1]!, id === 'CL06' ? -3.25 : -78.15625)
    const readings = p.locator('aside .ui-readings').filter({ hasText: 'Cloudy peak' })
    const result = await readings.innerText()
    await b('Swap sides').click()
    await b('Compare').click()
    await select(p, 'Right profile').selectOption('smooth')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(times[2]))
    assert.equal(await readings.innerText(), result)
    await b('Step forward').tap()
    assert.equal((await change(p, {})).utc, times[2]! + 10)
    await p.keyboard.press('[')
    assert.equal((await change(p, {})).utc, times[2])
    await snap(p, id + '-peak')
    await b('Weather').click()
    await select(p, 'Weather seed').fill('500224')
    await select(p, 'Weather seed').press('Enter')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveCount(0)
    await b('Close panel').click()
    peaks.push({ id, times, result })
  }
  return peaks
}

// A cloud with no generated weather must still attenuate the centered
// beam. An overlapping clearing wins even when another cloud is added.
async function regions(p: Page) {
  await scene(p, 'CL12')
  assert.equal((await stats(p)).bytes, 0)
  // Compare the empty-deck diagnostics at one sky patch clear of the HUD.
  // Empty rays take zero samples and transmit the entire background.
  const patch = async (profileView: 'samples' | 'sources' | 'rendered' | 'transmission') => {
    await change(p, { method: profileView === 'transmission' ? 'A' : 'B', profileView })
    return sha256(await p.screenshot({ clip: { x: 200, y: 135, width: 40, height: 40 } }))
  }
  const zero = await patch('samples')
  assert.equal(await patch('sources'), zero)
  const open = await patch('transmission')
  assert.notEqual(zero, open)
  assert.equal(await patch('rendered'), open)
  await change(p, { profileView: 'final', method: 'B' })
  assert.equal((await stats(p)).bytes, 0)
  const b = (name: string) => button(p, name)
  const add = async (name: string) => {
    await b('Regions').click()
    await b(name).click()
    await p.keyboard.press('Enter')
    await expect(b('Close panel')).toBeVisible()
  }
  const center = async () => {
    await b('Readings').click()
    await b('Read sky at center').click()
    const transmission = p.locator('aside dt:text-is("Cloud transmission") + dd')
    await expect(transmission).toContainText('%')
    return transmission.innerText()
  }
  await b('Adjust clouds').click()
  await add('Add cloud')
  const blocked = await center()
  assert.notEqual(blocked, '100.00%')
  await add('Clear a gap')
  await select(p, 'Follow layer wind').uncheck()
  for (let i = 0; i < 6; i++) await add('Add cloud')
  await expect(b('Add cloud')).toBeDisabled()
  const field = (await change(p, {})).weather!
  assert.equal(field.regions.length, 8)
  assert.equal(field.regions[1]!.drift, false)
  assert.equal(field.regions.at(-1)!.drift, true)
  const clear = await center()
  assert.equal(clear, '100.00%')
  await b('Swap sides').click()
  assert.deepEqual((await change(p, {})).weather, field)
  await b('Close panel').click()
  return { blocked, clear }
}

async function controls(p: Page) {
  const b = (name: string) => button(p, name)
  await scene(p, 'CL32')
  await change(p, { profileLeft: 'smooth', profileRight: 'detail', split: true, divide: 50 })
  const before = await change(p, {})
  await b('Adjust clouds').click()
  await b('Compare').click()
  for (const path of ['pan', 'diagonal', 'zoom', 'seam', 'zenith']) {
    await select(p, 'Camera path').selectOption(path)
    await b('Next camera step').click()
    const next = await change(p, {})
    assert.equal(next.utc, before.utc)
    assert.notDeepEqual(next.view, before.view)
    await b('Restore camera').click()
    assert.deepEqual(await change(p, {}), before)
  }
  await b('Lab').click()
  const panel = p.locator('aside')
  await expect(panel).toContainText('384 × 240 / 512 × 320')
  await expect(b('Measure passes')).toBeDisabled()
  await b('Play').click()
  await expect(panel).toContainText(/\d+\.\d \/ s · .* ms p95/, { timeout: 15000 })
  await snap(p, 'lab')
  await b('Pause').click()
  await b('Close comparison').click()
  await settle(p)
  const timerSupported = await p
    .locator('canvas[aria-label="Night sky"]')
    .evaluate(
      (c: HTMLCanvasElement) =>
        !!c.getContext('webgl2')?.getExtension('EXT_disjoint_timer_query_webgl2'),
    )
  await b('Measure passes').click()
  await expect(panel).toContainText(
    timerSupported ? 'Combined draw' : 'GPU timing is unavailable',
    { timeout: 30000 },
  )
  await b('Split view').click()
  await b('Close panel').click()
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const left = await select(p, 'Left rendering').inputValue()
    await b('Swap sides').tap()
    await expect(select(p, 'Right rendering')).toHaveValue(left)
    await snap(p, 'view-' + width)
    await b('Adjust clouds').tap()
    await b('Compare').tap()
    await select(p, 'Diagnostic view').selectOption('rendered')
    await select(p, 'Cloud precision').selectOption('byte')
    assert.equal((await stats(p)).diffuseFormat, 'RGBA8')
    await select(p, 'Diagnostic view').selectOption('final')
    await b('Start blind comparison').tap()
    await b('Prefer B').scrollIntoViewIfNeeded()
    await snap(p, 'panel-' + width)
    assert(
      await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Panel overflow at ' + width,
    )
    await b('Prefer B').tap()
    await expect(
      p.getByRole('region', { name: 'Session summary' }).getByRole('listitem').first(),
    ).toContainText('CL32')
    await b('Close panel').tap()
  }
  await p.reload()
  await p.waitForFunction(() => window.cloudStudy?.ready)
  await b('Adjust clouds').tap()
  await b('Compare').tap()
  await expect(b('Start blind comparison')).toBeVisible()
  await expect(p.getByRole('region', { name: 'Session summary' })).toHaveCount(0)
  return timerSupported
}

try {
  const p = await open(1)
  await snap(p, 'desktop')
  const settleTimes = await firstUse(p)
  const normal = await pairs(p, false)
  console.log('Independent split, direct seek, weather defaults and diagnostics passed')
  const votes = await blindReview(p)
  console.log('Pin, shared weather, blind replay and summary passed')
  const peaks = await crossings(p)
  const edits = await regions(p)
  const timerSupported = await controls(p)
  await p.close()
  console.log('Crossings, regions, scripted camera and touch passed')
  const q = await open(1.25)
  const reduced = await pairs(q, true)
  await q.close()
  const retina = await open(2)
  const allocations = await allocation(retina)
  // Exercise the archived router and shader families with a real redraw.
  const archive = []
  await retina.setViewportSize(viewport)
  for (const [query, name] of [
    ['', 'Cloud study'],
    ['air', 'Clear sky study'],
    ['phase=c', 'Phase C cloud study'],
    ['phase=c5', 'Cloud diagnostics'],
    ['phase=c52', 'Cloud morphology study'],
    ['phase=c53', 'Cloud illumination study'],
    ['phase=c541', 'Cloud reconstruction study'],
    ['phase=c542', 'Adaptive cloud sampling study'],
    ['phase=c543', 'Cloud illumination and atmospheric optimization study'],
    ['phase=c544a', 'Deterministic cloud sampling and spatial reconstruction study'],
    ['phase=c544b', 'Temporal cloud reconstruction and motion compensation study'],
  ] as const) {
    const url = new URL(retina.url())
    url.search = query
    await retina.goto(url.href)
    await expect(retina.getByRole('main', { name, exact: true })).toBeVisible()
    await retina.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
    await button(retina, 'Pause at key moment').click()
    await settle(retina)
    assert(await retina.evaluate(() => window.cloudStudy.ready && !window.cloudStudy.error))
    await expect(retina.locator('vite-error-overlay')).toHaveCount(0)
    archive.push(name)
  }
  await retina.close()
  await finish({
    archive,
    settleTimes,
    normal,
    reduced,
    votes,
    peaks,
    edits,
    allocations,
    timerSupported,
  })
  console.log('Fractional byte path and allocations passed', [...warnings])
} finally {
  await browser.close()
}
