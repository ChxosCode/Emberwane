import { describe, expect, it, vi } from 'vitest'
import { reactive, shallowRef } from 'vue'
import stars from '../assets/catalog-hyg41.csv?raw'
import { parseCatalog } from '../renderer/catalog'
import { flights, site } from '../simulation/illumination/examples'
import { defaultConditions } from '../simulation/visibility/environment'
import { environmentAtPeak } from '../simulation/visibility/sightings'
import { useFlightInspection } from './useFlightInspection'
import { initialView } from './view'
import { gazeField, oppositeDirection, useRecovery } from './useRecovery'
import { ageLabel, eyeMetrics, recoveryChart, targetCrossing, type EyeMetric } from './recoveryPlot'
import { separation } from './flashPlot'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onBeforeUnmount: vi.fn(),
}))
const terrain = { width: 1, height: 1, alpha: new Uint8Array(1) }
const trial = flights.trial
const catalog = parseCatalog(stars)
function experiment(blocked = shallowRef<() => boolean>(() => false)) {
  const ui = useFlightInspection()
  ui.selected = trial.entry
  ui.solutions = [trial]
  ui.current = 'experiment'
  ui.recoveryMode = true
  ui.utcMs = trial.endMs + 5000
  const view = reactive({ ...initialView })
  const env = shallowRef(environmentAtPeak(trial, site, defaultConditions))
  const study = useRecovery(ui, view, shallowRef({ ...defaultConditions }), env, blocked)
  study.catalog = catalog
  study.initialize()
  return { ui, study, view }
}
describe('Observer workspace', () => {
  it('resumes both observers and the same elapsed recovery time with a new physical solution', () => {
    const { ui, study, view } = experiment()
    const gaze = oppositeDirection(study.face)
    study.edit({ gaze, strength: 2 })
    study.slot = 'B'
    study.edit({ mode: 'adaptation', initialMag: 1 })
    study.setTarget(760)
    study.tab = 'response'
    study.metric = 'loss'
    study.panelOpen = true
    study.nextMag = 1.2
    study.showGaze = study.showTarget = false
    ui.recoveryWindow = 600
    ui.loop = true
    Object.assign(view, { azimuth: 25, altitude: 35, fov: 14 })
    const oldExposure = study.state!.exposureLuxS
    const saved = study.save(10)
    expect(saved.endOffsetMs).toBe(5000)

    study.initialize()
    expect(study.slot).toBe('A')
    expect(study.tab).toBe('target')
    expect(study.metric).toBe('margin')
    expect(study.nextMag).toBe(3)
    expect(study.showTarget && study.showGaze).toBe(true)
    expect(ui.recoveryWindow).toBe(60)
    expect(ui.loop).toBe(false)
    expect(view.fov).toBe(28)

    ui.solutions = [flights.reference]
    ui.current = 'thermal'
    ui.utcMs = study.restore(saved)
    expect(ui.utcMs).toBe(flights.reference.endMs + 5000)
    expect(study.save(10)).toEqual(saved)
    expect(study.state!.exposureLuxS).toBeLessThan(oldExposure)
    expect(study.settings.initialMag).toBe(1)
    expect(study.star!.hip).toBe(760)
    study.reset()
    expect(study.settings.mode).toBe('reference')
    study.slot = 'A'
    expect(study.settings.gaze).toEqual(gaze)
    expect(study.settings.strength).toBe(2)
    expect(saved.b.initialMag).toBe(1)
  })
  it('retains custom targets, clamps cursors to the available interval, and isolates entries', () => {
    const { ui, study } = experiment()
    study.target = { hip: null, magnitude: 7.8 }
    ui.utcMs = ui.start
    const saved = study.save(2)
    study.initialize()
    ui.solutions = [flights.reference]
    ui.current = 'thermal'
    expect(study.restore(saved)).toBe(ui.start)
    expect(study.target).toEqual({ hip: null, magnitude: 7.8 })
    expect(study.restore({ ...saved, windowS: 2, endOffsetMs: 5000 })).toBe(ui.stop)
    expect(study.restore({ ...saved, showerKey: 'GEM.1.2' })).toBe(flights.reference.peakMs)
    expect(study.target.magnitude).toBe(6)
    study.target = { hip: null, magnitude: 7.8 }
    ui.selected = flights.bright.entry
    ui.solutions = [flights.bright]
    expect(study.restore(saved)).toBe(flights.bright.peakMs)
    expect(study.target.magnitude).toBe(6)
    expect(study.settings.gaze).toEqual(study.face)
  })
  it('shares step sizes across all inspector transports', () => {
    const { ui } = experiment()
    expect(ui.flightStep).toBe(10)
    expect(ui.trainStepMs).toBe(10000)
    ui.trainZoom = true
    expect(ui.trainStepMs).toBe(1000)
    for (const [window, ms] of [
      [2, 10],
      [60, 1000],
      [600, 10000],
    ] as const) {
      ui.recoveryWindow = window
      expect(ui.recoveryStepMs).toBe(ms)
    }
  })
  it('recovers the fixed gaze across arbitrary seeks without linking slots or moving with the camera', () => {
    const { ui, study, view } = experiment()
    expect(study.target.hip).toBe(104756)
    const history = study.history!
    const five = study.state
    view.azimuth = 97
    view.altitude = 10
    ui.editExposure({ shutterMs: 180 })
    ui.enhanced = true
    ui.utcMs = ui.start
    expect(study.state?.exposureLuxS).toBe(0)
    ui.utcMs = trial.endMs + 5000
    expect(study.state).toEqual(five)
    study.slot = 'B'
    expect(study.state?.deficitMag).toBe(0)
    expect(study.preview).toBeNull()
    study.slot = 'A'
    study.copy()
    study.slot = 'B'
    study.edit({ gaze: oppositeDirection(study.face) })
    expect(study.history!.peakDeficitMag).toBeLessThan(0.05)
    study.slot = 'A'
    expect(study.history!.peakDeficitMag).toBe(history.peakDeficitMag)
    expect(study.state).toEqual(five)
    ui.recoveryMode = false
    expect(study.preview).toBeNull()
    expect(study.history).toBeNull()
    expect(ui.stop).toBe(ui.flightStop)
  })
  it('uses bounded playback ranges, a virtual pre-roll and resets every loop', () => {
    const { ui, study } = experiment()
    expect(ui.start).toBe(trial.entry.utcMs - 1000)
    for (const delay of [2, 60, 600] as const) {
      ui.recoveryWindow = delay
      expect(ui.stop).toBe(trial.endMs + delay * 1000)
      expect(ui.cursor(ui.stop)).toEqual({ finished: true, utcMs: ui.stop })
      ui.loop = true
      expect(ui.cursor(ui.stop + 20)).toEqual({ finished: false, utcMs: ui.start + 20 })
      ui.loop = false
    }
    study.edit({ initialMag: 3 })
    ui.utcMs = ui.cursor(ui.start).utcMs
    expect(study.state!.deficitMag).toBeCloseTo(3, 10)
    expect(ageLabel(600000)).toBe('+10:00')
  })
  it('computes target-specific returns and preserves finite curves for dim or obstructed stars', () => {
    const { ui, study } = experiment()
    function recoverySeconds() {
      const result = targetCrossing(ui, study, terrain)
      expect(result.kind).toBe('recovered')
      return (result.utcMs! - trial.endMs) / 1000
    }
    expect(recoverySeconds()).toBeCloseTo(13.32, 1)
    study.setTarget(760)
    expect(recoverySeconds()).toBeCloseTo(1.98, 1)
    study.setTarget(112519)
    expect(targetCrossing(ui, study, terrain)).toEqual({
      kind: 'already',
      utcMs: trial.endMs + 0.001,
    })
    expect(study.setTarget(999999)).toBe(false)
    expect(study.star!.hip).toBe(112519)
    for (const key of Object.keys(eyeMetrics) as EyeMetric[]) {
      const chart = recoveryChart(ui, study, terrain, key)
      expect(chart.max).toBeGreaterThan(chart.min)
      for (const path of chart.paths) expect(path.path).not.toMatch(/NaN|Infinity/)
    }
    study.target = { hip: null, magnitude: 8 }
    expect(targetCrossing(ui, study, terrain)).toEqual({ kind: 'none', utcMs: null })
    study.edit({ gaze: { azimuthDeg: 0, altitudeDeg: 5 } })
    const obstruction = { ...terrain, alpha: Uint8Array.of(255) }
    expect(targetCrossing(ui, study, obstruction)).toEqual({ kind: 'blocked', utcMs: null })
    expect(recoveryChart(ui, study, obstruction, 'margin').empty).toBe(true)
  })
  it('draws the counting cone on the sphere and clips gaps without connecting over the horizon', () => {
    const gaze = { altitudeDeg: 25, azimuthDeg: 355 }
    const path = gazeField(gaze, (d) => {
      expect(separation(d, gaze)).toBeCloseTo(52.5, 6)
      expect(d.altitudeDeg).toBeGreaterThanOrEqual(0)
      if (d.azimuthDeg < 10) return null
      return { x: d.azimuthDeg, y: d.altitudeDeg }
    })
    expect(path.match(/M/g)!.length).toBeGreaterThan(1)
  })
})

it('distinguishes observer navigation and identical copies from destructive replacements', () => {
  const { study } = experiment()
  study.slot = 'B'
  study.metric = 'margin'
  study.tab = 'target'
  expect(study.edited).toBe(false)
  expect(study.overwrites).toBe(false)
  study.edit({ initialMag: 1 })
  study.slot = 'A'
  expect(study.overwrites).toBe(true)
  const saved = study.save(1)
  study.initialize()
  expect(study.edited).toBe(false)
  study.restore(saved)
  expect(study.edited).toBe(true)
  expect(study.overwrites).toBe(true)
  study.copy()
  expect(study.overwrites).toBe(false)
})

it('replays the earlier flash and reprojects catalog stars without moving a paused Recovery cursor', () => {
  const open = () => false
  const mask = shallowRef(open)
  const { study, view, ui } = experiment(mask)
  const original = study.save(1)
  const before = study.state!
  const readings = study.readings!
  expect(before.accumulatedDirectLuxS).toBeGreaterThan(0)
  expect(readings.inFieldCount).toBeGreaterThan(0)
  mask.value = () => true
  expect(study.state!.accumulatedDirectLuxS).toBe(0)
  expect(study.readings!.target!.blocked).toBe(true)
  expect(study.readings!.inFieldCount).toBe(0)
  expect(study.save(1)).toEqual(original)
  expect(view).toEqual(original.view)
  expect(ui.utcMs).toBe(trial.endMs + 5000)
  mask.value = open
  expect(study.state).toEqual(before)
  expect(study.readings!.target).toEqual(readings.target)
  expect(study.readings!.inFieldCount).toBe(readings.inFieldCount)
})
