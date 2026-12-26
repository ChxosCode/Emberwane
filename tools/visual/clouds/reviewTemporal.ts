// Record each treatment end to end. Switching profiles or using ordinary
// seeks between motion frames would clear the very history under study.
import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'
import type { TemporalProfile } from '../../../src/renderer/clouds/temporal.ts'
import { captureSession, peaks, selectShot, type Shot } from './captureReview.ts'
import { panResidual, type PanCrop } from './panResidual.ts'
import { detailAtKey } from './reconstructionEvidence.ts'
import { cropFor, towerCrop, type Pose } from './spatialGallery.ts'
import {
  isTemporal,
  selectProfiles,
  selectTracks,
  temporalLabels,
  temporalPlan,
  type TemporalClip,
} from './temporalGallery.ts'

const session = captureSession('C.5.4.4b')
const { count, source, save, run } = session
const clips = selectTracks(session.tracks)
const selected = selectProfiles(session.profiles)
const ids = session.scenes([], clips)
assert(
  Number.isInteger(count) && count % 2 === 0 && count >= 6 && count <= 48,
  'Use 6–48 even frames',
)

const strength = 65
type Profile = TemporalProfile | 'dense'
async function prepare(p: Page, shot: Shot, profile: Profile) {
  const actual = await p.evaluate(
    async ({ profile, strength }) => {
      const study = window.cloudStudy
      if (!window.temporalTrack) throw Error('Missing temporal playback hooks')
      const cfg = study.settings
      const name = profile === 'dense' ? 'linear' : profile
      Object.assign(cfg, {
        method: profile === 'dense' ? 'C' : 'B',
        split: false,
        temporalLeft: name,
        temporalRight: name,
        temporalView: 'final',
        historyStrength: strength,
        historyReset: cfg.historyReset + 1,
      })
      await study.settle()
      return {
        id: study.scene.id,
        landscape: study.landscape,
        field: cfg.field,
        structure: cfg.structure,
        tuning: cfg.tuning,
        air: cfg.air,
        left: cfg.left,
        sunlight: study.sunlight,
        moonlight: study.moonlight,
      }
    },
    { profile, strength },
  )
  for (const k of [
    'id',
    'landscape',
    'field',
    'structure',
    'tuning',
    'air',
    'sunlight',
    'moonlight',
  ] as const)
    assert.deepEqual(actual[k], shot[k], k)
  assert.equal(actual.left, shot.generator)
}
async function pose(p: Page, shot: Shot, trial: Profile, target: Pose, reset: boolean) {
  const result = await p.evaluate(
    async ({ target, trial, reset, strength }) => {
      const study = window.cloudStudy,
        cfg = study.settings
      const { utcMs, ...view } = target
      if (trial === 'dense') {
        Object.assign(study.view, view)
        study.seek(utcMs - study.scene.startUtcMs)
        await study.settle()
      } else await window.temporalTrack!.step({ view, utcMs, reset })
      const stats = window.cloudResources!()
      if (
        !study.ready ||
        study.playing ||
        document.hidden ||
        cfg.quality !== 'standard' ||
        cfg.split ||
        cfg.temporalView !== 'final' ||
        cfg.historyStrength !== strength ||
        cfg.maxSamples !== 64 ||
        cfg.spacingM !== 350 ||
        cfg.precision !== 'auto' ||
        cfg.isolation !== 'both' ||
        cfg.frozen ||
        cfg.method !== (trial === 'dense' ? 'C' : 'B') ||
        (trial !== 'dense' && cfg.temporalLeft !== trial) ||
        stats.targets !== 1 ||
        stats.floating !== stats.floatSupported
      )
        throw Error(study.error || 'Unexpected temporal study state')
      return {
        id: study.scene.id,
        utcMs: study.utcMs,
        view: { ...study.view },
        width: stats.widths[0],
        used: stats.historyUsed[0] ?? false,
        status: stats.historyStatus[0] ?? 'Independent',
        bytes: stats.historyBytes,
      }
    },
    { target, trial, reset, strength },
  )
  assert.equal(result.id, shot.id)
  assert.deepEqual({ ...result.view, utcMs: result.utcMs }, target, 'Wrong temporal capture pose')
  assert.equal(result.width, trial === 'dense' ? 1280 : trial === 'detail' ? 512 : 384)
  if (reset || trial === 'dense' || !isTemporal(trial))
    assert.equal(result.used, false, 'Unexpected previous history')
  if (result.used) assert(result.bytes > 0, 'No storage for eligible history')
  return result
}

async function fresh(p: Page, target: Pose) {
  const state = async (direct: boolean) =>
    p.evaluate(
      async ({ direct, at }) => {
        const s = window.cloudStudy
        if (direct) {
          // Approach the same view from an unrelated position and time.
          s.view.azimuth += 48
          s.seek(62000)
          await s.settle()
          const { utcMs, ...view } = at
          Object.assign(s.view, view)
          s.seek(utcMs - s.scene.startUtcMs)
          await s.settle()
        } else await window.temporalTrack!.end()
        if (s.playing || !s.ready || window.cloudResources!().historyUsed[0])
          throw Error('Expected an independent paused frame')
        return { ...s.view, utcMs: s.utcMs }
      },
      { direct, at: target },
    )
  assert.deepEqual(await state(false), target)
  const endHash = sha256(await p.screenshot())
  assert.deepEqual(await state(true), target)
  const freshHash = sha256(await p.screenshot())
  assert.equal(endHash, freshHash, 'Stopping playback and direct seeking produced different frames')
  return { endHash, freshHash }
}

export type TemporalMotion = Awaited<ReturnType<typeof motion>>
async function motion(p: Page, shot: Shot, track: TemporalClip) {
  const marks = track.track === 'crossing' ? await peaks(p) : []
  if (marks.length)
    assert.equal(marks[2]!.utcMs - marks[1]!.utcMs, shot.id === 'CL06' ? -3.25 : -78.15625)
  const plan = temporalPlan(track, shot.utcMs, shot.view, count, marks, selected)
  const { id, timeline, key, profiles, frozen, denseSequence } = plan
  const methods: Profile[] = [...profiles]
  if (denseSequence) methods.push('dense')
  const frames = timeline.map((pose) => ({
    ...pose,
    files: [] as string[],
    hashes: [] as string[],
    used: [] as boolean[],
    status: [] as string[],
  }))
  const endings = new Map<TemporalProfile, Awaited<ReturnType<typeof fresh>>>()
  const filename = (i: number, trial: Profile) =>
    'frames/' + id + '-' + String(i).padStart(2, '0') + '-' + trial + '.png'
  for (const trial of methods) {
    await prepare(p, shot, trial)
    for (const [i, target] of timeline.entries()) {
      const sample = await pose(p, shot, trial, target, i === 0)
      const { file, hash } = await save(p, filename(i, trial))
      const frame = frames[i]!
      frame.files.push(file)
      frame.hashes.push(hash)
      frame.used.push(sample.used)
      frame.status.push(sample.status)
    }
    if (trial !== 'dense') endings.set(trial, await fresh(p, timeline.at(-1)!))
  }
  const linear = methods.indexOf('linear')
  for (const [i, profile] of profiles.entries()) {
    if (track.track === 'zoom')
      assert.equal(frames.at(-1)!.used[i], false, 'Zoom jump used history')
    if (track.track === 'diagonal' && !isTemporal(profile))
      assert.deepEqual(
        frames.map((f) => f.hashes[i]),
        frames.map((f) => f.hashes[i]).reverse(),
        'Fresh reversal mismatch',
      )
    const expected = isTemporal(profile) ? linear : i
    assert.equal(
      endings.get(profile)!.freshHash,
      frames.at(-1)!.hashes[expected],
      profile + ' pause did not return to the spatial result',
    )
    if (isTemporal(profile)) {
      assert.equal(
        frames[0]!.hashes[i],
        frames[0]!.hashes[linear],
        profile + ' reset changed the initial frame',
      )
      if (track.track === 'pan' && profile === 'camera')
        assert(
          frames.some((f) => f.used[i]),
          'Camera pan used no history',
        )
    }
  }
  const denseIndex = methods.indexOf('dense')
  async function referenceImage() {
    if (denseIndex >= 0)
      return { file: frames[key]!.files[denseIndex]!, hash: frames[key]!.hashes[denseIndex]! }
    await prepare(p, shot, 'dense')
    await pose(p, shot, 'dense', timeline[key]!, true)
    return save(p, 'frames/' + id + '-reference.png')
  }
  const reference = await referenceImage()
  const crop = cropFor(shot.id),
    towers = shot.id === 'CL24'
  async function aligned(area: PanCrop, difference = false) {
    if (!frozen || (difference && !denseSequence)) return []
    const result = await p.evaluate(panResidual, {
      pairs: frames.map((f) => (difference ? f.files.slice(0, denseIndex) : f.files).map(source)),
      ...(difference && { reference: frames.map((f) => source(f.files[denseIndex]!)) }),
      altitude: shot.view.altitude,
      fov: shot.view.fov,
      step: 0,
      crop: area,
      lossless: true,
      poses: timeline,
    })
    return [result.standard, result.reference, ...(result.additional ?? [])]
  }
  const primary = await aligned(crop),
    secondary = towers ? await aligned(towerCrop) : []
  const errors = await aligned(crop, true),
    towerErrors = towers ? await aligned(towerCrop, true) : []
  const images = []
  for (const [i, trial] of methods.entries()) {
    const file = frames[key]!.files[i]!
    async function compare(area: PanCrop) {
      const result = await p.evaluate(detailAtKey, {
        source: source(file),
        reference: source(reference.file),
        crop: area,
        rows: true,
      })
      assert(result.rowDelta !== undefined && Object.values(result).every(Number.isFinite))
      return { ...result, rowDelta: result.rowDelta }
    }
    const detail = await compare(crop),
      tower = towers ? await compare(towerCrop) : undefined
    const residual = primary[i],
      towerResidual = secondary[i]
    const eligible = frames.filter((f) => f.used[i]).length
    const errorResidual = errors[i],
      towerErrorResidual = towerErrors[i]
    const summary = [
      eligible + ' / ' + frames.length + ' eligible',
      ...(residual ? ['Aligned ' + residual.mean.toFixed(3)] : []),
      ...(towerResidual ? ['Towers ' + towerResidual.mean.toFixed(3)] : []),
      ...(errorResidual ? ['Aligned error ' + errorResidual.mean.toFixed(3)] : []),
      ...(towerErrorResidual ? ['Tower error change ' + towerErrorResidual.mean.toFixed(3)] : []),
      'Key edge error ' + detail.edgeMAE.toFixed(3),
      'Row change ' + detail.rowDelta.toFixed(3),
    ].join(' · ')
    images.push({
      key: trial,
      label: temporalLabels[trial],
      file,
      difference: null,
      summary,
      eligible,
      residual,
      towerResidual,
      errorResidual,
      towerErrorResidual,
      detail,
      tower,
      ...(trial !== 'dense' && endings.get(trial)),
    })
  }
  console.log(
    id,
    frames.length,
    'poses',
    ...images.map((v) =>
      [v.key, v.eligible, (v.towerResidual ?? v.residual)?.mean.toFixed(3)].join(' '),
    ),
  )
  const note = frozen
    ? 'Frozen UTC with a moving camera.'
    : 'Ordered 30 Hz simulation steps' +
      (marks.length ? ' with exact measured peaks inserted.' : '.')
  return {
    ...shot,
    id,
    sceneId: shot.id,
    track: track.track,
    name: shot.name + ' · ' + plan.cue,
    notes: note + ' ' + shot.notes,
    historyStrength: strength,
    reference,
    images,
    crop,
    ...(towers && { towerCrop }),
    clip: { fps: plan.fps, key, markers: plan.markers, frames },
  }
}

await run(async (p, id) => {
  const shot = await selectShot(p, id, true)
  const cases = []
  for (const track of clips.filter((c) => c.id === id)) cases.push(await motion(p, shot, track))
  return cases
}, ids)
