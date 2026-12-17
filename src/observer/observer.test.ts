import { describe, expect, it } from 'vitest'
import { initialView, pan, stepZoom, turn, zoom } from './view'
import { elapsedTime, Playback } from './playback'

describe('stationary view', () => {
  it('crosses north in either direction and looks from the horizon to the zenith', () => {
    const view = { ...initialView }
    turn(view, -721, -130)
    expect(view).toMatchObject({ azimuth: 359, altitude: 0 })
    turn(view, 1082, 95)
    expect(view).toMatchObject({ azimuth: 1, altitude: 90 })
  })

  it('keeps zoom bounded and slows dragging when zoomed in', () => {
    const narrow = { ...initialView }
    const wide = { ...initialView }
    zoom(narrow, 0)
    zoom(wide, 180)
    expect([narrow.fov, wide.fov]).toEqual([2, 108])
    pan(narrow, -40, 30, 800)
    pan(wide, -40, 30, 800)
    expect(narrow.azimuth).toBeLessThan(wide.azimuth)
    expect(narrow.altitude).toBeGreaterThan(initialView.altitude)
  })

  it('zooms proportionally below 30° and reversibly crosses that threshold', () => {
    const camera = { ...initialView, fov: 32 }
    stepZoom(camera, -6)
    expect(camera.fov).toBeCloseTo(30 * Math.exp(-4 / 30), 10)
    stepZoom(camera, 6)
    expect(camera.fov).toBeCloseTo(32, 10)
    stepZoom(camera, -1000)
    expect(camera.fov).toBe(2)
    stepZoom(camera, 3)
    expect(camera.fov).toBeCloseTo(2.21, 2)
    stepZoom(camera, -3)
    expect(camera.fov).toBeCloseTo(2, 10)
  })
})

describe('playback', () => {
  it('keeps fractional time across pause, speed changes and rewind', () => {
    const clock = new Playback(100)
    expect(clock.seconds(850)).toBe(0.75)
    clock.setTransport(false, 1, 850)
    clock.setTransport(false, 4, 3000)
    expect(clock.seconds(7000)).toBe(0.75)
    clock.setTransport(true, 4, 7000)
    expect(clock.seconds(8000)).toBe(4.75)
    clock.seek(0.75, 8000)
    expect(clock.seconds(8250)).toBe(1.75)
    clock.seek(-10, 8250)
    expect(clock.seconds(8250)).toBe(0)
  })

  it('displays elapsed hours without wrapping at midnight', () => {
    expect(elapsedTime(0.999)).toBe('00:00:00')
    expect(elapsedTime(90061.2)).toBe('25:01:01')
  })
})
