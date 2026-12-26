// Record complete solo images so that both sides of the offline comparison
// have the same resolution, observer, exposure and optical footprint.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sha256 } from '../../release/artifact.ts'
import { captureSession, peaks, selectShot } from './captureReview.ts'
import { directTimeline, directTracks, treatments, titles } from './directGallery.ts'
import { framePrefix } from './qualificationGallery.ts'

const { run, save, scenes, out, quick } = captureSession('D.1')
const ids = scenes([], [...directTracks])
const hashes = new Map<string, string>()
await run(async (p, id) => {
  const s = await selectShot(p, id, true)
  const track = directTracks.find((t) => t.id === id)!
  const markers = s.id === 'CL06' || s.id === 'CL22' ? await peaks(p) : []
  const { poses, ...clip } = directTimeline(track, s.utcMs, markers, quick)
  // Inspect disk boundaries at a constant, closer framing on all sides.
  const view =
    id === 'CL23' || id === 'CL27'
      ? await p.evaluate((id) => {
          const [x, y, z] = id === 'CL23' ? window.studySources!().sun : window.studySources!().moon
          return {
            azimuth: (360 + (Math.atan2(x!, -z!) * 180) / Math.PI) % 360,
            altitude: (Math.asin(y!) * 180) / Math.PI,
            fov: 9,
          }
        }, id)
      : s.view
  const frames = poses.map((t) => ({
    ...t,
    ...view,
    files: [] as string[],
    hashes: [] as string[],
  }))
  for (const key of treatments) {
    for (const [i, f] of frames.entries()) {
      const at = await p.evaluate(
        async ({ key, view, utcMs }) => {
          const study = window.cloudStudy
          const cfg = study.settings
          Object.assign(cfg, {
            method: key === 'clear' ? 'off' : 'B',
            directMode: key === 'previous' ? 'previous' : 'direct',
            profileLeft: 'balanced',
            profileView: 'final',
            split: false,
          })
          Object.assign(study.view, view)
          study.seek(utcMs - study.scene.startUtcMs)
          await study.settle()
          const resources = window.cloudResources!()
          if (
            study.playing ||
            !study.ready ||
            study.replaying ||
            document.hidden ||
            cfg.split ||
            resources.historyBytes ||
            resources.prefilterBytes ||
            (key === 'clear' ? resources.bytes !== 0 : resources.widths[0] !== 448)
          )
            throw Error(study.error || 'Wrong capture state')
          return {
            utcMs: study.utcMs,
            view: { ...study.view },
            field: cfg.field,
            id: study.scene.id,
            air: cfg.air,
            structure: cfg.structure,
            method: cfg.method,
            mode: cfg.directMode,
            profile: cfg.profileLeft,
          }
        },
        { key, view, utcMs: f.utcMs },
      )
      assert.deepEqual(at, {
        id,
        utcMs: f.utcMs,
        field: s.field,
        view,
        air: s.air,
        structure: s.structure,
        method: key === 'clear' ? 'off' : 'B',
        mode: key === 'previous' ? 'previous' : 'direct',
        profile: 'balanced',
      })
      const { file, hash } = await save(p, framePrefix(id, i) + '-' + key + '.png')
      f.files.push(file)
      f.hashes.push(hash)
      hashes.set(file, hash)
    }
  }
  const primary = frames[clip.key]!
  const images = treatments.map((key, i) => ({
    key,
    label: titles[key],
    file: primary.files[i]!,
    difference: null,
  }))
  assert(new Set(frames.map((f) => f.hashes[0])).size > 1, 'Static clip ' + id)
  assert(
    frames.some((f) => f.hashes[0] !== f.hashes[2]),
    'Missing weather ' + id,
  )
  console.log(id, frames.length, 'synchronized poses')
  return [
    {
      ...s,
      view,
      images,
      profile: 'balanced',
      reference: { file: primary.files[2]! },
      clip: { ...clip, frames },
      notes: track.cue + ' · ' + clip.rate + '× simulated time · Balanced 448. ' + s.notes,
    },
  ]
}, ids)
for (const [file, hash] of hashes) assert.equal(sha256(await readFile(join(out, file))), hash, file)
console.log('Verified', hashes.size, 'source comparisons')
