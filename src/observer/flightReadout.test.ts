import { describe, expect, it } from 'vitest'
import { editorPeakSide } from './flightReadout'

describe('flight measurement clearance', () => {
  it('positions the peak caption within the visible preview, including a side editor', () => {
    const preview = { left: 280, top: 56, width: 288, height: 208 }
    expect(editorPeakSide(420, preview)).toBe('right')
    expect(editorPeakSide(510, preview)).toBe('left')
    expect(editorPeakSide(260, preview)).toBeNull()
    expect(editorPeakSide(340, { ...preview, width: 120 })).toBeNull()
    expect(editorPeakSide(340, null)).toBeNull()
  })
})
