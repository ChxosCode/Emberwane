// Verify actual render paths and worker readings through the local viewer.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import { button, scene, select, settle, hash } from './comparisonChecks.ts'
import { chromiumOptions } from './playbackTrial.ts'
import { checkD2Observer } from './checkD2Observer.ts'
import { interactionEdition } from './interaction.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    engine: { type: 'string', default: 'chromium' },
    out: { type: 'string' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=d2'
assert(
  values.out && ['chromium', 'webkit'].includes(values.engine),
  'Use --out <new folder> [--engine chromium|webkit]',
)
const out = resolve(values.out)
await mkdir(out, { recursive: true })
const browser =
  values.engine === 'webkit' ? await webkit.launch() : await chromium.launch(chromiumOptions)
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(12000)
  const errors: string[] = [],
    warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const b = (n: string) => button(p, n)
  const snap = async (name: string) => {
    await settle(p)
    await p.screenshot({ path: join(out, name + '.png') })
  }
  const press = async (key: string) => {
    await p.locator('canvas[aria-label="Night sky"]').focus()
    await p.keyboard.press(key)
    await settle(p)
  }
  const read = async () => {
    await settle(p)
    return p.evaluate(() => {
      const s = window.cloudStudy
      const r = window.cloudLighting?.()
      if (!r || r.treatment !== s.settings.treatment || r.scene !== s.scene.id || r.utc !== s.utcMs)
        throw Error('Stale D.2 sample')
      return {
        id: r.scene,
        utc: r.utc,
        mode: r.treatment,
        light: r.lighting,
        flash: r.flash,
        playing: s.playing,
        view: { ...s.view },
        field: s.settings.field,
        profile: s.settings.profileLeft,
      }
    })
  }
  await p.goto(url.href)
  await expect(p).toHaveTitle('Emberwane · ' + interactionEdition + ' · Environment and visibility')
  await expect(p).toHaveURL(url.href)
  await expect(p.getByRole('main', { name: interactionEdition })).toBeVisible()
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  const opening = await read()
  assert.deepEqual(
    [opening.id, opening.mode, opening.profile, opening.playing],
    ['CL44', 'integrated', 'balanced', false],
  )
  assert(opening.light.moon > 0.05 && opening.light.moon < 0.95)
  await snap('opening')
  const side = (right: boolean) =>
    p.screenshot({ clip: { x: right ? 644 : 0, y: 0, width: 636, height: 800 } }).then(sha256)
  async function pair(id: string, right: 'Clear' | 'Direct') {
    await scene(p, id)
    await b('Integrated').click()
    const at = await read()
    await press('h')
    const left = await side(false)
    await press('h')
    await b(right).click()
    await press('h')
    const rightImage = await side(true)
    assert.notEqual(left, await side(false))
    await press('h')
    await b('Integrated').click()
    await b('Compare treatments').click()
    await select(p, 'Right treatment').selectOption({ label: right })
    await snap(id + '-split')
    await press('h')
    assert.equal(await side(false), left, id + ' left')
    assert.equal(await side(true), rightImage, id + ' right')
    await press('h')
    await p.getByRole('slider', { name: 'Comparison divider' }).press('ArrowRight')
    await p.getByRole('slider', { name: 'Comparison divider' }).press('ArrowLeft')
    assert.deepEqual(await read(), at)
    await b('Swap treatments').click()
    assert.equal((await read()).mode, right.toLowerCase())
    await b('Swap treatments').click()
    await b('Close comparison').click()
  }
  await pair('CL44', 'Clear')
  await pair('CL46', 'Direct')
  const hidden = await read()
  assert(
    hidden.flash?.authored === 2 &&
      hidden.flash.hidden &&
      hidden.flash.cloudLux > hidden.flash.directLux,
  )
  await b('Replay flash').click()
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await p.waitForFunction(() => !window.cloudStudy.replaying)
  assert.equal((await read()).flash, null)
  await press('m')
  assert.deepEqual(await read(), hidden)
  await scene(p, 'CL52')
  await p.waitForFunction(() => window.cloudLighting?.()?.flash?.generated === 1)
  const generated = await read()
  assert.equal(generated.flash?.authored, 0)
  await snap('thermal')
  await scene(p, 'CL49')
  assert((await read()).light.auroraLux > 0)
  await scene(p, 'CL47')
  const city = await read()
  await scene(p, 'CL48')
  const rural = await read()
  assert(city.light.diffuse > 1 && rural.light.diffuse < 1)
  assert.deepEqual(city.field, rural.field)
  await b('Adjust clouds').click()
  await b('Readings').click()
  await b('Read environment').click()
  const meter = p.getByLabel('Environmental lighting', { exact: true })
  await expect(meter).toBeVisible()
  await b('Lab').click()
  await select(p, 'Rendering quality').selectOption('high')
  assert.deepEqual((await read()).light, rural.light)
  await b('Readings').click()
  await expect(meter).toBeVisible()
  await b('Direct').click()
  await expect(meter).toHaveCount(0)
  await b('Integrated').click()
  await b('Weather').click()
  await select(p, 'Weather preset').selectOption('clear')
  await b('Close panel').click()
  await press('h')
  const empty = await hash(p)
  await press('1')
  assert.equal(await hash(p), empty)
  await press('3')
  await press('h')
  await scene(p, 'CL50')
  await press('m')
  const key = await read()
  await press('h')
  const photo = await hash(p)
  await p.evaluate(() => window.cloudStudy.seek(3 * 3600 * 1000))
  await settle(p)
  await press('ArrowRight')
  await press('0')
  await press('m')
  assert.deepEqual(await read(), key)
  assert.equal(await hash(p), photo)
  await press('h')
  const observers = await checkD2Observer(p)
  await scene(p, 'CL51')
  const small = await read()
  assert(small.flash && small.flash.cloudLux > 3.5e-6 && small.flash.cloudLux < 4.9e-6)
  const terrain = []
  for (const [id, source] of [
    ['CL53', 'moon'],
    ['CL54', 'sun'],
  ] as const) {
    await scene(p, id)
    const sheltered = await read()
    const loss = source === 'moon' ? 'moonLoss' : 'sunLoss'
    assert.equal(sheltered.light[loss], 0)
    assert(sheltered.light.ambientLux > 0)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Read environment').click()
    await expect(meter).toContainText('Behind terrain')
    await snap(id + '-terrain')
    await b('Close panel').click()
    await p.evaluate(() => window.cloudStudy.setLandscape('open-prairie'))
    const open = await read()
    assert.equal(open.utc, sheltered.utc)
    assert.equal(open.light[source], sheltered.light[source])
    assert(open.light[loss] > 0.5 && open.light.directLux > sheltered.light.directLux)
    await p.evaluate(() => window.cloudStudy.setLandscape('mountain-valley'))
    assert.deepEqual(await read(), sheltered)
    terrain.push({ sheltered, open })
  }
  for (const [width, height] of [
    [390, 844],
    [568, 320],
  ] as const) {
    await p.setViewportSize({ width, height })
    await scene(p, 'CL44')
    await snap('moon-' + width)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Read environment').click()
    await expect(meter).toBeVisible()
    await snap('readings-' + width)
    await b('Close panel').click()
    await b('Compare treatments').click()
    await select(p, 'Right treatment').selectOption('clear')
    await snap('compare-' + width)
    await b('Close comparison').click()
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  const data = {
    url: url.href,
    opening,
    hidden,
    generated,
    city,
    rural,
    observers,
    small,
    terrain,
    warnings: [...warnings],
    errors,
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(data, null, 2), { flag: 'wx' })
  console.log({
    engine: values.engine,
    generated: generated.flash,
    hidden: hidden.flash,
    observers,
    warnings: [...warnings],
  })
} finally {
  await browser.close()
}
