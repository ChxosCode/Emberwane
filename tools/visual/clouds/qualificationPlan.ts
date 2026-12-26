import assert from 'node:assert/strict'
import { finalists } from './playbackEvidence.ts'
import { primaryScenes, verifyProfileSweep, type ProfileSweep } from './profileTiming.ts'

export function matrix(quick: boolean) {
  return {
    cycles: quick ? 2 : 20,
    repeats: quick ? 3 : 4,
    mode: quick ? 'Short desktop assessment' : 'Full desktop matrix',
  }
}

export function checkGPU(data: ProfileSweep, quick: boolean, dpr: number) {
  assert.equal(data.edition, 'C.5.5')
  assert.equal(data.device.dpr, dpr)
  assert.equal(data.repeats, matrix(quick).repeats)
  assert.deepEqual(data.ids, primaryScenes)
  assert.deepEqual(data.pans, ['CL24', 'CL31'])
  assert.deepEqual(data.profiles, finalists)
  assert.equal(data.precision, 'auto')
  const windows = verifyProfileSweep(data)
  const scores = finalists.map((profile) => {
    const rows = data.results
      .filter((r) => !r.motion)
      .map((s) => {
        const trial = s.comparisons.find((t) => t.name === profile)!
        return {
          scene: s.id,
          added: trial.added?.median ?? null,
          tail: trial.p95Difference?.median ?? null,
          delta: trial.controlDifference,
        }
      })
    const runs = data.results.flatMap((s) => s.rounds.flat().filter((t) => t.trial === profile))
    const peakMiB = Math.max(...runs.map((t) => t.solo.bytes)) / (1024 * 1024)
    const maxOffset = Math.max(
      ...runs.flatMap((run) =>
        [run.pacing, run.timed].flatMap((v) => v?.peaks.map((p) => Math.abs(p.offsetMs)) ?? []),
      ),
    )
    const added = (id: string) => rows.find((t) => t.scene === id)!.added!
    const mean = data.device.gpuTimer
      ? (added('CL24') + added('CL04') + (added('CL06') + added('CL22')) / 2) / 3
      : null
    const max = data.device.gpuTimer ? Math.max(...rows.map((t) => t.added!)) : null
    const tail = data.device.gpuTimer ? Math.max(...rows.map((t) => t.tail!)) : null
    const target = dpr === 1 ? 6 : 7
    return { profile, rows, peakMiB, maxOffset, mean, max, tail, target }
  })
  return {
    dpr,
    windows,
    scores,
    comparisons: data.results
      .filter((s) => s.motion)
      .map((s) => ({ id: s.id, delta: s.comparisons[1]!.controlDifference })),
  }
}

export interface ClearCheckpoint {
  ms: number
  textures: number
  bytes: number
  cloudBytes: number
}

// Only classify a one-time allocation when the isolated clear sky makes
// the same transition and both runs stay stable through the rewind.
export function matchesMeteorAllocation(
  samples: readonly import('./playbackEvidence.ts').Snapshot[],
  control: ClearCheckpoint[],
) {
  if (samples.length < 4 || control.length !== 4) return false
  const initial = samples[0]!,
    first = control[0]!,
    extra = control[1]!.bytes - first.bytes
  return (
    extra > 0 &&
    control.every((t) => t.cloudBytes === 0) &&
    control
      .slice(1)
      .every((t) => t.bytes === first.bytes + extra && t.textures === first.textures + 1) &&
    samples
      .slice(1)
      .every(
        (t) =>
          t.bytes === initial.bytes &&
          t.textureBytes === initial.textureBytes + extra &&
          t.textures === initial.textures + 1 &&
          t.bitmaps === initial.bitmaps,
      )
  )
}
