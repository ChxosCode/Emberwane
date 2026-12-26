// Configuration B at matched camera positions and simulation instants.
// Collect this evidence separately from live GPU timing.
import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { captureSession, peaks, selectShot, type Shot } from './captureReview.ts'
import { imageStats } from './optimizationGallery.ts'
import { panResidual, type PanCrop } from './panResidual.ts'
import { detailAtKey } from './reconstructionEvidence.ts'
import {
  clipPlan,
  cropFor,
  dense,
  spatialClips,
  stillIds,
  stillLooks,
  stillMoments,
  towerCrop,
  type Pose,
  type SpatialClip,
} from './spatialGallery.ts'

import {
  benchmarkLabels as profileLabels,
  benchmarkSettings as profileSettings,
  profileScenes,
  type BenchmarkProfile as Profile,
} from './profiles.ts'
const integrated = process.argv[2] === '--integrated'
const { mode, count, scenes, source, take, run, variant } = captureSession(
  integrated ? 'C.5.4.5' : 'C.5.4.4a',
)
const options = (Object.keys(profileLabels) as Profile[])
  .filter((k) => k !== 'balanced' || variant !== 'legacy')
  .map((key) => ({ key, choice: profileSettings[key], label: profileLabels[key] }))
const referenceLook = integrated
  ? { ...dense, choice: { ...dense.choice, glow: 'luminous' as const }, label: 'Dense · Luminous' }
  : dense
const clips: SpatialClip[] = integrated
  ? [
      ...spatialClips
        .filter((c) => profileScenes.includes(c.id) && c.track !== 'subpixel')
        .map((c) => (c.id === 'CL23' ? { ...c, cue: 'Sun · Luminous' } : c)),
      ...Object.entries({
        CL04: 'Twilight drift',
        CL07: 'Northern curtains',
        CL08: 'Twin fireballs',
        CL34: 'Narrow clearing',
      }).map(([id, cue]) => ({ id, cue, track: 'weather' as const, suffix: '' })),
    ]
  : spatialClips
assert(
  Number.isInteger(count) && count >= 8 && count <= 48 && count % 2 === 0,
  'Use 8–48 even frames',
)
const fixed = (n: number) => {
  assert(Number.isFinite(n))
  return n.toFixed(3)
}
async function stills(p: Page, s: Shot) {
  const results = []
  for (const { label, utcMs, id, view } of stillMoments(s.id, s.utcMs, s.view)) {
    const crop = cropFor(s.id)
    const images = []
    const reference = await take(p, s, referenceLook, id, utcMs, view)
    async function metrics(file: string, area: PanCrop) {
      const q = await p.evaluate(detailAtKey, {
        source: source(file),
        reference: source(reference.file),
        crop: area,
        rows: true,
      })
      assert(q.rowDelta !== undefined && Object.values(q).every(Number.isFinite))
      return { ...q, rowDelta: q.rowDelta }
    }
    for (const trial of [...(integrated ? options : stillLooks(s.id)), referenceLook]) {
      const a = trial === referenceLook ? reference : await take(p, s, trial, id, utcMs, view)
      const stats = await p.evaluate(imageStats, {
        url: source(a.file),
        view,
        source: s.id === 'CL23' ? a.sources.sun : s.id === 'CL27' ? a.sources.moon : null,
      })
      const detail = trial === referenceLook ? null : await metrics(a.file, crop)
      const tower =
        trial !== referenceLook && s.id === 'CL24' ? await metrics(a.file, towerCrop) : null
      const line = (r: NonNullable<typeof detail>) =>
        'Luma ' +
        fixed(r.lumaMAE) +
        ' · edge ' +
        fixed(r.edgeMAE) +
        ' · row change ' +
        fixed(r.rowDelta)
      const summary = [
        ...(detail ? [line(detail)] : ['Dense B with more frequent light and density evaluations']),
        ...(tower ? ['Towers · ' + line(tower)] : []),
        ...(stats.outside && stats.halo
          ? [
              'White outside disk ' +
                stats.outside.white +
                ' · ≥250 outside disk ' +
                stats.outside.nearWhite +
                ' · 3° mean ' +
                stats.halo.meanLuma.toFixed(2),
            ]
          : []),
      ].join(' / ')
      images.push({ ...a, stats, detail, tower, summary })
    }
    console.log(
      id,
      images.length,
      integrated
        ? 'stills · Detail and Smooth luma error'
        : 'stills · control and candidate luma error',
      ...images.slice(0, 2).map((i) => fixed(i.detail!.lumaMAE)),
    )
    results.push({
      ...s,
      id,
      utcMs,
      view,
      name: s.name + (label ? ' · ' + label : ''),
      crop,
      ...(s.id === 'CL24' && { towerCrop }),
      images,
    })
  }
  return results
}

export type ProfileStills = Awaited<ReturnType<typeof stills>>
export type ProfileMotion = Awaited<ReturnType<typeof motion>>
async function motion(p: Page, s: Shot, c: SpatialClip) {
  const targets = c.track === 'crossing' ? await peaks(p) : []
  if (targets.length)
    assert.equal(
      targets[2]!.utcMs - targets[1]!.utcMs,
      s.id === 'CL06' ? -3.25 : -78.15625,
      'Received peak shift changed',
    )
  const {
    id,
    key,
    markers: points,
    timeline,
    shots: spatialShots,
    fps,
    frozen,
    texelSteps,
  } = clipPlan(c, s.utcMs, s.view, count, targets)
  const markers = [...points]
  if (integrated && c.id === 'CL08') {
    // Show the flash and its recovery instead of sampling every few seconds.
    for (const [i, t] of timeline.entries()) t.utcMs = s.utcMs + ((i - key) * 1000) / 24
    markers.push({ index: key, label: 'Flash' })
  }
  const shots = integrated ? options : spatialShots
  const frames: (Pose & { files: string[]; hashes: string[] })[] = []
  for (const [i, pose] of timeline.entries()) {
    const { utcMs, ...view } = pose
    const files = [],
      hashes = []
    for (const trial of shots) {
      const frame = await take(
        p,
        s,
        trial,
        'frames/' + id + '-' + String(i).padStart(2, '0'),
        utcMs,
        view,
      )
      files.push(frame.file)
      hashes.push(frame.hash)
    }
    frames.push({ ...pose, files, hashes })
  }
  if (c.track === 'diagonal')
    for (let i = 0; i < frames.length / 2; i++)
      assert.deepEqual(
        frames[i]!.hashes,
        frames.at(-1 - i)!.hashes,
        'Camera reversal changed a frozen sky',
      )
  const crop = cropFor(s.id)
  async function aligned(area: PanCrop) {
    const result = await p.evaluate(panResidual, {
      pairs: frames.map((f) => f.files.map(source)),
      poses: timeline,
      altitude: s.view.altitude,
      fov: s.view.fov,
      step: 0,
      crop: area,
      lossless: true,
    })
    return [result.standard, result.reference, ...(result.additional ?? [])]
  }
  const primary = frozen ? await aligned(crop) : []
  const towers = frozen && s.id === 'CL24' ? await aligned(towerCrop) : []
  const images = shots.map((v, i) => {
    assert(new Set(frames.map((f) => f.hashes[i])).size > 1, 'Static clip ' + id + ' ' + v.label)
    const residual = primary[i],
      towerResidual = towers[i]
    const summary = [
      ...(residual ? ['Aligned change ' + fixed(residual.mean)] : []),
      ...(towerResidual ? ['Towers ' + fixed(towerResidual.mean)] : []),
    ].join(' · ')
    return {
      ...v,
      file: frames[key]!.files[i]!,
      difference: null,
      residual,
      towerResidual,
      summary,
    }
  })
  const notes =
    c.track === 'subpixel'
      ? 'Positions are matched in Configuration B texels. The menu includes a dense reference.'
      : frozen
        ? 'Every display pixel in the common crop participates. Weather and time are frozen.'
        : 'Only the sky changes. Both views use matching simulation times.'
  console.log(id, frames.length, 'poses', ...primary.map((r) => fixed(r.mean)))
  return {
    ...s,
    id,
    sceneId: s.id,
    track: c.track,
    name: s.name + ' · ' + c.cue,
    notes: notes + ' ' + s.notes,
    images,
    crop,
    ...(s.id === 'CL24' && { towerCrop }),
    texelSteps,
    clip: { fps, key, markers, frames },
  }
}

await run(
  async (p, id) => {
    const shot = await selectShot(p, id, true)
    if (mode === 'stills') return stills(p, shot)
    const results = []
    for (const clip of clips.filter((c) => c.id === id)) results.push(await motion(p, shot, clip))
    return results
  },
  scenes(integrated ? profileScenes : stillIds, clips),
)
