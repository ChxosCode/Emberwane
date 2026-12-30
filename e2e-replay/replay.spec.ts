import { expect, test, type Page } from '../tools/release/browser'
import { engines } from '../tools/release/deviceCandidate'
import { casesFor, readings as labels, type ReplayCase } from '../tools/release/replayCases'
import manifest from '../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { seekUtc } from '../e2e/observationRoutes'
import { waitForSurvey } from '../e2e/tools'

const { guidedObservations } = manifest
const engine = engines.find((e) => e === process.env.EMBER_ENGINE)
if (!engine) throw Error('Select a replay engine')
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const time = (p: Page) => p.getByLabel('Simulation UTC', { exact: true })
const last = (p: Page) => button(p, 'Inspect last meteor')
async function click(p: Page, ...actions: string[]) {
  for (const name of actions) await button(p, name).click()
}
async function settled(p: Page) {
  await p.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  await expect(p.getByLabel('Night sky', { exact: true })).toHaveAttribute('aria-busy', 'false')
}
async function activity(p: Page, shower: string) {
  const toggle = button(p, shower + ' activity')
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
}

type View = readonly [number, number, number]
async function verifyCamera(p: Page, [az, alt, fov]: View) {
  await expect(p.getByTestId('azimuth')).toHaveText(String(az).padStart(3, '0') + '°')
  await expect(p.getByTestId('altitude')).toHaveText(alt + '°')
  await expect(p.getByLabel('Field of view', { exact: true })).toHaveValue(String(fov))
}

async function aim(p: Page, view: View) {
  await button(p, 'Camera').click()
  const dialog = p.getByRole('dialog', { name: 'Camera' })
  for (const [i, name] of ['Azimuth', 'Altitude', 'Field of view'].entries()) {
    const field = dialog.getByRole('spinbutton', { name, exact: true })
    await field.fill(String(view[i]))
    await field.press('Enter')
  }
  await button(p, 'Close camera').click()
  await verifyCamera(p, view)
}

async function pass(p: Page, afterMs: number) {
  await button(p, 'Play').click()
  await expect(button(p, 'Pause')).toBeEnabled()
  await p.waitForFunction(
    (limit) => {
      const utc = document.querySelector<HTMLTimeElement>(
        'time[aria-label="Simulation UTC"]',
      )?.dateTime
      if (!utc || Date.parse(utc) < limit) return false
      // Pause on the same browser frame that observes the ninth second.
      // A round trip to the driver can miss the ten-second rewind window.
      const pause = document.querySelector<HTMLButtonElement>('button[aria-label="Pause"]')
      if (!pause || pause.disabled) return false
      pause.click()
      return true
    },
    afterMs,
    { timeout: 30000 },
  )
  await expect(button(p, 'Play')).toBeVisible()
  await settled(p)
  return (await time(p).getAttribute('datetime'))!
}

async function peak(p: Page, c: ReplayCase, entry: string, expected: string, step: string) {
  // Last meteor opens on a sampled hit. Seek to a common instant before measuring.
  const label = c.model.charAt(0).toUpperCase() + c.model.slice(1)
  await click(p, 'Models')
  await expect(button(p, label)).toHaveAttribute('aria-pressed', 'true')
  await click(p, 'Jump to ' + c.model + ' emission peak', 'Watch')
  const clock = p.getByLabel('Flight time', { exact: true })
  await expect(clock).toHaveAttribute('aria-valuetext', expected.slice(11, -1) + ' UTC')
  await click(p, 'Center meteor')
  await settled(p)
  const ring = p.locator('.head-ring')
  await expect(ring).toBeInViewport({ ratio: 1 })
  const r = (await ring.boundingBox())!
  const x = Math.round(r.x + r.width / 2),
    y = Math.round(r.y + r.height / 2)
  const image = await p.screenshot({
    clip: { x: x - 80, y: y - 80, width: 160, height: 160 },
    style: '.hud { visibility: hidden !important }',
    scale: 'css',
  })
  await test.info().attach(step, { body: image, contentType: 'image/png' })
  // A matching pair of empty skies would also pass a pixel comparison.
  const core = await p.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const context = new OffscreenCanvas(10, 10).getContext('2d')!
    context.drawImage(bitmap, 5 - bitmap.width / 2, 5 - bitmap.height / 2)
    bitmap.close()
    const pixels = context.getImageData(0, 0, 10, 10).data
    let bright = 0
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 700) bright++
    return bright
  }, image.toString('base64'))
  expect(core, 'visible meteor head in the sky crop').toBeGreaterThan(0)
  await p.keyboard.press('s')
  const view = p.getByRole('region', { name: 'Current view', exact: true })
  await expect(view).toBeVisible()
  const stamp = await view.locator('.snapshot-head .ui-number').innerText()
  const peakUtc = stamp.replace(' ', 'T').replace(' UTC', 'Z')
  expect(peakUtc).toBe(expected)
  const readings = await view.locator('dt').evaluateAll((terms, keys) => {
    const rows: Record<string, string> = {}
    for (const term of terms) {
      const name = term.textContent!.trim()
      if (!keys.includes(name)) continue
      const dd = term.nextElementSibling!
      rows[name] = (dd.querySelector('[aria-hidden="true"]') ?? dd).textContent!.trim()
    }
    return rows
  }, labels)
  await p.keyboard.press('Escape')
  expect(readings.Entry).toBe(entry)
  expect(readings['Flight model']?.toLowerCase()).toBe(c.model)
  for (const key of labels) expect(readings[key], key).toBeTruthy()
  expect(readings['Reference field']).toContain(c.shower === 'GEM' ? 'North · 0°' : 'South · 180°')
  expect(readings['Simulated outcome']).toMatch(/^(Seen|Missed)$/)
  for (const key of [
    'Height',
    'Air-relative speed',
    'Emitted optical power',
    'Received magnitude',
    'Reference field chance',
    'Watching best path',
  ])
    expect(readings[key], key).toMatch(/\d/)
  return { readings, image, x, y, peakUtc, core }
}

for (const c of casesFor(engine)) {
  test(c.title, async ({ page: p }, info) => {
    const gem = c.shower === 'GEM'
    const name = gem ? 'Geminids' : 'Perseids'
    const ref = guidedObservations.events.find((e) => e.shower.startsWith(c.shower + '.'))!
    const instant = ref.peakUtc[c.model]
    const afterMs = Date.parse(ref.watchStartUtc) + 9000
    const away: View = [gem ? 169 : 0, 15, 20]
    const toward: View = gem ? [349, 45, 72] : [180, 60, 72]
    await p.goto('/e2e/fixtures/scenario.html')
    await click(p, 'Pause', 'Explore', 'Watch ' + name, 'Pause')
    await seekUtc(p, ref.watchStartUtc)
    await waitForSurvey(p)
    await activity(p, name)
    // Retain both pinned entries but isolate Last meteor from faint neighbors.
    await p.getByLabel('Min. mass', { exact: true }).selectOption('100')
    await p.getByLabel('Sky model', { exact: true }).selectOption(c.model)
    await settled(p)
    await click(p, 'Inspect flight')
    const baseline = await peak(p, c, ref.id, instant, 'direct')
    await click(p, 'View example sky')
    await aim(p, away)
    const saved = await p.evaluate(() => window.scenarios.captureScenario())
    if (!saved.ok) throw Error(saved.message)
    expect(saved.scenario.sky).toMatchObject({
      seed: guidedObservations.seed,
      model: c.model,
      minimumMg: 100,
      conditions: { azimuthDeg: gem ? 0 : 180 },
    })
    expect(saved.scenario.opening.time).toEqual({
      kind: 'absolute',
      utcMs: Date.parse(ref.watchStartUtc),
    })
    await click(p, 'Explore', gem ? 'Watch Perseids' : 'Watch Geminids', 'Pause')
    await expect(time(p)).toHaveAttribute('datetime', gem ? /^2026-08-13/ : /^2026-12-14/)
    const opened = await p.evaluate(
      (input) => window.scenarios.activateScenario(input),
      saved.scenario,
    )
    expect(opened).toEqual(saved)
    await expect(time(p)).toHaveAttribute('datetime', ref.watchStartUtc)
    await expect(button(p, 'Play')).toBeVisible()
    await verifyCamera(p, away)
    await activity(p, name)
    await expect(p.getByLabel('Sky model', { exact: true })).toHaveValue(c.model)
    await expect(p.getByLabel('Min. mass', { exact: true })).toHaveValue('100')
    await expect(p.getByLabel('Playback speed', { exact: true })).toHaveValue('1')
    const passed = await pass(p, afterMs)
    await expect(last(p)).toBeDisabled()
    await click(p, 'Rewind 10 seconds')
    await expect(time(p)).toHaveAttribute(
      'datetime',
      new Date(Date.parse(passed) - 10_000).toISOString(),
    )
    await verifyCamera(p, away)
    await aim(p, toward)
    await expect(last(p)).toBeDisabled()
    const watched = await pass(p, afterMs)
    await last(p).click()
    const replay = await peak(p, c, ref.id, instant, 'recovered')
    await info.attach('measurements', {
      contentType: 'application/json',
      body: Buffer.from(
        JSON.stringify({
          id: replay.readings.Entry,
          peakUtc: replay.peakUtc,
          core: replay.core,
          passed,
          watched,
          direct: baseline.readings,
          recovered: replay.readings,
          samePixels: baseline.image.equals(replay.image),
        }),
      ),
    })
    expect(replay.readings).toEqual(baseline.readings)
    expect([replay.x, replay.y]).toEqual([baseline.x, baseline.y])
    expect(replay.image.equals(baseline.image)).toBe(true)
  })
}
