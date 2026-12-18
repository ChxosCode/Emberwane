import { describe, expect, it } from 'vitest'
import { clearsReadout, editorPeakSide } from './flightReadout'
import type { PathGuide } from './flights'

const path: PathGuide = {
  id: 'event',
  selected: true,
  path: 'M30,20L60,40',
  begin: { x: 30, y: 20 },
  end: { x: 60, y: 40 },
}

describe('flight measurement clearance', () => {
  it('reserves eight CSS pixels from either end of the track and the peak label', () => {
    const reversed = { ...path, begin: path.end, end: path.begin }
    for (const guide of [path, reversed]) {
      expect(clearsReadout(guide, 'event', 800, 328, 300)).toBe(true)
      expect(clearsReadout(guide, 'event', 800, 327, 300)).toBe(false)
      expect(clearsReadout(guide, 'event', 800, 328, 321)).toBe(false)
    }
  })
  it('falls back when a guide is stale or clipped', () => {
    for (const guide of [
      undefined,
      { ...path, selected: false },
      { ...path, begin: null },
      { ...path, end: null },
      { ...path, id: 'previous' },
    ]) {
      expect(clearsReadout(guide, 'event', 844, 640, 300)).toBe(false)
    }
  })
  it('positions the peak caption within the visible preview, including a side editor', () => {
    const preview = { left: 280, top: 56, width: 288, height: 208 }
    expect(editorPeakSide(420, preview)).toBe('right')
    expect(editorPeakSide(510, preview)).toBe('left')
    expect(editorPeakSide(260, preview)).toBeNull()
    expect(editorPeakSide(340, { ...preview, width: 120 })).toBeNull()
    expect(editorPeakSide(340, null)).toBeNull()
  })
})
