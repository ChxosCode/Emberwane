// Reproduce the fixed-instant C.5.1 sweep. No application navigation,
// screenshot reads or split views inside timing batches.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect, type Page } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { sha256 } from '../../release/artifact.ts'
import { sampling } from '../../../src/renderer/clouds/sampling.ts'
import { trials, withRegions, notes, type Trial } from './lab.ts'
import { repetitions } from './passTimer.ts'
import { gallery } from './gallery.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    mode: { type: 'string', default: 'capture' },
    dpr: { type: 'string', default: '1' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c5'
const dpr = Number(values.dpr)
const timing = values.mode === 'timing'
const check = values.mode === 'check'
assert(
  values.out &&
    (timing || check || values.mode === 'capture') &&
    (dpr === 1 || (timing && dpr === 2)),
  'Use --out <new folder> [--mode capture|check|timing] [--dpr 1|2]',
)
const out = resolve(values.out)
const factors = (Object.keys(trials) as Trial[]).filter((k) => k !== 'reference')
type Profile = Trial | 'standard' | 'fine' | 'transmission' | 'clear'
const keyScenes = ['CL02', 'CL04', 'CL06']

async function select(p: Page, id: string) {
  const state = await p.evaluate(async (id) => {
    const s = window.cloudStudy
    if (s.playing) s.toggle()
    await s.select(id)
    s.resetView()
    s.seek(s.scene.peakMs)
    await s.settle()
    return {
      id: s.scene.id,
      name: s.scene.name,
      field: s.settings.field!,
      view: { ...s.view },
      utcMs: s.utcMs,
      terrain: s.landscape,
    }
  }, id)
  assert.equal(state.id, id)
  if (id === 'CL06') {
    assert.equal(state.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
    assert.equal(state.field.seed, 126)
  }
  return state
}

async function profile(
  p: Page,
  state: Awaited<ReturnType<typeof select>>,
  key: Profile,
  regions?: 1 | 8,
) {
  const field = regions ? withRegions(state.field, state.view, state.utcMs, regions) : state.field
  const isTrial = Object.hasOwn(trials, key)
  const params = {
    quality: key === 'fine' ? ('fine' as const) : ('standard' as const),
    method: isTrial
      ? ('C' as const)
      : key === 'clear'
        ? ('off' as const)
        : key === 'transmission'
          ? ('A' as const)
          : ('B' as const),
    trial: isTrial ? (key as Trial) : ('reference' as const),
    field,
    split: false,
  }
  const actual = await p.evaluate(async (params) => {
    const s = window.cloudStudy
    Object.assign(s.settings, params)
    await s.settle()
    return { utcMs: s.utcMs, view: { ...s.view }, field: s.settings.field, playing: s.playing }
  }, params)
  assert.deepEqual(actual, { utcMs: state.utcMs, view: state.view, field, playing: false })
}

async function capture(p: Page) {
  const cases = []
  for (const id of Object.keys(notes)) {
    const state = await select(p, id)
    const profiles: Profile[] = ['standard', 'reference', 'transmission', 'clear']
    if (keyScenes.includes(id) || id === 'CL03') profiles.push('fine', ...factors)
    const images = []
    const pngs: string[] = []
    for (const key of profiles) {
      await profile(p, state, key)
      const file = id + '-' + key + '.png'
      const bytes = await p.screenshot({ path: join(out, file) })
      pngs.push(bytes.toString('base64'))
      const label = Object.hasOwn(trials, key)
        ? trials[key as Trial].label
        : key[0]!.toUpperCase() + key.slice(1)
      images.push({ file, label, hash: sha256(bytes), difference: null as number | null })
    }
    // Fixed top 640 rows, inclusive of any terrain. Never compare the
    // monochrome diagnostic or the intentionally clear sky to the lit target.
    const differences = await p.evaluate(async (pngs) => {
      const context = new OffscreenCanvas(1280, 640).getContext('2d', { willReadFrequently: true })!
      async function pixels(text: string) {
        const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        if (image.width !== 1280 || image.height !== 800) throw Error('Unexpected capture size')
        context.drawImage(image, 0, 0)
        image.close()
        return context.getImageData(0, 0, 1280, 640).data
      }
      const target = await pixels(pngs[1]!)
      const results = []
      for (const png of pngs) {
        const photo = await pixels(png)
        let sum = 0
        for (let i = 0; i < target.length; i++)
          if (i % 4 !== 3) sum += Math.abs(photo[i]! - target[i]!)
        results.push(sum / (1280 * 640 * 3))
      }
      return results
    }, pngs)
    for (const [i, img] of images.entries())
      if (i !== 2 && i !== 3) img.difference = differences[i]!
    assert.equal(images[1]!.difference, 0)
    if (id === 'CL12') assert.equal(images[0]!.hash, images[3]!.hash)
    if (keyScenes.includes(id)) assert(images[0]!.difference! > 0)
    cases.push({ ...state, notes: notes[id]!, seed: state.field.seed, images })
    console.log(id, state.name, images.length, 'views')
  }
  await writeFile(join(out, 'index.html'), gallery(cases))
  return cases
}

async function times(p: Page) {
  const results = []
  for (const id of ['CL01', 'CL02', 'CL03', 'CL04', 'CL06', 'CL07', 'CL08', 'CL11']) {
    const state = await select(p, id)
    const profiles: Profile[] = ['standard']
    if (dpr === 1 && keyScenes.includes(id)) {
      // Reverse the order on twilight. Bracket each sweep with Standard
      // so small effects can be compared with the baseline's own variation.
      const sweep: Profile[] = [...factors, 'fine', 'reference']
      profiles.push(...(id === 'CL04' ? sweep.reverse() : sweep), 'standard')
    }
    async function sample(key: Profile, regions?: 1 | 8) {
      await profile(p, state, key, regions)
      const result = await p.evaluate(async () => {
        const s = window.cloudStudy
        const resources = window.cloudResources!()
        const data = await window.measureCloudPasses!(s)
        await s.settle()
        return { resources, data, field: s.settings.field! }
      })
      const { sky, volume, composite, combined } = result.data
      assert.equal(result.field.regions.length, regions ?? 0)
      console.log(
        id,
        key,
        result.field.regions.length,
        ...[sky, volume, composite, combined].map((x) => x.median.toFixed(2)),
      )
      return { ...state, ...result, key }
    }
    for (const key of profiles) results.push(await sample(key))
    if (id === 'CL02') {
      for (const n of [1, 8, 0] as const) results.push(await sample('standard', n || undefined))
    }
  }
  return results
}

async function verify(p: Page) {
  const button = (name: string) => p.getByRole('button', { name, exact: true })
  const settle = () => p.evaluate(() => window.cloudStudy.settle())
  const capture = (file: string) => p.screenshot({ path: join(out, file + '.png') })
  const state = await select(p, 'CL06')
  const original = sha256(await p.screenshot())
  await p.keyboard.press('h')
  await button('Adjust clouds').click()
  const crossing = async () => {
    await button('Readings').click()
    await button('Measure meteor').click()
    await expect(p.getByText('Peak shift')).toBeVisible({ timeout: 15000 })
    const reading = await p.locator('aside dl').first().innerText()
    assert.match(reading, /\+1\.72 mag/)
    assert.match(reading, /\+2\.43 mag/)
    assert.match(reading, /-72\.72 ms/)
    return reading
  }
  const reading = await crossing()
  await capture('meteor')
  await button('Lab').click()
  const trial = p.getByLabel('Comparison profile')
  await trial.selectOption('shadows')
  await expect(p.getByLabel('Right method')).toHaveValue('C')
  await expect(button('Measure passes')).toBeDisabled()
  await p.getByRole('slider', { name: 'Comparison divider' }).press('ArrowLeft')
  await capture('desktop')
  await button('C · Shadows').click()
  await settle()
  const preserved = await p.evaluate(() => {
    const s = window.cloudStudy
    return [s.settings.field, s.utcMs, s.view, s.settings.trial, s.settings.method]
  })
  assert.deepEqual(preserved, [state.field, state.utcMs, state.view, 'shadows', 'C'])
  await button('Measure passes').click()
  if (await p.evaluate(() => window.emberProbe.device().gpuTimer)) {
    await expect(p.getByText('Combined draw', { exact: true })).toBeVisible({ timeout: 15000 })
    await p.getByText('Combined draw', { exact: true }).scrollIntoViewIfNeeded()
    await capture('passes')
  } else await expect(p.getByText(/GPU timing is unavailable/)).toBeVisible()
  assert.equal(await crossing(), reading)
  await button('Close panel').click()
  await p.locator('canvas').press('b')
  await p.keyboard.press('h')
  await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(100000)
    await s.settle()
    s.seek(7991)
    await s.settle()
  })
  assert.equal(sha256(await p.screenshot()), original)
  await select(p, 'CL02')
  await p.keyboard.press('h')
  await p.setViewportSize({ width: 390, height: 844 })
  await button('Adjust clouds').tap()
  await trial.selectOption('steps')
  await settle()
  await capture('phone')
  await button('B · Standard').tap()
  await expect(button('Measure passes')).toBeEnabled()
  await p.setViewportSize({ width: 568, height: 320 })
  await trial.selectOption('resolution')
  await settle()
  await capture('landscape')
  await button('Close panel').tap()
  await expect(p.getByLabel('Right method')).toHaveValue('C')
  return { reading, original }
}

await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: dpr,
    hasTouch: check,
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  const warnings = new Set<string>()
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(String(r.status()) + ' ' + r.url())
  })
  await p.addInitScript(installProbe)
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle('Emberwane · Cloud study')
  await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
  await p.evaluate(() => window.cloudStudy.settle())
  await expect(p.getByRole('main', { name: 'Cloud diagnostics' })).toBeVisible()
  await p.keyboard.press('h')
  await expect(p.locator('.study-controls')).toBeHidden()
  const device = await p.evaluate(() => window.emberProbe.device())
  console.log(device)
  assert.equal(device.width, 1280 * dpr)
  assert.equal(device.height, 800 * dpr)
  if (timing) assert(device.gpuTimer, 'GPU timing unavailable')
  const results = timing ? await times(p) : check ? await verify(p) : await capture(p)
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  assert.deepEqual(errors, [])
  const report = {
    mode: values.mode,
    chromium: browser.version(),
    device,
    repetitions,
    sampling,
    trials,
    results,
    warnings: [...warnings],
  }
  await writeFile(join(out, 'results.json'), JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
