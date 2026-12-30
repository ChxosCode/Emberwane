import { readFile } from 'node:fs/promises'
import { browserDiagnostics, expect, test, type Page } from '../tools/release/browser'
import { button, crop, open, recoverGraphics, settled } from '../e2e-authored/observation'
import { click, readings, resume, start } from '../e2e-durability/profile'
import { file } from '../e2e-m9/skies'
import { nameSky, openSky, rows, shareButton } from '../e2e/fixtures/workspaceRows'
import { guideScenario } from '../e2e/fixtures/guideScenario'
import { winter } from '../e2e/fixtures/authored'
import { observationTitle, openObservationSettings } from '../e2e/setupRoutes'
import { waitForSurvey } from '../e2e/tools'
import { openingAt } from '../src/scenarios'
import { createMeteor } from '../src/scenarios/meteors'
import { valid } from '../src/scenarios/meteors/fixture'
import { defaultClouds } from '../src/simulation/clouds/config'
import { referenceAurora } from '../src/simulation/aurora/config'
import type { ScenarioFile } from '../src/scenarios/file'

const site = { latitudeDeg: 34.89, longitudeDeg: -115.71, elevationM: 800 }
const epochUtcMs = Date.UTC(1997, 2, 30, 3, 28)
const view = { azimuth: 317, altitude: 17, fov: 32 }
const clock = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const selected = (p: Page) => p.getByRole('region', { name: 'Selected object' })
const stamp = new Date(epochUtcMs).toISOString()
const viewport = { width: 1280, height: 800 }
const ready = { timeout: 20000 }

// An explicitly pinned pre-atmosphere input. Never stamp an old scenario
// with the candidate's revisions before testing whether it can be opened.
const archive: ScenarioFile = {
  type: 'emberwane-scenario',
  fileVersion: 1,
  title: 'Kelso archive',
  scenario: {
    formatVersion: 1,
    sky: {
      epochUtcMs,
      site,
      landscapeId: 'open-prairie',
      shower: { id: 'GEM', version: 1 },
      seed: 837294,
      model: 'empirical',
      profile: 'reference',
      structure: 'intact',
      minimumMg: 0.2,
      conditions: {
        skyMag: 21.7,
        extinction: 0.2,
        moonlight: true,
        sunlight: true,
        sensitivity: 0,
        limit: null,
        azimuthDeg: 0,
        observerSeed: 1,
      },
    },
    opening: { time: { kind: 'absolute', utcMs: epochUtcMs }, view, autoplay: false, rate: 1 },
    presentation: {
      entries: false,
      flights: true,
      paths: false,
      enhanced: false,
      spectral: false,
      optics: 'refined',
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: false,
      grassMotion: false,
    },
    compatibility: {
      generator: 'v1',
      calibrationVersion: 1,
      obstructionRevision: 1,
      sharedScience: 1,
      flightModel: 'empirical.1',
      material: null,
      breakup: null,
      emission: null,
    },
  },
}
const { presentation, opening } = archive.scenario
const sky = { ...archive.scenario.sky, atmosphere: 2 as const }

async function begin(p: Page) {
  await start(p)
  await waitForSurvey(p)
  await expect(p).toHaveTitle('Emberwane · Explore the Sky')
  await expect(p.locator('script[src*="/@vite/client"], vite-error-overlay')).toHaveCount(0)
}

async function find(p: Page, name: string) {
  await p.keyboard.press('n')
  const input = p.getByRole('searchbox', { name: 'Search sky' })
  await input.fill(name)
  await input.press('Enter')
  await expect(selected(p)).toContainText(name)
  await expect(selected(p)).not.toContainText('Preparing dust', ready)
  await expect(selected(p)).not.toContainText('Dust tail unavailable')
  await settled(p)
}

// Match only a settled interior sky crop at identical UTC in one engine.
// Exercise the dust away from the nucleus so an empty sky cannot pass.
async function kelsoFrame(p: Page) {
  await expect(clock(p)).toHaveAttribute('datetime', stamp)
  await find(p, 'Hale-Bopp')
  const data = await readings(p)
  expect(data['Head position']).toBe('313.7° azimuth · 16.9° altitude')
  expect(data['Comet designation']).toBe('C/1995 O1')
  expect(data['Received coma']).toBe('+0.02 mag')
  await click(p, 'Close identification')
  await p.mouse.click(677, 375)
  await expect(selected(p)).toContainText('Hale-Bopp')
  await click(p, 'Close identification')
  return crop(p, { x: 465, y: 146, width: 540, height: 414 })
}

test.use({
  viewport,
  reducedMotion: 'reduce',
  // Production normally uses the Chromium software fallback. Don't send
  // Chromium flags to the WebKit and Firefox qualification runs.
  launchOptions: async ({ browserName }, use) => {
    await use(
      browserName === 'chromium'
        ? {
            args:
              process.platform === 'darwin'
                ? ['--enable-gpu', '--use-gl=angle', '--use-angle=metal']
                : ['--enable-unsafe-swiftshader'],
          }
        : {},
    )
  },
})
test.beforeEach(async ({ page, browser }, info) => {
  test.setTimeout(100_000)
  info.annotations.push({
    type: 'engine',
    description: browser.browserType().name() + ' ' + browser.version(),
  })
  page.setDefaultTimeout(15_000)
  await begin(page)
})

test('historical file survives rewind, library reopen and transfer to a fresh context', async ({
  page: p,
  browser,
  baseURL,
}, info) => {
  await open(p, archive)
  const initial = await kelsoFrame(p)
  await click(p, 'Forward 10 seconds')
  await expect(clock(p)).toHaveAttribute('datetime', '1997-03-30T03:28:10.000Z')
  await click(p, 'Rewind 10 seconds')
  expect((await kelsoFrame(p)).equals(initial), 'rewind').toBe(true)
  await click(p, 'Explore', 'Save a copy')
  const name = 'Kelso revisited'
  await nameSky(p, name)
  expect((await rows(p)).skies[0]?.scenario).toEqual(archive.scenario)
  await begin(p)
  await openSky(p, name)
  expect((await kelsoFrame(p)).equals(initial), 'library').toBe(true)
  await click(p, 'Explore', 'My scenarios')
  await shareButton(p, name).click()
  const pending = p.waitForEvent('download')
  await click(p, 'Download file')
  const contents = await readFile(await (await pending).path())
  const exported = JSON.parse(contents.toString('utf8')) as ScenarioFile
  expect(exported).toEqual({ ...archive, title: name })
  if (!baseURL) throw Error('Missing production origin')
  const next = await browser.newContext({ viewport, reducedMotion: 'reduce', baseURL })
  const diagnostics = browserDiagnostics(info, baseURL)
  try {
    const q = await next.newPage()
    await diagnostics.observe(q)
    await begin(q)
    await click(q, 'Explore', 'My scenarios')
    const chooser = q.waitForEvent('filechooser')
    await click(q, 'Open scenario file')
    await (
      await chooser
    ).setFiles({ name: 'kelso.emberwane.json', mimeType: 'application/json', buffer: contents })
    await click(q, 'Open sky')
    await expect(q.getByRole('dialog')).toHaveCount(0, ready)
    expect((await kelsoFrame(q)).equals(initial), 'recipient').toBe(true)
    expect((await rows(q)).skies).toEqual([])
    await info.attach('Imported Hale-Bopp', { body: initial, contentType: 'image/png' })
  } finally {
    await next.close()
    await diagnostics.verify()
  }
})

test('private comet selection and invalid setup survive reload without applying staged inputs', async ({
  page: p,
}) => {
  await find(p, 'NEOWISE')
  await click(p, 'Observe from here…', 'Restart observation')
  await expect(selected(p)).toContainText('NEOWISE')
  const previous = await clock(p).getAttribute('datetime')
  const form = p.getByRole('dialog', { name: 'Observation settings' })
  const latitude = form.getByLabel('Latitude (°)', { exact: true })
  await openObservationSettings(p)
  await form.getByLabel('Center NEOWISE at start').uncheck()
  await latitude.fill('119')
  await latitude.press('Enter')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await expect
    .poll(async () => (await rows(p)).unnamed[0]?.snapshot.observation, ready)
    .toMatchObject({
      navigation: { celestial: 'comet:neowise', openingComet: 'neowise' },
      drafts: expect.arrayContaining([
        expect.objectContaining({ field: 'comet.requested', text: 'neowise' }),
        expect.objectContaining({ field: 'latitudeDeg', text: '119' }),
      ]),
    })
  await begin(p)
  await resume(p, 'Observation')
  await expect(selected(p)).toContainText('NEOWISE')
  await expect(clock(p)).toHaveAttribute('datetime', previous!)
  await click(p, 'Close identification')
  await expect(observationTitle(p)).toHaveAccessibleDescription(/^NEOWISE · /)
  await openObservationSettings(p)
  await expect(latitude).toHaveValue('119')
  await expect(latitude).toHaveAttribute('aria-invalid', 'true')
  await latitude.press('Escape')
  await expect(latitude).toHaveValue('41.8781')
  await expect(form.getByLabel('Center NEOWISE at start')).not.toBeChecked()
  await click(p, 'Cancel observation settings')
  await expect(clock(p)).toHaveAttribute('datetime', previous!)
})

test('a bright authored Geminid crossing the coma wins the click and returns through both studies', async ({
  page: p,
}) => {
  const values = winter.values
  // This is a fictional superposition. The relocated 1 kg entry reaches
  // azimuth 313.693°, altitude 16.936° just before its emission peak.
  const meteor = valid(
    createMeteor(
      {
        ...values,
        name: 'Crossing',
        role: 'addition',
        time: { kind: 'relative', offsetMs: -1764 },
        placement: { latitudeDeg: 35.90857, longitudeDeg: -117.17383 },
        experiment: { ...values.experiment, massMg: 1e6 },
        profile: 'reference',
        breakup: null,
        spectrum: null,
        appearance: null,
      },
      epochUtcMs,
    ),
  ).definition
  const point = () => p.mouse.click(563, 401)
  await open(p, file('Kelso', { sky, presentation, opening }))
  await point()
  await expect(selected(p)).toContainText('Hale-Bopp')
  await click(p, 'Close identification')
  await open(p, file('Crossing', { sky, presentation, opening, meteors: [meteor] }))
  await find(p, 'Hale-Bopp')
  await click(p, 'Close identification')
  const before = await crop(p)
  await point()
  await expect(p.getByLabel('Flight time', { exact: true })).toHaveAttribute(
    'aria-valuetext',
    '03:28:00.000 UTC',
    ready,
  )
  expect((await readings(p)).Entry).toBe(meteor.id)
  for (const [tool, play] of [
    ['Train', 'Play train'],
    ['Observer recovery', 'Play recovery'],
  ] as const) {
    await click(p, 'Tools', tool)
    await expect(button(p, play)).toBeVisible(ready)
    await click(p, 'Back to flight')
    await expect(button(p, 'Tools')).toBeVisible()
  }
  await click(p, 'Back to observation')
  await expect(clock(p)).toHaveAttribute('datetime', stamp)
  await expect.poll(async () => (await crop(p)).equals(before), ready).toBe(true)
  await click(p, 'Forward 10 seconds')
  await point()
  await expect(selected(p)).toContainText('Hale-Bopp')
})

test('dust initialization and calculation failures leave the plasma available until a successful retry', async ({
  page: p,
}) => {
  await p.evaluate(() => {
    const original = window.Worker
    window.Worker = new Proxy(original, {
      construct(type, args) {
        if (!String(args[0]).includes('/dustWorker-')) return Reflect.construct(type, args)
        window.Worker = original
        throw new Error('Simulated dust startup failure')
      },
    })
  })
  await open(p, archive)
  await expect(button(p, 'Retry dust')).toBeVisible()
  await p.mouse.click(630, 320)
  await expect(selected(p)).toContainText('Hale-Bopp')
  await expect(selected(p)).toContainText('Dust tail unavailable')
  const plasma = await crop(p)
  // The first retry starts a real worker but receives one failed calculation.
  await p.evaluate(() => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = new Proxy(send, {
      apply(fn, worker, args) {
        if (args[0]?.request?.id !== 'hale-bopp') return Reflect.apply(fn, worker, args)
        Worker.prototype.postMessage = send
        queueMicrotask(() => {
          const data = { serial: args[0].serial, error: 'Simulated dust calculation failure' }
          worker.dispatchEvent(new MessageEvent('message', { data }))
          performance.mark('dust-error-injected')
        })
      },
    })
  })
  await click(p, 'Retry dust')
  await p.waitForFunction(() => performance.getEntriesByName('dust-error-injected').length === 1)
  await expect(selected(p)).toContainText('Dust tail unavailable')
  await click(p, 'Retry dust')
  await expect(selected(p)).not.toContainText('Dust tail unavailable')
  await expect(selected(p)).not.toContainText('Preparing dust', ready)
  await expect(clock(p)).toHaveAttribute('datetime', stamp)
  expect((await crop(p)).equals(plasma)).toBe(false)
  await click(p, 'Close identification')
  await p.mouse.click(677, 375)
  await expect(selected(p)).toContainText('Hale-Bopp')
})

test('the sky retains separate aurora and cloud responses through a graphics interruption', async ({
  page: p,
}, info) => {
  const clouds = { ...defaultClouds('sparse'), enabled: true, seed: 8 }
  const aurora = {
    ...referenceAurora(),
    enabled: true,
    placement: { kind: 'creative' as const, anchor: site, bearingDeg: 315, distanceKm: 250 },
  }
  const sample = async () => {
    await expect(clock(p)).toHaveAttribute('datetime', stamp)
    await find(p, 'Hale-Bopp')
    await click(p, 'Details')
    await expect(selected(p)).toContainText('56.77%')
    const data = await readings(p)
    expect(data['Received coma']).toBe('+0.63 mag')
    await click(p, 'Close identification')
    return { data, image: await crop(p) }
  }
  await open(p, file('Sparse clouds', { sky, presentation, opening, clouds }))
  const weather = await sample()
  await open(p, file('Aurora behind clouds', { sky, presentation, opening, clouds, aurora }))
  const both = await sample()
  expect(both.data.Aurora).toContain('Creative placement')
  expect(both.image.equals(weather.image)).toBe(false)
  await info.attach('Aurora, weather and Hale-Bopp', { body: both.image, contentType: 'image/png' })
  await recoverGraphics(p)
  await waitForSurvey(p)
  const recovered = await sample()
  expect(recovered.data).toEqual(both.data)
  expect(recovered.image.equals(both.image)).toBe(true)
})

for (const [guide, utc, comet, shower] of [
  ['watchPerseids', '2020-08-13T08:18:15.000Z', 'NEOWISE', 'Perseids'],
  ['watch', '2006-12-14T08:01:20.000Z', 'McNaught', 'Geminids'],
] as const) {
  test(
    shower + ' remain independently inspectable during the ' + comet + ' apparition',
    async ({ page: p }) => {
      const basis = guideScenario(guide)
      const epochUtcMs = Date.parse(utc)
      await open(
        p,
        file(shower + ' and ' + comet, {
          sky: { ...basis.sky, epochUtcMs, atmosphere: 2 },
          presentation,
          opening: openingAt(epochUtcMs, basis.opening.view),
        }),
      )
      await find(p, comet)
      await expect(selected(p)).toContainText('Estimated coma')
      await click(p, 'Close identification')
      const toggle = button(p, shower + ' activity')
      if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
      const entries = p.getByLabel('Local entry by UTC')
      const ids = () =>
        entries.locator('option').evaluateAll((opts) => opts.map((o) => o.getAttribute('value')))
      const initial = await ids()
      expect(initial.length).toBeGreaterThan(1)
      await click(p, 'Brightest geometric peak')
      await expect(p.getByLabel('Flight time', { exact: true })).toBeAttached(ready)
      expect(initial).toContain((await readings(p)).Entry)
      await click(p, 'Back to observation')
      await expect(clock(p)).toHaveAttribute('datetime', utc)
      expect(await ids()).toEqual(initial)
      await find(p, comet)
      await expect(selected(p)).toContainText('Estimated coma')
    },
  )
}
