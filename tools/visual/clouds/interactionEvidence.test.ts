import { expect, it } from 'vitest'
import { verifyLifecycle, type InteractionEvidence } from './interactionEvidence'
import type { Sample } from '../../release/performance/probe'

function paused(): Sample {
  return {
    start: 0,
    end: 500,
    utc: null,
    endUtc: null,
    firstDraw: 0,
    catalog: [],
    sweeps: [],
    calls: 0,
    cpuMs: [],
    inputMs: [],
    longTasks: [],
    waits: [],
    replies: [],
    contextLost: false,
    hidden: false,
    textureBytes: 0,
    peakTextureBytes: 0,
    bitmapBytes: 0,
    peakBitmapBytes: 0,
    textures: 0,
    unknown: 0,
  }
}

function lifecycle(): InteractionEvidence['lifecycle'] {
  return {
    idle: paused(),
    pixels: 'initial',
    restored: 'initial',
    fullscreen: 'passed',
    holds: [false, true].map((playing) => ({
      playing,
      at: 900,
      during: 900,
      raw: paused(),
      after: playing ? 1020 : 900,
      resumed: playing,
    })),
  }
}

it('preserves the two prior playback states across synthetic pagehide and pageshow', () => {
  expect(() => verifyLifecycle(lifecycle())).not.toThrow()
  for (const playing of [false, true]) {
    const data = lifecycle()
    data.holds.find((h) => h.playing === playing)!.resumed = !playing
    expect(() => verifyLifecycle(data)).toThrow()
  }
})

it('rejects hidden draws, clock jumps, missing evidence and a changed paused sky', () => {
  for (const mutate of [
    (d: InteractionEvidence['lifecycle']) => d.holds[1]!.raw.calls++,
    (d: InteractionEvidence['lifecycle']) => d.holds[1]!.during++,
    (d: InteractionEvidence['lifecycle']) => (d.holds[1]!.after += 500),
    (d: InteractionEvidence['lifecycle']) => d.holds[0]!.after++,
    (d: InteractionEvidence['lifecycle']) => d.idle.calls++,
    (d: InteractionEvidence['lifecycle']) => (d.idle.end = 110),
    (d: InteractionEvidence['lifecycle']) => (d.idle.hidden = true),
    (d: InteractionEvidence['lifecycle']) => d.holds.pop(),
    (d: InteractionEvidence['lifecycle']) => (d.restored = 'changed'),
  ]) {
    const data = lifecycle()
    mutate(data)
    expect(() => verifyLifecycle(data)).toThrow()
  }
})
