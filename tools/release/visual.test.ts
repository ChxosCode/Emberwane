import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { summary } from '../visual/measurements'
import type { CaptureResult } from '../visual/run'
import { compareVisual } from './visual'

const temporary: string[] = []
afterEach(() => {
  for (const dir of temporary.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex')

// Small synthetic manifest, real image bytes. No device, ignored baseline
// directory, GPU or external test capture is needed by the comparator tests.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'emberwane-visual-test-'))
  temporary.push(root)
  const dir = join(root, 'capture')
  mkdirSync(dir)
  const png = readFileSync('public/emberwane.png')
  const image = {
    file: 'V02.png',
    sha256: hash(png),
    background: { file: 'V02-sky.png', sha256: hash(png) },
    utcMs: 1000,
    width: 144,
    height: 144,
    view: { azimuth: 2, altitude: 3, fov: 70 },
    measurements: {
      region: { x: 0, y: 0, width: 144, height: 144 },
      meanLuma: 10,
      clippedPixels: 0,
      whitePixels: 0,
    },
  }
  const device = { renderer: 'test GPU', floatBuffer: true }
  const settings = {
    seed: 837294,
    targetMs: image.utcMs,
    appearanceVersion: 4,
    lens: { glare: 0 },
    trainOptics: { glare: 0 },
  }
  const environment = {
    browser: '1.2',
    platform: 'darwin',
    arch: 'arm64',
    profile: 'desktop',
    viewport: { width: 144, height: 144 },
    dpr: 1,
  }
  const scene = { id: 'V02', name: 'reference', view: image.view }
  const capture = {
    ...environment,
    schema: 3,
    kind: 'live',
    visibility: 'terrain-history-v1',
    performance: null,
    results: [{ scene, device, settings, images: [image], clip: null }],
  }
  const measure = () => summary(capture.results as unknown as CaptureResult[])
  const csv = measure()
  const base = {
    ...environment,
    browser: 'Chromium 1.2',
    ...device,
    stills: 1,
    skyControls: 1,
    measurementsSha256: hash(csv),
    defaultSettings: settings,
    scenes: { V02: { name: scene.name, stills: 1, settings: {} } },
  }
  writeFileSync(join(root, 'measurements.csv'), csv)
  const reference = JSON.stringify({ capture: base })
  writeFileSync(join(root, 'manifest.json'), reference)
  writeFileSync(join(dir, image.file), png)
  writeFileSync(join(dir, image.background.file), png)
  function save() {
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(capture))
    writeFileSync(join(dir, 'measurements.csv'), measure())
  }
  save()
  return {
    capture,
    root,
    device,
    dir,
    image,
    settings,
    save,
    check: (motion = false) =>
      compareVisual(dir, motion, { dir: root, manifestSha256: hash(reference) }),
  }
}

it('compares the referenced bytes, including controls, and requires separate motion evidence on release', () => {
  const { check } = fixture()
  expect(check()).toMatchObject({ status: 'pass', stills: 1, skyControls: 1 })
  expect(check(true).status).toBe('incomplete')
})
it.each(['manifest.json', 'measurements.csv', 'V02.png', 'V02-sky.png'])(
  'does not accept a partial capture missing %s',
  (name) => {
    const { dir, check } = fixture()
    rmSync(join(dir, name))
    expect(check().status).toBe('incomplete')
  },
)
it('reports a changed measurement by frame without trusting the capture hash', () => {
  const { image, dir, check, save } = fixture()
  image.measurements.meanLuma += 1
  save()
  expect(check()).toMatchObject({ status: 'fail', changes: ['V02.png'] })
  const previous = readFileSync(join(dir, 'measurements.csv'))
  writeFileSync(
    join(dir, 'measurements.csv'),
    previous.toString().replace('11.000000', '10.000000'),
  )
  expect(check().status).toBe('fail')
})
it.each(['manifest.json', 'measurements.csv'])('rejects changes to the reviewed %s', (name) => {
  const { root, check } = fixture()
  const path = join(root, name)
  writeFileSync(path, readFileSync(path, 'utf8') + '\n')
  expect(check().status).toBe('fail')
})
it('separates a different device from changed observation settings', () => {
  const { device, check, save, settings } = fixture()
  device.floatBuffer = false
  save()
  expect(check().status).toBe('review required')
  settings.seed++
  save()
  expect(check().status).toBe('fail')
})
it('catches an unreported change to the actual sky control even on another device', () => {
  const { capture, dir, check, save } = fixture()
  capture.browser = '3'
  save()
  expect(check().status).toBe('review required')
  writeFileSync(
    join(dir, 'V02-sky.png'),
    Buffer.concat([readFileSync('public/emberwane.png'), Buffer.from('damage')]),
  )
  expect(check().status).toBe('fail')
})
