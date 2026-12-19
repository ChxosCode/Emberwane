import { describe, expect, it } from 'vitest'
import { keyboardBounds } from './keyboardViewport'

describe('keyboard occlusion in layout pixels', () => {
  const bounds = (height: number, offsetTop = 0, scale = 1) =>
    keyboardBounds(1024, { height, offsetTop, scale })
  it('reserves each edge once as a tablet pans without changing the visible height', () => {
    expect(bounds(600)).toEqual({ height: 600, top: 0, bottom: 424 })
    expect(bounds(600, 120.5)).toEqual({ height: 600, top: 120.5, bottom: 303.5 })
    expect(bounds(600, 424)).toEqual({ height: 600, top: 424, bottom: 0 })
  })
  it('clamps overscroll at either end of the keyboard transition', () => {
    expect(bounds(600, -10)).toEqual(bounds(600))
    expect(bounds(600, 500)).toEqual(bounds(600, 424))
  })
  it('ignores zoom, subpixel differences, an empty viewport and a keyboard already accounted for by reflow', () => {
    expect(bounds(512, 200, 2)).toBeNull()
    expect(bounds(1023.6)).toBeNull()
    expect(bounds(0)).toBeNull()
    expect(keyboardBounds(600, { height: 600, offsetTop: 0, scale: 1 })).toBeNull()
  })
})
