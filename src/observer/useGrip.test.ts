import { describe, expect, it } from 'vitest'
import { gripDirection } from './useGrip'

describe('compact grip direction', () => {
  it('previews a snap at 24 CSS pixels along the control axis', () => {
    expect(gripDirection(0, 23, false)).toBeNull()
    expect(gripDirection(3, 24, false)).toBe('down')
    expect(gripDirection(2, -24, false)).toBe('up')
    expect(gripDirection(-23, 1, true)).toBeNull()
    expect(gripDirection(-24, 4, true)).toBe('left')
    expect(gripDirection(24, -2, true)).toBe('right')
  })
  it('leaves diagonals and transverse movement to the browser', () => {
    expect(gripDirection(24, 24, true)).toBeNull()
    expect(gripDirection(54, 29, false)).toBeNull()
    expect(gripDirection(26, -50, true)).toBeNull()
  })
})
