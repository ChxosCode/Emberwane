// Exercise the D.1 viewer through its controls. Independent rendering and
// numerical sweeps run separately from this browser journey.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect } from '@playwright/test'
import { button, select, settle, hash } from './comparisonChecks.ts'
import { chromiumOptions } from './playbackTrial.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    engine: { type: 'string', default: 'chromium' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
assert(
  values.out && ['chromium', 'webkit'].includes(values.engine),
  'Use --out <fresh directory> [--engine chromium|webkit]',
)
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser =
  values.engine === 'webkit' ? await webkit.launch() : await chromium.launch(chromiumOptions)
try {
  const viewport = { width: 1280, height: 800 }
  const p = await browser.newPage({ viewport, hasTouch: true, reducedMotion: 'reduce' })
  const warnings = new Set<string>(),
    errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'warning') warnings.add(m.text())
    if (m.type() === 'error') errors.push(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const b = (label: string) => button(p, label)
  const field = (label: string) => select(p, label)
  const snap = (name: string) => p.screenshot({ path: join(out, name + '.png') })
  const focusSky = () => p.locator('canvas[aria-label="Night sky"]').focus()
  const goto = async (phase: 'd1' | 'c55') => {
    url.search = '?phase=' + phase
    await p.goto(url.href)
    await expect(p).toHaveURL(url.href)
    await expect(p).toHaveTitle(/Cloud study/i)
    await expect(
      p.getByRole('main', { name: phase === 'd1' ? /D\.1 · Celestial visibility/ : /C\.5\.5/ }),
    ).toBeVisible()
    await p.waitForFunction(() => window.cloudStudy.ready || window.cloudStudy.error)
    await settle(p)
    await expect(p.locator('vite-error-overlay')).toHaveCount(0)
    assert.deepEqual(errors, [])
  }
  async function pick(id: string) {
    await field('Scene').selectOption(id)
    await p.waitForFunction(
      (id) => window.cloudStudy.ready && window.cloudStudy.scene.id === id,
      id,
    )
    await settle(p)
  }
  const state = async () => {
    await settle(p)
    return p.evaluate(() => {
      const s = window.cloudStudy
      return {
        id: s.scene.id,
        utc: s.utcMs,
        playing: s.playing,
        view: { ...s.view },
        field: s.settings.field,
        rate: s.rate,
      }
    })
  }
  await goto('d1')
  const initial = await state()
  assert.equal(initial.utc, 1734163567913.3237)
  assert.equal(initial.id, 'CL22')
  assert.equal(initial.playing, false)
  await expect(field('Scene').locator('option')).toHaveCount(38)
  await expect(field('Rendering')).toHaveValue('balanced')
  await expect(b('D.1 direct')).toHaveAttribute('aria-pressed', 'true')
  await snap('opening')
  for (const label of ['C.5.5', 'Clear', 'D.1 direct']) {
    await b(label).click()
    await expect(b(label)).toHaveAttribute('aria-pressed', 'true')
    assert.deepEqual(await state(), initial)
    if (label === 'Clear') assert.equal(await p.evaluate(() => window.cloudResources!().bytes), 0)
  }
  await b('Replay crossing').click()
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await p.waitForFunction(() => !window.cloudStudy.replaying)
  assert.deepEqual(await state(), { ...initial, utc: initial.utc + 1000 })
  await focusSky()
  await p.keyboard.press('m')
  assert.deepEqual(await state(), initial)
  await b('Adjust clouds').click()
  await b('Readings').click()
  await b('Measure meteor').click()
  await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(initial.utc))
  await b('Clear peak').click()
  assert.equal((await state()).utc - initial.utc, 78.15625)
  await b('Cloudy peak').click()
  await field('Rendering').selectOption('linear')
  assert.deepEqual(await state(), initial)
  await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(initial.utc))
  await snap('peaks')
  await b('Close panel').click()

  const direct = p.locator('dl[aria-label="Direct light snapshot"]')
  const read = async (key: string) => {
    await field('Direct target').selectOption(key)
    await b('Read direct light').click()
    await expect(direct).toBeVisible()
    return direct.innerText()
  }
  const transmission = async (key: string) => {
    await read(key)
    return parseFloat(await direct.locator('dt:text-is("Through clouds") + dd').innerText())
  }
  await pick('CL36')
  const stars = await state()
  assert(!stars.playing)
  await b('Adjust clouds').click()
  await b('Readings').click()
  const castor = await transmission('Castor')
  assert(castor > 20 && castor < 35)
  await snap('veil')
  await field('Rendering').selectOption('balanced')
  assert.equal(await transmission('Castor'), castor)
  assert.equal(await transmission('Pollux'), 100)
  await b('Compare').click()
  await b('32 s').click()
  await b('Readings').click()
  const pollux = await transmission('Pollux')
  assert(pollux < 40)
  assert.equal(await transmission('Castor'), 100)
  await field('Direct target').selectOption('catalog')
  await field('HIP number').fill('0')
  await b('Read direct light').click()
  await expect(field('HIP number')).toHaveAttribute('aria-invalid', 'true')
  await field('HIP number').fill('36850')
  await field('HIP number').press('Enter')
  await expect(direct).toContainText('Cloudy received V')
  await field('Direct target').selectOption('Saturn')
  await b('Read direct light').click()
  await expect(p.locator('aside')).toContainText('Below horizon')
  await read('Jupiter')
  const point = await state()
  await b('Center object').click()
  const aimed = await state()
  assert.notDeepEqual(aimed.view, point.view)
  assert.equal(aimed.utc, point.utc)
  await b('Close panel').click()
  await pick('CL03')
  await p.evaluate(() => {
    window.cloudStudy.view.altitude = 0.01
  })
  await settle(p)
  await b('Adjust clouds').click()
  await b('Readings').click()
  await read('center')
  await expect(p.locator('aside')).toContainText('Behind landscape')
  await b('Close panel').click()
  const disks = []
  for (const [id, key] of [
    ['CL23', 'sun'],
    ['CL27', 'moon'],
  ] as const) {
    await pick(id)
    await b('Pause at key moment').click()
    await b('Adjust clouds').click()
    await b('Readings').click()
    const edge = await read(key)
    await expect(direct).toContainText('Clouds · disk mean')
    await expect(p.locator('aside')).toContainText('Uneven cloud cover')
    await snap(key)
    disks.push({ id, edge })
    await b('Close panel').click()
  }
  const keys = []
  for (const id of ['CL37', 'CL38']) {
    await pick(id)
    const shot = await state()
    assert(!shot.playing)
    assert.equal(
      shot.utc,
      await p.evaluate(() => window.cloudStudy.scene.startUtcMs + window.cloudStudy.scene.peakMs),
    )
    await snap(id)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await read('center')
    const metrics = p.locator('dl[aria-label="Source transmission"]')
    await expect(metrics).toContainText(id === 'CL37' ? 'Luminous groups' : 'Emitting packets')
    await expect(metrics).toContainText(id === 'CL37' ? '0.18%' : '54.87%')
    await snap(id + '-readings')
    await b('Close panel').click()
    await p.keyboard.press(id === 'CL37' ? ']' : 'l')
    assert((await state()).utc > shot.utc)
    await b('Pause at key moment').click()
    assert.deepEqual(await state(), shot)
    keys.push({ id, utc: shot.utc })
  }
  await pick('CL22')
  await b('Split view').click()
  await expect(field('Right rendering')).toHaveValue('linear')
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    await b('C.5.5').tap()
    await b('Clear').tap()
    await b('D.1 direct').tap()
    await b('Swap sides').tap()
    assert.deepEqual(await state(), initial)
    const divider = p.getByRole('slider', { name: 'Comparison divider' })
    await expect(divider).toBeVisible()
    await divider.tap()
    await snap('view-' + width)
    await b('Adjust clouds').tap()
    await b('Readings').tap()
    await b('Read direct light').tap()
    await expect(direct).toContainText('Total direct')
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await b('Compare').tap()
    await field('Cloud precision').selectOption('byte')
    await settle(p)
    assert.equal(await p.evaluate(() => window.cloudResources!().diffuseFormat), 'RGBA8')
    await b('Close panel').tap()
  }
  await p.setViewportSize(viewport)
  // Remove controls from the comparison and recover the original UTC
  // after an unrelated camera, time and quality. Only the path changes.
  await b('Hide controls').click()
  await expect(p.locator('.study-controls')).toBeHidden()
  const recovered = []
  const show = async (
    id: string,
    treatment: 'direct' | 'previous' | 'clear',
    lens: 'auto' | 'byte' = 'auto',
  ) => {
    await p.evaluate(
      async ({ id, treatment, lens }) => {
        const s = window.cloudStudy
        if (s.scene.id !== id) await s.select(id)
        s.resetView()
        Object.assign(s.settings, {
          method: treatment === 'clear' ? 'off' : 'B',
          directMode: treatment === 'previous' ? 'previous' : 'direct',
          split: false,
          profileLeft: 'balanced',
          profileView: 'final',
          precision: lens,
        })
        s.seek(s.scene.peakMs)
        await s.settle()
        if (!s.ready || s.playing || s.scene.id !== id) throw Error('Wrong source pose')
      },
      { id, treatment, lens },
    )
    return hash(p)
  }
  for (const id of ['CL22', 'CL06', 'CL36', 'CL37', 'CL38', 'CL07', 'CL08', 'CL12']) {
    const prior = await show(id, 'previous')
    const clear = await show(id, 'clear')
    const directImage = await show(id, 'direct')
    if (id === 'CL12') assert.equal(directImage, clear)
    else {
      assert.notEqual(directImage, clear, id + ' missing cloud attenuation')
      assert.notEqual(directImage, prior, id + ' missing distinct source path')
    }
    await p.evaluate(async () => {
      const s = window.cloudStudy
      s.view.azimuth += 135
      s.settings.profileLeft = 'linear'
      s.seek(10800000)
      await s.settle()
    })
    assert.equal(await show(id, 'direct'), directImage, id + ' seek back')
    if (id === 'CL22' || id === 'CL36') {
      const byte = await show(id, 'direct', 'byte')
      await show(id, 'clear', 'byte')
      assert.equal(await show(id, 'direct', 'byte'), byte, id + ' byte replay')
    }
    recovered.push({ id, prior, clear, directImage })
  }
  await goto('c55')
  await expect(field('Scene')).toHaveValue('CL02')
  await expect(field('Scene').locator('option')).toHaveCount(35)
  await expect(b('D.1 direct')).toHaveCount(0)
  await b('Hide controls').click()
  for (const item of recovered.filter(({ id }) => ['CL06', 'CL07', 'CL08', 'CL22'].includes(id))) {
    assert.equal(await show(item.id, 'previous'), item.prior, item.id + ' archived control')
  }
  assert.deepEqual(errors, [])
  await writeFile(
    join(out, 'checks.json'),
    JSON.stringify(
      {
        edition: 'D.1',
        engine: values.engine,
        version: browser.version(),
        initial,
        recovered,
        castor,
        pollux,
        disks,
        keys,
        warnings: [...warnings],
      },
      null,
      2,
    ),
  )
  console.log(
    values.engine,
    'Direct controls, peak replay, sightlines, disks, fixtures, touch and archive passed',
    [...warnings],
  )
} finally {
  await browser.close()
}
