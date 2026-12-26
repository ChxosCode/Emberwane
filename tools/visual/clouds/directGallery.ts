import assert from 'node:assert/strict'
import type { PeakTime } from './lightingSequence.ts'
import { marks } from './optimizationGallery.ts'

// Offsets in simulated seconds. The gain changes only gallery playback
// time. Preserve exact sub-frame measurement UTCs as additional bookmarks.
export const directTracks = [
  { id: 'CL22', from: -0.5, to: 0.5, rate: 1, cue: 'Passing window' },
  { id: 'CL06', from: -0.5, to: 0.5, rate: 1, cue: 'Moonlit crossing' },
  { id: 'CL36', from: -8, to: 32, rate: 10, cue: 'A veil crosses Castor and Pollux' },
  { id: 'CL37', from: -0.12, to: 0.12, rate: 0.12, cue: 'Separate fragment paths' },
  { id: 'CL38', from: -30, to: 70, rate: 25, cue: 'Train behind a moving clearing' },
  { id: 'CL23', from: -8, to: 24, rate: 8, cue: 'Sun at the edge of the bank' },
  { id: 'CL27', from: -8, to: 12, rate: 5, cue: 'Moon passing behind a cloud' },
  { id: 'CL07', from: -4, to: 4, rate: 2, cue: 'Aurora through the lower deck' },
  { id: 'CL08', from: -0.5, to: 0.5, rate: 1, cue: 'Twin fireballs' },
  { id: 'CL34', from: -8, to: 8, rate: 4, cue: 'Narrow opening' },
] as const

export type DirectTrack = (typeof directTracks)[number]
export const treatments = ['direct', 'previous', 'clear'] as const
export const titles = { direct: 'D.1 direct', previous: 'C.5.5', clear: 'Clear' }

export function directTimeline(track: DirectTrack, utc: number, peaks: PeakTime[], quick: boolean) {
  const { id, from, to, rate } = track
  const crossing = id === 'CL06' || id === 'CL22'
  const count = quick ? 20 : 48
  let bookmarks: PeakTime[] = []
  if (crossing) {
    assert.deepEqual(
      peaks.map((m) => m.label),
      ['Emission peak', 'Clear peak', 'Cloudy peak'],
    )
    assert.equal(peaks[2]!.utcMs - peaks[1]!.utcMs, id === 'CL22' ? -78.15625 : -3.25)
    bookmarks = peaks
  } else if (id === 'CL36') {
    bookmarks = [
      { label: 'Castor', utcMs: utc },
      { label: 'Pollux', utcMs: utc + 24000 },
    ]
  } else if (id === 'CL37' || id === 'CL38') {
    bookmarks = [
      { label: id === 'CL37' ? 'Grain groups' : 'Opening', utcMs: utc },
      { label: id === 'CL37' ? 'Second gap' : '+60 s', utcMs: utc + (id === 'CL37' ? 45 : 60000) },
    ]
  } else bookmarks = marks(id, utc)
  if (!bookmarks.length) bookmarks = [{ label: id === 'CL08' ? 'Flash' : 'Key moment', utcMs: utc }]
  const anchor = crossing ? peaks[2]!.utcMs : utc
  const instants = new Set(
    Array.from({ length: count }, (_, i) => utc + 1000 * (from + ((to - from) * i) / count)),
  )
  for (const m of bookmarks) instants.add(m.utcMs)
  const ordered = [...instants].sort((a, b) => a - b)
  const poses = ordered.map((utcMs) => ({ utcMs, atMs: (utcMs - utc - 1000 * from) / rate }))
  const durationMs = ((to - from) * 1000) / rate
  assert(poses.every((t) => t.atMs >= 0 && t.atMs < durationMs))
  return {
    poses,
    durationMs,
    rate,
    fps: (count * 1000) / durationMs,
    key: ordered.indexOf(anchor),
    markers: bookmarks.map(({ label, utcMs }) => ({ label, index: ordered.indexOf(utcMs) })),
  }
}
