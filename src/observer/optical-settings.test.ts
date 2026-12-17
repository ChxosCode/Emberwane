import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { defaultAppearance, exposurePresets, trainOptics } from '../simulation/appearance'
import { createArrivals, entryRegion } from '../simulation/arrivals'
import { profileSlice } from './appearanceProfile'
import { useExperimentHistory } from './experimentHistory'
import { useAppearance } from './useAppearance'
import { useFlightInspection } from './useFlightInspection'
import { initialView } from './view'

// The history test uses an already selected entry and needs no worker or mounted component.
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  onBeforeUnmount: vi.fn(),
}))

describe('Head and train optics', () => {
  it('inherits separate glare defaults in the sky and both inspection slots', () => {
    const ui = reactive(useAppearance())
    ui.beginAppearance()
    expect(trainOptics().glare).toBe(0.035)
    for (const lens of [defaultAppearance, ui.skyAppearance, ui.appearanceA, ui.appearanceB]) {
      expect(lens.optics).toBe('refined')
      expect(lens.glare).toBe(0.01)
      expect(lens.trainGlare).toBeUndefined()
      expect(trainOptics(lens)).toMatchObject({ corePx: 0.72, envelope: 0.1, glare: 0.035 })
    }
    expect(ui.appearanceA.exposure).toEqual(exposurePresets.observation)
    expect(ui.appearanceB.exposure).toEqual(exposurePresets.instant)
  })

  it('keeps the inherited share through unrelated edits and honors an explicit zero', () => {
    const ui = reactive(useAppearance())
    ui.editAppearance({ corePx: 1.2, envelope: 0.2 })
    ui.editExposure({ shutterMs: 16 })
    ui.editFlash({ mode: 'physical' })
    ui.editSurface({ mode: 'both' })
    expect(ui.appearance.trainGlare).toBeUndefined()
    expect(trainOptics(ui.appearance)).toMatchObject({ corePx: 1.2, envelope: 0.2, glare: 0.035 })
    ui.editAppearance({ glare: 0 })
    ui.clearFlash()
    expect(ui.appearance.illumination).toEqual(defaultAppearance.illumination)
    expect(ui.appearance.surface).toEqual(defaultAppearance.surface)
    expect(trainOptics(ui.appearance).glare).toBe(0)
    expect(ui.appearance.glare).toBe(0)
    expect(ui.skyAppearance.glare).toBe(0.01)
  })

  it('uses the Reference fallback without losing Refined edits or overriding a full recipe', () => {
    const ui = reactive(useAppearance())
    ui.editAppearance({ ...defaultAppearance, corePx: 1.2, glare: 0.035, trainGlare: 0.08 })
    expect(ui.appearance.glare).toBe(0.035)
    expect(trainOptics(ui.appearance).glare).toBe(0.08)
    ui.editAppearance({ optics: 'reference' })
    expect(trainOptics(ui.appearance)).toEqual(trainOptics())
    ui.editAppearance({ optics: 'refined' })
    expect(trainOptics(ui.appearance)).toMatchObject({ corePx: 1.2, glare: 0.08 })
    ui.editAppearance({ glare: 0.035 })
    expect(trainOptics(ui.appearance).glare).toBe(0.035)
  })

  it('measures the direct profile independently of a train-only change', () => {
    const ui = reactive(useAppearance())
    const sample = { startDeg: 0.1, endDeg: 0, angleDeg: 0.05, weight: 0.002 }
    const read = () => profileSlice([sample], ui.appearance, 500, 1, false, 21.7)!
    const original = read()
    ui.editAppearance({ glare: 0.01 })
    expect(read()).toEqual(original)
    ui.editAppearance({ glare: 0.035 })
    expect(read().peak).toBeLessThan(original.peak)
  })

  it('copies the explicit choice, then resets each slot to its own inherited recipe', () => {
    const ui = reactive(useAppearance())
    ui.editAppearance({ glare: 0.01 })
    expect(trainOptics(ui.appearanceA).glare).toBe(0.01)
    expect(trainOptics(ui.appearanceB).glare).toBe(0.035)
    ui.copyAppearance()
    ui.appearanceSlot = 'B'
    expect(trainOptics(ui.appearance).glare).toBe(0.01)
    expect(ui.overwritesAppearance).toBe(false)
    ui.editAppearance({ glare: 0.07 })
    expect(ui.overwritesAppearance).toBe(true)
    expect(trainOptics(ui.appearanceA).glare).toBe(0.01)
    ui.resetAppearance()
    expect(ui.appearance.exposure).toEqual(exposurePresets.instant)
    expect(trainOptics(ui.appearance).glare).toBe(0.035)
    ui.appearanceSlot = 'A'
    expect(ui.overwritesAppearance).toBe(false)
    ui.resetAppearance()
    expect(ui.appearance).toEqual(ui.skyAppearance)
    expect(trainOptics(ui.appearance).glare).toBe(0.035)
  })

  it('recognizes and restores a train-only change when the head stays at 1%', () => {
    const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
    const region = entryRegion(
      { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
      150,
    )
    const entry = createArrivals(837294).between(epoch, epoch + 1, region)[0]!
    const ui = useFlightInspection()
    ui.selected = entry
    ui.inspecting = true
    const history = useExperimentHistory(ui)
    ui.appearanceSlot = 'B'
    ui.editAppearance({ glare: 0.01 })
    expect(history.changed()).toBe(true)
    ui.resetAppearance()
    expect(history.changed()).toBe(false)
    ui.editAppearance({ glare: 0.01 })
    history.remember(entry.utcMs, initialView, null, 0)
    const saved = history.last.value!
    ui.dismiss()
    expect(trainOptics(ui.appearanceB).glare).toBe(0.035)
    ui.selected = entry
    ui.inspecting = true
    history.apply(saved)
    expect(history.last.value).toBeNull()
    expect(ui.appearanceSlot).toBe('B')
    expect(ui.appearance.glare).toBe(0.01)
    expect(trainOptics(ui.appearance).glare).toBe(0.01)
    expect(trainOptics(ui.appearanceA).glare).toBe(0.035)
  })
})
