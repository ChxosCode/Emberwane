// A frame's index is not its time. In particular, an extra measured peak
// can fall a fraction of a millisecond from an ordinary playback sample.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sha256 } from '../../release/artifact.ts'
import type { Shot } from './captureReview.ts'
import type { PeakTime } from './lightingSequence.ts'
import type { View } from '../../../src/observer/view.ts'
import { profileLabels, profileSettings } from './profiles.ts'

export const tracks = [
  { id: 'CL24', cue: 'Slow pan across the tower crest' },
  { id: 'CL31', cue: 'Rapid turn and zoom across the horizon' },
  { id: 'CL03', cue: 'Crossing layers over the ridge' },
  { id: 'CL04', cue: 'Last light across the ice streaks' },
  { id: 'CL28', cue: 'Sunset to twilight' },
  { id: 'CL34', cue: 'Moving clearing' },
  { id: 'CL06', cue: 'Geminid below the Moon' },
  { id: 'CL22', cue: 'Geminid through a moving gap' },
  { id: 'CL07', cue: 'Aurora through the banks' },
  { id: 'CL08', cue: 'Twin fireballs and the fading flash' },
]
export const finalists = (['balanced', 'linear'] as const).map((key) => ({
  key,
  label: profileLabels[key],
  choice: profileSettings[key],
}))

export function visualTimeline(
  id: string,
  utcMs: number,
  view: View,
  quick: boolean,
  peaks: PeakTime[],
) {
  const count = quick ? 20 : 80
  const meteor = id === 'CL06' || id === 'CL22'
  const fast = meteor || id === 'CL08'
  const fps = quick ? (fast ? 20 : 10) : fast ? 40 : 20
  const durationMs = (count * 1000) / fps
  // Keep the complete 30 minute sunset and 20 second wind path in both
  // recordings. The other eight tracks run in ordinary simulation time.
  const rate = id === 'CL28' ? 1800000 / durationMs : id === 'CL03' ? 20000 / durationMs : 1
  const from = id === 'CL03' ? -8000 : (-durationMs * rate) / 2
  const times = new Set(
    Array.from({ length: count }, (_, i) => utcMs + from + (i * rate * 1000) / fps),
  )
  const marks: PeakTime[] = meteor
    ? peaks
    : [{ label: id === 'CL08' ? 'Flash' : 'Key moment', utcMs }]
  if (meteor) {
    assert.deepEqual(
      peaks.map((p) => p.label),
      ['Emission peak', 'Clear peak', 'Cloudy peak'],
    )
    assert.equal(peaks[2]!.utcMs - peaks[1]!.utcMs, id === 'CL06' ? -3.25 : -78.15625)
    assert(peaks.every((m) => Math.abs(m.utcMs - utcMs) < 100))
  }
  for (const m of marks) times.add(m.utcMs)
  const positions = [...times]
    .sort((a, b) => a - b)
    .map((t) => {
      const seconds = (t - utcMs) / 1000
      const v = { ...view }
      if (id === 'CL24' || id === 'CL04') v.azimuth += seconds * 2
      if (id === 'CL31') {
        const u = (seconds * 1000) / durationMs
        v.azimuth += 7 * u
        v.fov *= 2 ** (-2 * u)
      }
      return { ...v, utcMs: t, atMs: (t - utcMs - from) / rate }
    })
  const index = (at: number) => positions.findIndex((f) => f.utcMs === at)
  const markers = marks.map((m) => ({ index: index(m.utcMs), label: m.label }))
  const key = index(utcMs)
  assert(key >= 0 && positions[0]!.atMs === 0 && positions.at(-1)!.atMs < durationMs)
  return { positions, key, markers, durationMs, rate, fps }
}

type Position = ReturnType<typeof visualTimeline>['positions'][number]
export type VisualCase = Shot & {
  reference: { file: string; hash: string }
  images: {
    key: string
    label: string
    file: string
    difference: null
    choice: (typeof finalists)[number]['choice']
  }[]
  clip: Omit<ReturnType<typeof visualTimeline>, 'positions'> & {
    frames: (Position & { files: string[]; hashes: string[] })[]
  }
}

export async function verifyVisual(dir: string, requireComplete = true) {
  const report = JSON.parse(await readFile(join(dir, 'results.json'), 'utf8'))
  assert.equal(report.edition, 'C.5.5')
  assert.equal(report.mode, 'motion')
  assert.equal(report.variant, 'integrated')
  assert.equal(report.quality, 'standard')
  assert.equal(report.maxSamples, 64)
  assert.equal(report.spacingM, 350)
  assert.equal(report.device.width, 1280)
  assert.equal(report.device.height, 800)
  assert.equal(report.device.dpr, 1)
  assert.equal(typeof report.quick, 'boolean')
  const quick: boolean = report.quick
  const shots: VisualCase[] = report.results
  const scenes = shots.map((s) => s.id)
  assert(scenes.length && new Set(scenes).size === scenes.length)
  assert(scenes.every((id) => tracks.some((t) => t.id === id)))
  if (requireComplete) assert.deepEqual([...scenes].sort(), tracks.map((t) => t.id).sort())
  let pairs = 0,
    files = 0
  async function verify(file: string, hash: string, expected: string) {
    assert.equal(file, expected)
    const png = await readFile(join(dir, file))
    assert.equal(sha256(png), hash, 'Changed frame ' + file)
    assert.equal(png.readUInt32BE(16), 1280)
    assert.equal(png.readUInt32BE(20), 800)
    files++
  }
  for (const shot of shots) {
    const { id, clip, images, reference } = shot
    assert.equal(shot.generator, id === 'CL03' ? 'sculpted' : 'specialized')
    assert.equal(shot.seed, shot.field.seed)
    if (id === 'CL06' || id === 'CL22') {
      assert.equal(shot.utcMs, Date.parse('2024-12-14T08:06:07.991Z'))
      assert.equal(shot.seed, 126)
    }
    const peaks = clip.markers.map((m) => ({ label: m.label, utcMs: clip.frames[m.index]!.utcMs }))
    const { positions, ...plan } = visualTimeline(id, shot.utcMs, shot.view, quick, peaks)
    const { frames, ...meta } = clip
    assert.deepEqual(meta, plan)
    assert.equal(frames.length, positions.length)
    assert.deepEqual(
      images,
      finalists.map((a, i) => ({ ...a, file: frames[clip.key]!.files[i]!, difference: null })),
    )
    for (const [i, f] of frames.entries()) {
      const { files: names, hashes, ...pose } = f
      assert.deepEqual(pose, positions[i])
      assert.equal(names.length, 2)
      assert.equal(hashes.length, 2)
      for (const [j, side] of finalists.entries())
        await verify(names[j]!, hashes[j]!, framePrefix(id, i) + '-' + side.key + '.png')
      pairs++
    }
    for (const j of [0, 1])
      assert(new Set(frames.map((f) => f.hashes[j])).size > 1, 'No motion in ' + id)
    await verify(reference.file, reference.hash, id + '-detail.png')
  }
  return { quick, scenes, pairs, files }
}

export function framePrefix(id: string, index: number) {
  return 'frames/' + id + '-' + String(index).padStart(3, '0')
}
