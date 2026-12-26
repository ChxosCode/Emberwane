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

const { mode, count, scenes, source, take, run } = captureSession('C.5.4.4a')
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
    const reference = await take(p, s, dense, id, utcMs, view)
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
    for (const trial of [...stillLooks(s.id), dense]) {
      const a = trial === dense ? reference : await take(p, s, trial, id, utcMs, view)
      const stats = await p.evaluate(imageStats, {
        url: source(a.file),
        view,
        source: s.id === 'CL23' ? a.sources.sun : s.id === 'CL27' ? a.sources.moon : null,
      })
      const detail = trial === dense ? null : await metrics(a.file, crop)
      const tower = trial !== dense && s.id === 'CL24' ? await metrics(a.file, towerCrop) : null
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
      'stills · control and candidate luma error',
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

async function motion(p: Page, s: Shot, c: SpatialClip) {
  const targets = c.track === 'crossing' ? await peaks(p) : []
  if (targets.length)
    assert.equal(
      targets[2]!.utcMs - targets[1]!.utcMs,
      s.id === 'CL06' ? -3.25 : -78.15625,
      'Received peak shift changed',
    )
  const { id, key, markers, timeline, shots, fps, frozen, texelSteps } = clipPlan(
    c,
    s.utcMs,
    s.view,
    count,
    targets,
  )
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
    for (const clip of spatialClips.filter((c) => c.id === id))
      results.push(await motion(p, shot, clip))
    return results
  },
  scenes(stillIds, spatialClips),
)
