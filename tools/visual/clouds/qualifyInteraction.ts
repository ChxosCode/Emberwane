// Run independently of performance benchmarks. The default exercises both
// profiles 20 times on Chromium. Use --cycles 2 for the shorter assessment.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, firefox, webkit, expect } from '@playwright/test'
import { installProbe } from '../../release/performance/probe.ts'
import { button, settle } from './comparisonChecks.ts'
import { chromiumOptions } from './playbackTrial.ts'
import { verifyInteraction, type InteractionEvidence } from './interactionEvidence.ts'
import {
  acceleration,
  cameraTrial,
  countObjects,
  firstUse,
  journey,
  lifecycle,
  recovery,
} from './interactionJourney.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    engine: { type: 'string', default: 'chromium' },
    cycles: { type: 'string' },
    'linear-first': { type: 'boolean' },
    out: { type: 'string' },
  },
})
const { engine } = values
const linearFirst = !!values['linear-first']
const cycles = Number(values.cycles ?? (engine === 'chromium' ? 20 : 2))
assert(
  values.out &&
    (engine === 'chromium' || engine === 'webkit' || engine === 'firefox') &&
    Number.isInteger(cycles) &&
    cycles >= 1 &&
    cycles <= 20,
  'Use --out <fresh dir> [--engine chromium|webkit|firefox] [--cycles 1…20]',
)
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
url.search = '?phase=c55'
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const save = (v: unknown) => writeFile(join(out, 'results.json'), JSON.stringify(v, null, 2))
// Follow the isolated macOS profile convention in tools/release/browserEngine.ts.
const home =
  engine === 'firefox' && process.platform === 'darwin'
    ? await mkdtemp(join(tmpdir(), 'emberwane-c55-'))
    : undefined
try {
  if (home)
    for (const name of ['Library/Application Support', 'Downloads', 'Documents'])
      await mkdir(join(home, name), { recursive: true })
  const browser = await (engine === 'chromium'
    ? chromium.launch(chromiumOptions)
    : engine === 'webkit'
      ? webkit.launch()
      : firefox.launch(home ? { env: { ...process.env, CFFIXED_USER_HOME: home } } : {}))
  try {
    await assess(browser, engine)
  } finally {
    await browser.close()
  }
} finally {
  if (home) await rm(home, { recursive: true, maxRetries: 3 })
}

async function assess(
  browser: import('@playwright/test').Browser,
  engine: InteractionEvidence['engine'],
) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  const warnings = new Set<string>(),
    errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.add(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await page.addInitScript(installProbe)
  await page.addInitScript(countObjects)
  await page.goto(url.href)
  await expect(page).toHaveURL(url.href)
  await expect(page).toHaveTitle(/Cloud study/i)
  await expect(page.getByRole('main', { name: /C\.5\.5/ })).toBeVisible()
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  const capability = await page.evaluate(
    () =>
      !!document
        .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')!
        .getContext('webgl2'),
  )
  if (!capability) {
    const reason = 'WebGL 2 unavailable'
    await save({
      edition: 'C.5.5',
      engine,
      version: browser.version(),
      status: 'unsupported',
      reason,
      warnings: [...warnings],
      errors,
    })
    console.log(engine, reason)
  } else {
    await page.waitForFunction(() => window.cloudStudy.ready || window.cloudStudy.error)
    await button(page, 'Pause at key moment').click()
    await settle(page)
    await expect(page.getByLabel('Rendering', { exact: true })).toHaveValue('balanced')
    const device = await page.evaluate(() => window.emberProbe.device())
    console.log(device)
    const screenshot = (name: string) => page.screenshot({ path: join(out, name + '.png') })
    await screenshot('default')
    await button(page, 'Hide controls').click()
    await expect(page.locator('.study-controls')).toBeHidden()
    const first = await firstUse(page, linearFirst)
    const camera = []
    for (const profile of ['balanced', 'linear'] as const)
      camera.push(await cameraTrial(page, profile))
    assert.deepEqual(errors, [])
    const journeys = []
    for (let n = 1; n <= cycles; n++) {
      const result = await journey(page, n, linearFirst)
      journeys.push(result)
      console.log(engine, 'cycle', n, result.prairie.retained)
      assert.deepEqual(errors, [])
    }
    const accelerated = []
    for (const profile of ['balanced', 'linear'] as const)
      for (const speed of [10, 600] as const)
        accelerated.push(await acceleration(page, profile, speed))
    console.log('Acceleration and rewind passed')
    const holds = await lifecycle(page)
    console.log('Lifecycle and fullscreen', holds.fullscreen)
    const graphics = await recovery(page)
    await screenshot('after-recovery')
    assert.deepEqual(errors, [])
    const evidence: InteractionEvidence = {
      edition: 'C.5.5',
      engine,
      version: browser.version(),
      device,
      cycles,
      journeys,
      firstUse: first,
      linearFirst,
      camera,
      lifecycle: holds,
      recovery: graphics,
      acceleration: accelerated,
      warnings: [...warnings],
    }
    // Compare the first meteor at the same Retina dimensions with clouds
    // disabled throughout. This isolates sky allocations from cloud targets.
    const meteorControl = engine === 'chromium' ? await clearMeteor(browser) : null
    const summary = verifyInteraction(evidence)
    await save({ ...evidence, summary, meteorControl })
    console.log(summary, [...warnings])
  }
}

async function clearMeteor(browser: import('@playwright/test').Browser) {
  const control = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  try {
    await control.addInitScript(installProbe)
    await control.goto(url.href)
    await control.waitForFunction(() => window.cloudStudy.ready)
    return await control.evaluate(async () => {
      const s = window.cloudStudy
      if (s.playing) s.toggle()
      s.settings.method = 'off'
      await s.select('CL06')
      const checkpoints = []
      for (const ms of [2000, 7991, 2000, 7991]) {
        s.seek(ms)
        await s.settle()
        const cloud = window.cloudResources!(),
          sample = window.emberProbe.sample()
        if (
          !s.ready ||
          s.scene.id !== 'CL06' ||
          s.playing ||
          s.settings.method !== 'off' ||
          cloud.bytes ||
          sample.hidden ||
          sample.contextLost
        )
          throw Error('Invalid clear meteor control')
        checkpoints.push({
          ms,
          bytes: sample.textureBytes,
          textures: sample.textures,
          cloudBytes: cloud.bytes,
        })
      }
      return checkpoints
    })
  } finally {
    await control.close()
  }
}
