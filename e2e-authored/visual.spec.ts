import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '../tools/release/browser'
import { click, readings, start } from '../e2e-durability/profile'
import {
  targets,
  views,
  pins,
  horizon,
  visualTitle,
  type Target,
} from '../tools/release/authoredCases'
import { engines } from '../tools/release/deviceCandidate'
import { readings as keys } from '../tools/release/replayCases'
import type { ScenarioFile } from '../src/scenarios/file'
import { sha256 } from '../tools/release/artifact'

const engine = engines.find((e) => e === process.env.EMBER_ENGINE)!
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const canvas = (p: Page) => p.getByLabel('Night sky', { exact: true })
const center = { x: 540, y: 300, width: 200, height: 200 }
async function settled(p: Page) {
  await expect(canvas(p)).toHaveAttribute('aria-busy', 'false')
  await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
}
async function open(p: Page, file: ScenarioFile) {
  await click(p, 'Explore', 'My scenarios')
  const picker = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  await (
    await picker
  ).setFiles({
    name: 'view.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  const t = performance.now()
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 30000 })
  await settled(p)
  await expect(button(p, 'Play')).toBeVisible()
  return performance.now() - t
}
const crop = async (p: Page, clip = center) => {
  await settled(p)
  return p.screenshot({ clip, style: '.hud {visibility:hidden !important}', scale: 'css' })
}

// Compare with the very same astronomical background and camera, flights off.
// Matching stars alone cannot count as a successful replay.
async function contribution(p: Page, control: Buffer, sky: Buffer) {
  return p.evaluate(
    async (images) => {
      const pixels = await Promise.all(
        images.map(async (encoded) => {
          const data = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
          const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }))
          const surface = document.createElement('canvas')
          surface.height = surface.width = 200
          const ctx = surface.getContext('2d')!
          ctx.drawImage(bitmap, 0, 0)
          bitmap.close()
          return ctx.getImageData(0, 0, 200, 200).data
        }),
      )
      let bright = 0,
        core = 0,
        extent = 0,
        upper = 0,
        lower = 0
      const rgb = [0, 0, 0]
      for (let n = 0; n < 40000; n++) {
        let delta = 0
        for (let c = 0; c < 3; c++) {
          const change = Math.max(0, pixels[1]![n * 4 + c]! - pixels[0]![n * 4 + c]!)
          rgb[c] = rgb[c]! + change
          delta += change
        }
        if (delta > 12) {
          const radius = Math.hypot((n % 200) - 100, Math.floor(n / 200) - 100)
          bright++
          if (n < 80 * 200) upper++
          if (n >= 120 * 200) lower++
          extent = Math.max(radius, extent)
          if (radius <= 14) core++
        }
      }
      return { bright, core, extent, upper, lower, rgb }
    },
    [control.toString('base64'), sky.toString('base64')],
  )
}

async function inspect(p: Page, id: Target) {
  const pin = id === 'horizon' ? horizon : pins[id]
  await click(p, 'Explore', 'Authored meteors')
  const chosen = p.locator('article[data-event="' + pin.id + '"]')
  await expect(chosen).toBeVisible()
  await chosen.getByRole('button', { name: 'Inspect', exact: true }).click()
  await click(p, 'Jump to experiment emission peak', 'Center meteor')
  await settled(p)
  const ring = p.locator('.head-ring')
  await expect(ring).toBeInViewport({ ratio: 1 })
  const r = (await ring.boundingBox())!
  const image = await crop(p, {
    x: Math.round(r.x + r.width / 2) - 80,
    y: Math.round(r.y + r.height / 2) - 80,
    width: 160,
    height: 160,
  })
  const all = await readings(p)
  const fields = keys.map((k) =>
    id === 'A04' && (k === 'Height' || k === 'Air-relative speed') ? 'Lead ' + k.toLowerCase() : k,
  )
  const data = Object.fromEntries([...fields, 'Captured UTC'].map((k) => [k, all[k]]))
  expect(data.Entry).toBe(pin.id)
  expect(data['Flight model']).toBe('Experiment')
  expect(data['Captured UTC']).toBe(
    new Date(pin.peak).toISOString().replace('T', ' ').replace('Z', ' UTC'),
  )
  for (const k of fields) expect(data[k], k).toBeTruthy()
  if (id === 'A04') {
    // A combined head can hide its individual branches. Inspect the actual
    // track list and one fragment instead of counting streaks in the crop.
    await click(p, 'Edit experiment', 'Breakup')
    const components = p.getByRole('combobox', { name: 'Inspect flight component' })
    await expect(components.locator('option')).toHaveCount(16)
    await expect(p.getByText('10 active tracks', { exact: true })).toBeVisible()
    await components.selectOption(pin.id + '/fragment')
    await expect(components).toHaveValue(pin.id + '/fragment')
    await click(p, 'Close panel')
    await button(p, 'Play').focus()
    const branch = await readings(p)
    expect(branch['Emitted optical power']).toMatch(/\d/)
    expect(branch['Emitted optical power']).not.toBe(data['Emitted optical power'])
    expect(branch['Reference field chance']).toBe(data['Reference field chance'])
    data['Fragment peak UTC'] = branch['Captured UTC']
    data['Fragment optical power'] = branch['Emitted optical power']
  }
  await click(p, 'Back to observation')
  return { data, image }
}

for (const id of views(engine)) {
  test(visualTitle(id), async ({ page: p }, info) => {
    await start(p)
    await expect(p).toHaveTitle(/Emberwane/)
    await expect(p.locator('vite-error-overlay')).toHaveCount(0)
    const name = id === 'horizon' ? 'A06' : id
    const input = readFileSync(join(process.env.EMBER_AUTHORED_DIR!, name + '.emberwane.json'))
    const file: ScenarioFile = JSON.parse(input.toString())
    const pin = id === 'horizon' ? horizon : pins[id]
    const { az, alt } = targets[id]
    const scene = file.scenario
    const opening = {
      ...scene.opening,
      time: { kind: 'absolute' as const, utcMs: pin.peak },
      view: { azimuth: az, altitude: alt, fov: 8 },
      rate: 1,
      autoplay: false,
    }
    const presentation = {
      ...scene.presentation,
      milkyWay: false,
      twinkling: false,
      grassMotion: false,
      paths: false,
      entries: false,
      enhanced: true,
    }
    const frame = (flights: boolean) => ({
      ...file,
      scenario: { ...scene, opening, presentation: { ...presentation, flights } },
    })
    await open(p, frame(false))
    const control = await crop(p)
    const prepareMs = await open(p, frame(true))
    const clock = p.getByLabel('Simulation UTC', { exact: true })
    // The observation HUD ticks in whole seconds. Flight exposes milliseconds.
    const tick = Math.floor(pin.peak / 1000) * 1000
    const utc = new Date(tick).toISOString()
    await expect(clock).toHaveAttribute('datetime', utc)
    const direct = await crop(p)
    const light = await contribution(p, control, direct)
    const attach = (label: string, image: Buffer) =>
      info.attach(label, { contentType: 'image/png', body: image })
    await attach('control', control)
    await attach('direct', direct)
    const silent = id === 'A07'
    if (silent) {
      expect(direct.equals(control)).toBe(true)
      await click(p, 'Explore', 'Authored meteors')
      const list = p.getByRole('dialog')
      for (const reason of ['no visible light', 'landscape hides', 'Below the horizon'])
        await expect(list).toContainText(reason)
      await expect(list.getByRole('button', { name: 'Watch', disabled: true })).toHaveCount(3)
      await expect(list.getByRole('button', { name: 'Inspect', disabled: false })).toHaveCount(3)
      await click(p, 'Close meteor dialog')
    } else expect(light.core, JSON.stringify(light)).toBeGreaterThan(0)
    const first = silent ? null : await inspect(p, id)
    if (first) await attach('flight', first.image)
    await click(p, 'Camera')
    const bearing = p.getByRole('spinbutton', { name: 'Azimuth', exact: true })
    const away = Math.round(az + 180) % 360
    await bearing.fill(String(away))
    await bearing.press('Enter')
    await click(p, 'Close camera')
    await expect(p.getByTestId('azimuth')).toHaveText(String(away).padStart(3, '0') + '°')
    await click(p, 'Forward 10 seconds')
    await expect(clock).toHaveAttribute('datetime', new Date(tick + 10000).toISOString())
    await click(p, 'Rewind 10 seconds', 'Reset view')
    await expect(clock).toHaveAttribute('datetime', utc)
    await expect(p.getByTestId('azimuth')).toHaveText(
      String(Math.round(az) % 360).padStart(3, '0') + '°',
    )
    const recovered = await crop(p)
    await attach('recovered', recovered)
    expect(recovered.equals(direct), 'ordinary replay pixels').toBe(true)
    if (first) {
      const second = await inspect(p, id)
      await attach('flight-recovered', second.image)
      expect(second.data).toEqual(first.data)
      expect(second.image.equals(first.image), 'inspection replay pixels').toBe(true)
    }
    info.annotations.push({
      type: 'authored',
      description: JSON.stringify({
        id,
        utc,
        light,
        prepareMs,
        opening,
        readings: first?.data ?? null,
        input: sha256(input),
      }),
    })
  })
}
