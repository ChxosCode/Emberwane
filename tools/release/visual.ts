import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { summary } from '../visual/measurements.ts'
import type { CaptureResult } from '../visual/run.ts'
import type { measurePerformance } from '../visual/performance.ts'

type Environment = {
  browser: string
  platform: string
  arch: string
  profile: string
  viewport: { width: number; height: number }
  dpr: number
}
type Reference = Environment & {
  renderer: string
  floatBuffer: boolean
  stills: number
  skyControls: number
  measurementsSha256: string
  defaultSettings: object
  scenes: Record<string, { name: string; stills: number; settings: object }>
}
type Capture = Environment & {
  schema: number
  kind: string
  visibility: string
  performance: Awaited<ReturnType<typeof measurePerformance>> | null
  results: CaptureResult[]
}

const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
// Reviewed A.1 manifest in revision 65a5f24. The manifest pins the CSV,
// and each row pins the corresponding full image and optional control.
const reference = {
  dir: join(import.meta.dirname, '../../docs/gold/pre-gold'),
  manifestSha256: 'cda4776fa324b9cf01678c42f8e3d13646d17c64a54171c5dd2be885348b417b',
}

function evidence(dir: string, name: string) {
  const path = join(dir, name)
  if (!lstatSync(path).isFile()) throw Error('Expected a regular file for ' + name)
  return readFileSync(path)
}

function measurementRows(csv: string) {
  const [header, ...lines] = csv.trimEnd().split('\n')
  if (!header?.startsWith('file,utcMs,')) throw Error('Unknown measurements format')
  const rows = new Map<string, string>()
  for (const line of lines) {
    const file = line.split(',')[0]!
    if (!/^V\d\d[\w+-]*\.png$/.test(file) || rows.has(file))
      throw Error('Invalid or repeated frame ' + file)
    rows.set(file, line)
  }
  return rows
}

/** Compare only a completed capture against the reviewed reference. Exact
 * PNG and CSV agreement requires the same browser and rendering device.
 * Even on a different device, missing output and invalid hashes are errors. */
export function compareVisual(dir: string, requireMotion = false, baseline = reference) {
  const failures: string[] = [],
    missing: string[] = [],
    review: string[] = [],
    changes: string[] = []
  const clips: string[] = []
  let stills = 0,
    skyControls = 0,
    measurementsSha256 = ''
  let performance: Capture['performance'] = null
  try {
    const manifest = evidence(baseline.dir, 'manifest.json')
    if (digest(manifest) !== baseline.manifestSha256)
      failures.push('Reference manifest digest mismatch')
    const base: Reference = JSON.parse(manifest.toString()).capture
    const csv = evidence(baseline.dir, 'measurements.csv')
    if (digest(csv) !== base.measurementsSha256) failures.push('Reference CSV digest mismatch')
    const rows = measurementRows(csv.toString())
    if (rows.size !== base.stills) throw Error('Incomplete pre-Gold measurement table')
    const expected = new Set(Object.keys(base.scenes))
    const data: Capture = JSON.parse(evidence(dir, 'manifest.json').toString())
    if (
      data.kind !== 'live' ||
      data.schema !== 3 ||
      data.visibility !== 'terrain-history-v1' ||
      !Array.isArray(data.results)
    )
      throw Error('Expected a complete live visual capture')
    const measured = evidence(dir, 'measurements.csv')
    measurementsSha256 = digest(measured)
    if (summary(data.results) !== measured.toString())
      failures.push('Capture manifest disagrees with measurements.csv')
    const actual = measurementRows(measured.toString())
    for (const key of ['browser', 'arch', 'platform', 'dpr', 'profile', 'viewport'] as const) {
      const value = data[key]
      if (value == null) missing.push('Missing ' + key)
      else if (!equal(key === 'browser' ? 'Chromium ' + value : value, base[key]))
        review.push(key + ' differs from the reference')
    }

    const images = new Set<string>()
    const checkPng = (file: string, hash: string) => {
      if (images.has(file)) {
        failures.push('Repeated ' + file)
        return
      }
      images.add(file)
      const bytes = evidence(dir, file)
      if (
        bytes.length < 24 ||
        bytes.readUInt32BE(0) !== 0x89504e47 ||
        bytes.readUInt32BE(16) !== data.viewport.width * data.dpr ||
        bytes.readUInt32BE(20) !== data.viewport.height * data.dpr ||
        digest(bytes) !== hash
      )
        failures.push('Invalid PNG or digest: ' + file)
    }
    for (const { scene, settings, device, images: shots, clip } of data.results) {
      const id = scene.id
      if (!expected.delete(id)) {
        failures.push('Unexpected or repeated scene ' + id)
        continue
      }
      const source = base.scenes[id]!
      if (
        scene.name !== source.name ||
        scene.entry !== settings.event?.id ||
        !equal(settings, { ...base.defaultSettings, ...source.settings })
      )
        failures.push(id + ' observation or settings changed')
      if (shots.length !== source.stills)
        missing.push(id + ' expected ' + source.stills + ' stills, got ' + shots.length)
      if (!device?.renderer || typeof device.floatBuffer !== 'boolean')
        missing.push(id + ' missing renderer information')
      else if (device.renderer !== base.renderer || device.floatBuffer !== base.floatBuffer)
        review.push(id + ' renderer or float capability differs')
      for (const shot of shots) {
        if (!shot.file.startsWith(id) || !rows.has(shot.file)) {
          failures.push('Unexpected frame ' + shot.file)
          continue
        }
        const row = rows.get(shot.file)!
        if (row !== actual.get(shot.file)) changes.push(shot.file)
        if (
          shot.file === id + '.png' &&
          (shot.utcMs !== settings.targetMs || !equal(shot.view, scene.view))
        )
          failures.push(id + ' primary time or view changed')
        rows.delete(shot.file)
        checkPng(shot.file, shot.sha256)
        stills++
        if (shot.background) {
          const control = shot.file.replace(/\.png$/, '-sky.png')
          if (shot.background.file !== control) failures.push('Wrong sky control for ' + shot.file)
          checkPng(control, shot.background.sha256)
          skyControls++
        }
      }
      // Timing and compression can vary. The capture stage decodes the
      // recording and checks its dimensions and duration before publication.
      if (requireMotion && ['V02', 'V04', 'V08'].includes(id)) {
        const file = id + '.webm'
        if (
          !clip ||
          clip.file !== file ||
          !(clip.decodedFrames >= 2) ||
          !(clip.to > clip.from && clip.speed === 1 && clip.elapsedMs >= clip.to - clip.from) ||
          !(clip.bytes > 0) ||
          evidence(dir, file).length !== clip.bytes
        )
          missing.push('Missing or incomplete clip ' + file)
        else clips.push(file)
      }
    }
    for (const id of expected) missing.push('Missing scene ' + id)
    for (const file of rows.keys()) missing.push('Missing frame ' + file)
    for (const file of readdirSync(dir))
      if (file.endsWith('.png') && !images.has(file)) failures.push('Unlisted image ' + file)
    if (skyControls !== base.skyControls || stills !== base.stills)
      missing.push('Incomplete image set')
    if (measurementsSha256 !== base.measurementsSha256 && !review.length && !missing.length)
      failures.push('Changed reference measurements or image hashes')
    performance = data.performance
    if (
      requireMotion &&
      (clips.length !== 3 ||
        !performance?.quiet?.raf?.fps ||
        !performance.meteor?.raf?.fps ||
        !(performance.meteor.meteorDraws > 0))
    )
      missing.push('Incomplete playback evidence')
  } catch (error) {
    missing.push(error instanceof Error ? error.message : String(error))
  }
  const status = failures.length
    ? 'fail'
    : missing.length
      ? 'incomplete'
      : review.length
        ? 'review required'
        : 'pass'
  return {
    status,
    stills,
    skyControls,
    clips,
    measurementsSha256,
    performance,
    failures,
    missing,
    review,
    changes,
  } as const
}
