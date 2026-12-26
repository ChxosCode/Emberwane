import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import { cloudFrame, cloudTransmission, densityAt } from '../../../src/simulation/clouds/field.ts'
import type { Morphology } from '../../../src/simulation/clouds/morphology.ts'
import {
  weather,
  placeRegion,
  editRegion,
  type Weather,
  type Ray,
} from '../../../src/simulation/clouds/weather.ts'
import type { TestRay } from './probeClouds.ts'
import type { Method } from './weather.ts'
import { sha256 } from '../../release/artifact.ts'

const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
const label = (p: Page, name: string) => p.getByLabel(name, { exact: true })
const stats = (p: Page) => p.evaluate(() => window.cloudResources!())
const hash = async (p: Page, x?: number) =>
  sha256(await p.screenshot(x === undefined ? {} : { clip: { x, y: 98, width: 566, height: 600 } }))
function vector(a: number, h: number): Ray {
  const q = Math.sqrt(1 - h * h)
  return { x: q * Math.sin(a), y: h, z: -q * Math.cos(a) }
}

export async function parity(p: Page, morphology?: Morphology) {
  const at = 1797285608000
  const site = { radius: 6371.18 }
  const base = weather('layered', 12343, at - 8000, site)
  const near = vector(0.16, 0.025),
    up = vector(0, 1)
  const gaps = editRegion(
    placeRegion(
      placeRegion(weather('overcast', 56789, at, site), 'low', 'clearing', near, at),
      'high',
      'cloud',
      up,
      at,
    ),
    1,
    { radius: 0.15 },
    at,
  )
  const single = placeRegion(weather('clear', 0, at, site), 'low', 'cloud', up, at)
  const checks: { w: Weather; time: number }[] = [
    { w: base, time: at },
    { w: base, time: at + 43200000 },
    { w: gaps, time: at },
    { w: gaps, time: at + 7000 },
    { w: single, time: at },
    { w: weather('front', 999999, at, site), time: at + 350000 },
    { w: weather('veil', 32, at, site), time: at },
  ]
  let density = 0,
    transmission = 0
  const results = []
  for (const { w: input, time } of checks) {
    const w = morphology ? { ...input, morphology } : input
    const frame = cloudFrame(w, time)
    const rays = [
      near,
      up,
      vector(0.000001, 0.5),
      vector(-0.000001, 0.5),
      vector(1, 0),
      vector(0.16, 0.027),
      vector(0.16, 0.022),
    ]
    const points: TestRay[] = Array.from({ length: 56 }, (_, i) => {
      const ray = rays[i] ?? vector(i * 2.39996, (i + 0.5) / 56)
      const distance =
        i <= 6 ? 2000 : i % 5 === 0 ? w.low.base : i % 5 === 1 ? 3 : i % 5 === 2 ? 10 : 2000
      const east =
        i % 9 === 0 ? ((1 - frame.low.offsets[0]![0]) / 0.019) * w.low.scale : 3.7 * i - 100
      return {
        ...ray,
        distance,
        h: 0.12 + (i % 8) * 0.105,
        deck: i % 2,
        east,
        south: Math.sin(i * 7) * 5,
      }
    })
    const gpu = await p.evaluate(({ w, time, points }) => window.probeClouds!(w, time, points), {
      w,
      time,
      points,
    })
    const readings = points.map((point, i) => {
      const rho = densityAt(
        point.deck === 0 ? frame.low : frame.high,
        point.east,
        point.south,
        point.h,
      )
      const cpu = cloudTransmission(frame, point, point.distance)
      const delta = Math.abs(cpu - gpu[i]!.beam)
      density = Math.max(density, Math.abs(rho - gpu[i]!.density))
      transmission = Math.max(transmission, delta)
      return { point, cpu, density: rho, gpu: gpu[i]!, delta }
    })
    results.push({ seed: w.seed, time, readings })
  }
  const uniform = [0, 1, 1.92, 3, 8.3, 100, 1000].flatMap((distance) =>
    [1, 0.25, 0.001].map((h) => ({
      ...vector(0, h),
      distance,
      deck: 0,
      h: 0.5,
      east: 0,
      south: 0,
    })),
  )
  const slabs = await p.evaluate(
    ({ base, at, uniform }) => window.probeClouds!(base, at, uniform, true),
    { base, at, uniform },
  )
  const slabErrors = uniform.map((ray, i) => {
    const radius = base.radius,
      b = ray.y * radius
    const intersection = (h: number) =>
      Math.min(ray.distance, Math.sqrt(b * b + h * (2 * radius + h)) - b)
    const depth = [base.low, base.high].reduce(
      (sum, l) =>
        sum + (l.depth * (intersection(l.base + l.thickness) - intersection(l.base))) / l.thickness,
      0,
    )
    return Math.abs(Math.exp(-depth) - slabs[i]!.beam)
  })
  const slabError = Math.max(...slabErrors)
  console.log('Uniform direct paths', slabErrors.length, 'maximum', slabError)
  assert(slabError <= 0.001)
  const worst = results.flatMap((r) => r.readings).sort((a, b) => b.delta - a.delta)[0]
  const worstDensity = results
    .flatMap((r) => r.readings)
    .sort((a, b) => Math.abs(b.density - b.gpu.density) - Math.abs(a.density - a.gpu.density))[0]
  console.log('Largest density discrepancy', worstDensity)
  console.log(
    'Matched probes',
    results.length * 56,
    'density',
    density,
    'transmission',
    transmission,
    'worst',
    worst,
  )
  assert(transmission <= 0.01 && density <= 0.01, 'Check CPU and GPU agreement')
  return { density, transmission, slabError, results }
}

export async function verifyClouds(
  p: Page,
  engine: string,
  byte: boolean,
  shot: (p: Page, name: string) => Promise<string>,
  select: (p: Page, id: string) => Promise<void>,
  frame: (p: Page, method: Method, offset?: number) => Promise<void>,
) {
  const stage = async (name: string) => shot(p, engine + '-' + name)
  const canvas = p.locator('canvas')
  await expect(p.getByRole('main', { name: 'Phase C cloud study' })).toBeVisible()
  await expect(b(p, 'Clouds')).toHaveAttribute('aria-pressed', 'true')
  const opening = await stage('opening')
  const original = await stats(p)
  assert(original.targets === 1 && original.bytes <= 32 * 1024 ** 2)
  if (byte) assert(!original.floating)
  const probes = await parity(p)
  await b(p, 'Pause at key moment').click()
  await b(p, 'Hide controls').click()
  const reference = await hash(p),
    left = await hash(p, 10)
  await frame(p, 'B', 700000)
  assert.notEqual(await hash(p), reference)
  await frame(p, 'B')
  assert.equal(await hash(p), reference)
  await frame(p, 'off')
  const right = await hash(p, 694)
  assert.equal((await stats(p)).bytes, 0)
  await frame(p, 'B')
  await canvas.press('h')
  await b(p, 'Split view').click()
  await expect(label(p, 'Right method')).toHaveValue('off')
  await stage('comparison')
  await canvas.press('h')
  assert.equal(await hash(p, 10), left)
  assert.equal(await hash(p, 694), right)
  await canvas.press('h')
  await label(p, 'Right method').selectOption('C')
  await settle(p)
  assert.equal((await stats(p)).targets, 2)
  await p.getByRole('slider', { name: 'Comparison divider' }).press('Shift+ArrowRight')
  await b(p, 'Swap sides').click()
  await b(p, 'Close comparison').click()
  await settle(p)
  assert.equal((await stats(p)).targets, 1)
  await b(p, 'Transmission').click()
  await expect(p.getByText('100% direct', { exact: false })).toBeVisible()
  await b(p, 'Clouds').click()
  await b(p, 'Adjust clouds').click()
  await stage('weather')
  await b(p, 'Air').click()
  await label(p, 'Sunlight').uncheck()
  await label(p, 'Moonlight').uncheck()
  await b(p, 'Hide controls').click()
  await settle(p)
  assert.notEqual(await hash(p), reference)
  await canvas.press('h')
  await b(p, 'Adjust clouds').click()
  await label(p, 'Sunlight').check()
  await label(p, 'Moonlight').check()
  await b(p, 'Weather').click()
  const seed = label(p, 'Weather seed')
  await seed.fill('42x')
  await seed.press('Enter')
  await expect(seed).toHaveAttribute('aria-invalid', 'true')
  await seed.press('Escape')
  await expect(seed).toHaveValue('25')
  await label(p, 'Weather preset').selectOption('clear')
  await settle(p)
  await b(p, 'Hide controls').click()
  const zero = await hash(p)
  await frame(p, 'off')
  assert.equal(await hash(p), zero)
  await frame(p, 'B')
  await canvas.press('h')
  await b(p, 'Adjust clouds').click()
  await b(p, 'Regions').click()
  await b(p, 'Add cloud').click()
  await canvas.press('Enter')
  await expect(label(p, 'Selected region')).toHaveValue('1')
  await stage('region')
  await b(p, 'Hide controls').click()
  assert.notEqual(await hash(p), zero, 'Missing independent cloud')
  await canvas.press('h')
  await b(p, 'Adjust clouds').click()
  await b(p, 'Clear a gap').click()
  await b(p, 'Place at center').click()
  await expect(label(p, 'Selected region')).toHaveValue('2')
  await label(p, 'Radius').press('End')
  await b(p, 'Weather').click()
  await label(p, 'Weather preset').selectOption('overcast')
  await label(p, 'Base above site').press('End')
  await label(p, 'Thickness').press('End')
  await b(p, 'Regenerate weather').click()
  await b(p, 'Readings').click()
  await b(p, 'Read sky at center').click()
  await expect(p.getByText('100.00%', { exact: true }).last()).toBeVisible({ timeout: 15000 })
  await b(p, 'Regions').click()
  await expect(label(p, 'Selected region').locator('option')).toHaveCount(2)
  await b(p, 'Reset local edits').click()
  await expect(label(p, 'Selected region')).toHaveCount(0)
  await b(p, 'Undo reset').click()
  await expect(label(p, 'Selected region').locator('option')).toHaveCount(2)
  await b(p, 'Remove').click()
  await expect(label(p, 'Selected region').locator('option')).toHaveCount(1)
  await b(p, 'Weather').click()
  await label(p, 'Optical depth').press('Home')
  await settle(p)
  assert.equal((await stats(p)).targets, 0)
  await b(p, 'Close panel').click()
  await select(p, 'CL06')
  await frame(p, 'B')
  await b(p, 'Adjust clouds').click()
  await b(p, 'Readings').click()
  await b(p, 'Measure meteor').click()
  await expect(p.getByText('Peak shift')).toBeVisible({ timeout: 15000 })
  const measurements = await p.locator('aside dl').first().innerText()
  assert.match(measurements, /\+1\.72 mag/)
  assert.match(measurements, /\+2\.43 mag/)
  await stage('meteor')
  await b(p, 'Close panel').click()
  await b(p, 'Hide controls').click()
  const moon = await hash(p)
  await frame(p, 'B', 100000)
  await frame(p, 'B')
  assert.equal(await hash(p), moon)
  await canvas.press('h')
  await b(p, 'Adjust clouds').click()
  await p.getByRole('combobox', { name: 'Resolution' }).selectOption('light')
  await b(p, 'Readings').click()
  await b(p, 'Measure meteor').click()
  await expect(p.getByText('Peak shift')).toBeVisible({ timeout: 15000 })
  assert.equal(await p.locator('aside dl').first().innerText(), measurements)
  await b(p, 'Close panel').click()
  await canvas.press('r')
  await p.waitForFunction(() => window.cloudStudy.replaying)
  await p.waitForFunction(() => !window.cloudStudy.replaying)
  assert.deepEqual(
    await p.evaluate(() => [window.cloudStudy.playing, window.cloudStudy.elapsedMs]),
    [false, 7991],
  )
  await p.setViewportSize({ width: 390, height: 844 })
  await b(p, 'Adjust clouds').tap()
  await b(p, 'Regions').tap()
  await b(p, 'Add cloud').tap()
  await p.touchscreen.tap(165, 195)
  await expect(label(p, 'Selected region')).toBeVisible()
  await stage('phone')
  await b(p, 'Move region').tap()
  await b(p, 'Cancel placement').tap()
  await label(p, 'Strength').press('ArrowLeft')
  await p.setViewportSize({ width: 568, height: 320 })
  await b(p, 'Weather').tap()
  await stage('landscape')
  await b(p, 'Close panel').tap()
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1024, 720],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const clipped = await p.evaluate(() =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.study-controls button,.scene-choice,.study-playback time',
        ),
      )
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width > 0 &&
            (r.left < -0.1 || r.right > innerWidth + 0.1 || r.y < 0 || r.bottom > innerHeight + 0.1)
          )
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent),
    )
    assert.deepEqual(clipped, [], String(width))
  }
  // Context loss is optional on some WebKit drivers.
  const recovery = await p.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const control = gl.getExtension('WEBGL_lose_context')
    if (!control) return false
    control.loseContext()
    setTimeout(() => control.restoreContext(), 250)
    return true
  })
  if (recovery) {
    await p.waitForTimeout(500)
    await p.waitForFunction(() => window.cloudStudy.ready)
    await settle(p)
    assert.equal(await p.evaluate(() => window.cloudStudy.settings.field!.regions.length), 1)
    assert.equal((await stats(p)).targets, 1)
  }
  return { opening, original, measurements, probes, recovery }
}
