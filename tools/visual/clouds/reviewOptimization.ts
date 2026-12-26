// C.5.4.3. Capture independently rendered solo views at matching positions.
// No pixel readback, image decoder or gallery belongs to the public renderer.
import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { captureSession, selectShot, peaks, type Shot } from './captureReview.ts'
import {
  clipPlan,
  denseReference,
  imageStats,
  marks,
  panCrops,
  stillIds,
  stillLooks,
  studyClips,
  type StudyClip,
} from './optimizationGallery.ts'
import { panResidual } from './panResidual.ts'
import { detailAtKey } from './reconstructionEvidence.ts'

const { mode, count, scenes, source, take, run } = captureSession('C.5.4.3')
const clips = studyClips(count)
async function stills(p: Page, s: Shot) {
  const moments = marks(s.id, s.utcMs)
  if (!moments.length) moments.push({ label: '', utcMs: s.utcMs })
  const results = []
  for (const { label, utcMs } of moments) {
    const seconds = 8 + (utcMs - s.utcMs) / 1000
    const id = s.id + (utcMs === s.utcMs ? '' : '-' + seconds + 's')
    const images = []
    let reference = ''
    const crop = panCrops[s.id] ?? { x: 0, y: 0, width: 1280, height: 640 }
    const dense = panCrops[s.id] ? await take(p, s, denseReference, id, utcMs) : null
    for (const look of stillLooks(s.id)) {
      const a = await take(p, s, look, id, utcMs)
      const disk = s.id === 'CL23' ? a.sources.sun : s.id === 'CL27' ? a.sources.moon : null
      const stats = await p.evaluate(imageStats, {
        url: source(a.file),
        view: s.view,
        source: disk,
      })
      const detail = reference
        ? await p.evaluate(detailAtKey, {
            source: source(a.file),
            reference,
            crop,
          })
        : null
      reference ||= source(a.file)
      if (detail) assert(Object.values(detail).every(Number.isFinite))
      const placement =
        dense && (a.key === 'control' || a.key === 'midpoint')
          ? await p.evaluate(detailAtKey, {
              source: source(a.file),
              reference: source(dense.file),
              crop,
            })
          : null
      if (placement) assert(Object.values(placement).every(Number.isFinite))
      const summary = [
        'Mean luma ' + stats.total.meanLuma.toFixed(2),
        'White ' + stats.total.white,
        ...(stats.outside && stats.halo
          ? [
              'Outside disk ' + stats.outside.white,
              'Within 3° excluding disk ' + stats.halo.meanLuma.toFixed(2) + ' / 255',
            ]
          : []),
        ...(detail ? ['Mean absolute change from Control ' + detail.lumaMAE.toFixed(3)] : []),
        ...(placement
          ? [
              'Edge error vs dense ' + placement.edgeMAE.toFixed(3),
              'Edge strength ' +
                placement.edgeMagnitude.toFixed(3) +
                ' (dense ' +
                placement.referenceEdgeMagnitude.toFixed(3) +
                ')',
            ]
          : []),
      ].join(' · ')
      images.push({ ...a, stats, detail, placement, summary })
    }
    if (dense) {
      const stats = await p.evaluate(imageStats, {
        url: source(dense.file),
        view: s.view,
        source: null,
      })
      images.push({
        ...dense,
        stats,
        detail: null,
        placement: null,
        summary:
          'Dense control with more frequent illumination. Edge measurements cover the pan crop.',
      })
    }
    console.log(
      id,
      images.length,
      'stills · white counts',
      images.map((o) => o.stats.total.white).join(' / '),
    )
    results.push({ ...s, id, utcMs, name: s.name + (label ? ' · ' + label : ''), crop, images })
  }
  return results
}

async function motion(p: Page, s: Shot, c: StudyClip) {
  const targets = c.crossing ? await peaks(p) : marks(s.id, s.utcMs)
  if (c.crossing)
    assert.equal(
      targets[2]!.utcMs - targets[1]!.utcMs,
      s.id === 'CL06' ? -3.25 : -78.15625,
      'Received peak shift changed',
    )
  const { id, key, markers, timeline, views, fps } = clipPlan(c, s.utcMs, s.view, count, targets)
  const frames: {
    utcMs: number
    azimuth: number
    fov: number
    files: string[]
    hashes: string[]
  }[] = []
  for (const [i, position] of timeline.entries()) {
    const files = [],
      hashes = []
    const view = { ...s.view, azimuth: position.azimuth, fov: position.fov }
    for (const v of views) {
      const frame = await take(
        p,
        s,
        v,
        'frames/' + id + '-' + String(i).padStart(2, '0'),
        position.utcMs,
        view,
      )
      files.push(frame.file)
      hashes.push(frame.hash)
    }
    frames.push({ ...position, files, hashes })
  }
  const crop = c.pan ? panCrops[s.id] : null
  const residuals: Awaited<ReturnType<typeof panResidual>>['standard'][] = []
  if (crop) {
    assert(
      timeline.every(
        (pos, i) =>
          pos.utcMs === s.utcMs && (i === 0 || pos.azimuth - timeline[i - 1]!.azimuth === 0.5),
      ),
    )
    const pair = await p.evaluate(panResidual, {
      pairs: frames.map((f) => f.files.map(source)),
      altitude: s.view.altitude,
      fov: s.view.fov,
      step: 0.5,
      crop,
      lossless: true,
    })
    residuals.push(pair.standard, pair.reference)
  }
  const images = views.map((v, i) => {
    assert(new Set(frames.map((f) => f.hashes[i])).size > 1, 'Static clip ' + id + ' ' + v.label)
    const residual = residuals[i]
    return {
      ...v,
      file: frames[key]!.files[i]!,
      difference: null,
      ...(residual && {
        residual,
        summary: 'Mean aligned pan residual ' + residual.mean.toFixed(3) + ' / 255',
      }),
    }
  })
  const message =
    c.pan || c.zoom || c.wind
      ? 'Control and Midpoint share Analytical light and Phase B air.'
      : 'Candidate uses optimized light, contrast air and source handling. Bookmarks add exact instants to the regular sequence.'
  console.log(id, frames.length, 'matched frames', ...residuals.map((r) => r.mean.toFixed(3)))
  return {
    ...s,
    id,
    name: c.crossing ? c.cue : s.name + (c.zoom ? ' · Zoom' : c.wind ? ' · Drift' : ''),
    notes: c.cue + ' · ' + message + ' ' + s.notes,
    images,
    ...(crop && { crop, stepDeg: 0.5 }),
    clip: { fps, key, markers, frames },
  }
}

await run(
  async (p, id) => {
    const shot = await selectShot(p, id)
    if (mode === 'stills') return stills(p, shot)
    const results = []
    for (const clip of clips.filter((c) => c.id === id)) results.push(await motion(p, shot, clip))
    return results
  },
  scenes(stillIds, clips),
)
