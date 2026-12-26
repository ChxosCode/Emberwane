import assert from 'node:assert/strict'
import { captureSession, peaks, selectShot } from './captureReview.ts'
import { profileLabels, profileSettings } from './profiles.ts'
import {
  finalists,
  framePrefix,
  tracks,
  verifyVisual,
  visualTimeline,
  type VisualCase,
} from './qualificationGallery.ts'

const { out, quick, scenes, take, run } = captureSession('C.5.5')
const selection = scenes([], tracks)
await run(async (p, id) => {
  const shot = await selectShot(p, id, true)
  const measured = id === 'CL06' || id === 'CL22' ? await peaks(p) : []
  const { positions, ...plan } = visualTimeline(id, shot.utcMs, shot.view, quick, measured)
  const frames: VisualCase['clip']['frames'] = positions.map((v) => ({
    ...v,
    files: [],
    hashes: [],
  }))
  // Render each sequence solo, avoiding a buffer resize at every pose.
  for (const side of finalists) {
    for (const [i, frame] of frames.entries()) {
      const { azimuth, altitude, fov, utcMs } = frame
      const prefix = framePrefix(id, i)
      const a = await take(p, shot, side, prefix, utcMs, { azimuth, altitude, fov })
      assert.equal(a.resources.historyBytes, 0)
      assert.equal(a.resources.prefilterBytes, 0)
      frame.files.push(a.file)
      frame.hashes.push(a.hash)
    }
  }
  const { file, hash } = await take(
    p,
    shot,
    { key: 'detail', label: profileLabels.detail, choice: profileSettings.detail },
    id,
  )
  const images = finalists.map((v, i) => ({
    ...v,
    file: frames[plan.key]!.files[i]!,
    difference: null,
  }))
  const cue = tracks.find((t) => t.id === id)!.cue
  const result: VisualCase = {
    ...shot,
    notes:
      cue +
      ' · ' +
      (plan.rate === 1 ? 'Real time' : plan.rate + '× time lapse') +
      ' · ' +
      shot.generator,
    reference: { file, hash },
    images,
    clip: { ...plan, frames },
  }
  console.log(id, frames.length, 'paired frames ·', plan.fps, 'fps ·', plan.rate + '× sky')
  return [result]
}, selection)
console.log('Verified captures', await verifyVisual(out, selection.length === tracks.length))
