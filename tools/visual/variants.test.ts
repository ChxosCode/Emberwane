import { describe, expect, it } from 'vitest'
import { defaultAppearance, type AppearanceSettings } from '../../src/simulation/appearance'
import { frames, scenes } from './scenes'
import { lagStudy } from './lag'
import { movies, studyShots, treatment, trials, variants, type Variant } from './variants'

const flash: AppearanceSettings = {
  ...defaultAppearance,
  illumination: { ...defaultAppearance.illumination, mode: 'physical' },
  surface: { ...defaultAppearance.surface, mode: 'both' },
}

describe('7A.3 controlled experiments', () => {
  it('matches night and dawn through the full turn and on both sides of the southern join', () => {
    const v13 = scenes.find((s) => s.id === 'V13')!
    const utc = Date.parse(v13.epoch)
    const shots = studyShots(v13, undefined, utc)
    const dawn = shots.filter((s) => s.offsetMs === 0)
    expect(dawn.map((s) => s.view.azimuth)).toEqual([120, 0, 240, 179.75, 180, 180.25])
    expect(shots).toHaveLength(2 * dawn.length)
    for (const s of dawn) {
      const paired = shots.find((t) => t.key === s.key + '-night')!
      expect(paired.view).toEqual(s.view)
      expect(utc + paired.offsetMs).toBe(Date.parse('2026-12-14T08:03:48.871Z'))
    }
  })
  it('retains the historical control if the live defaults already use less glare', () => {
    const changed: AppearanceSettings = {
      ...flash,
      glare: 0.01,
      corePx: 1.25,
      envelope: 0.2,
      optics: 'reference',
      exposure: { shutterMs: 16, taper: false, wake: 0, decayMs: 51, tracking: true },
    }
    const control = treatment(changed, 'control').lens
    expect(control).toEqual({
      ...changed,
      glare: 0.035,
      trainGlare: 0.035,
      corePx: 0.72,
      envelope: 0.1,
      optics: 'refined',
      exposure: { shutterMs: 50, taper: true, wake: 0.12, decayMs: 32, tracking: false },
    })
    expect(treatment(changed, 'glare').lens).toEqual({ ...control, glare: 0.01 })
    expect(control.trainGlare).toBe(0.035)
    expect(treatment(changed, 'shared').lens).toEqual({ ...control, glare: 0.01, trainGlare: 0.01 })
    expect(treatment(changed, 'dry').lens.exposure).toEqual({ ...control.exposure, wake: 0 })
    expect(changed.glare).toBe(0.01)
  })
  it('preserves the baseline and compares one setting per step, including color and flash', () => {
    const projected = (id: Variant) => {
      const { lens, probe, spectral } = treatment(flash, id)
      return {
        ...lens.exposure,
        glare: lens.glare,
        trainGlare: lens.trainGlare,
        surface: lens.surface.mode,
        flash: lens.illumination.mode,
        probe,
        spectral,
      }
    }
    const changes: Record<Variant, string> = {
      control: '',
      glare: 'glare',
      shared: 'trainGlare',
      currentSpectral: 'spectral',
      currentSky: 'surface',
      directClassic: 'flash',
      directSpectral: 'spectral',
      softClassic: 'probe',
      softSpectral: 'probe',
      clearBox: 'taper',
      fixed: 'shutterMs',
      tracked: 'tracking',
      snapshot: 'shutterMs',
      dry: 'wake',
      clear: 'wake',
      box: 'taper',
      video: 'shutterMs',
      instant: 'shutterMs',
      shoulder: 'probe',
      bloom: 'probe',
      limited: 'probe',
      spectral: 'spectral',
      color: 'probe',
      sky: 'surface',
      unlit: 'flash',
    }
    for (const id of Object.keys(variants) as Variant[]) {
      const control = projected(variants[id][1])
      expect(
        Object.entries(projected(id))
          .filter(([k, v]) => control[k as keyof typeof control] !== v)
          .map(([k]) => k)
          .join(),
        id,
      ).toBe(changes[id])
      expect(treatment(flash, id).lens.corePx).toBe(0.72)
      expect(treatment(flash, id).lens.envelope).toBe(0.1)
    }
    expect(treatment(defaultAppearance, 'glare').lens.glare).toBe(0.01)
    expect(treatment(flash, 'control').lens).toMatchObject({
      glare: 0.035,
      exposure: { shutterMs: 50, wake: 0.12, taper: true },
      illumination: { mode: 'physical' },
      surface: { mode: 'both' },
    })
  })
  it('includes every named parent and control, and keeps filenames unique', () => {
    const files: string[] = []
    for (const scene of scenes) {
      const lag =
        scene.id === 'V09'
          ? lagStudy().rows[0]
          : scene.id === 'V10'
            ? lagStudy().rows[1]
            : undefined
      const shots = studyShots(scene, 12345, 12000, lag)
      expect(shots.slice(0, frames(scene).length)).toEqual(frames(scene))
      for (const shot of shots) {
        const cases = trials(scene.id, shot)
        expect(cases[0]).toBe('control')
        expect(cases).toContain('glare')
        for (const variant of cases) {
          expect(cases).toContain(variants[variant][1])
          files.push(shot.key + '-' + variant)
        }
        files.push(shot.key + '-background')
      }
      for (const id of movies(scene)) {
        if (movies(scene).length > 1) expect(movies(scene)).toContain(variants[id][1])
        expect(
          trials(
            scene.id,
            shots.find((s) => s.key === scene.id)!,
          ),
        ).toContain(id)
      }
    }
    expect(new Set(files).size).toBe(files.length)
  })
  it('isolates the 7C fireball and tracking comparisons at the current gain and glare', () => {
    const fireball = scenes.find((s) => s.id === 'V08')!
    for (const shot of studyShots(fireball, 12345, 12000).filter(
      (shot) => !shot.prairie && !shot.key.endsWith('-shutter'),
    )) {
      for (const id of [
        'glare',
        'currentSpectral',
        'softClassic',
        'softSpectral',
        'directClassic',
        'directSpectral',
      ] as const) {
        expect(trials(fireball.id, shot)).toContain(id)
        const { lens, spectral } = treatment(flash, id)
        expect(spectral).toBe(id.endsWith('Spectral'))
        expect(lens).toEqual({
          ...flash,
          trainGlare: 0.035,
          illumination: {
            ...flash.illumination,
            mode: id.startsWith('direct') ? 'off' : 'physical',
          },
        })
      }
    }
    for (const id of ['fixed', 'tracked'] as const)
      expect(treatment(flash, id).lens).toEqual({
        ...flash,
        trainGlare: 0.035,
        exposure: {
          ...flash.exposure,
          shutterMs: 16,
          wake: 0,
          taper: false,
          tracking: id === 'tracked',
        },
      })
  })
  it('seeks past the full wake for both views of the very same physical flash', () => {
    for (const scene of scenes.filter((s) => s.inspection === 'fireball')) {
      expect(() => studyShots(scene, undefined, 0)).toThrow('ending after peak')
      const peak = 1797235288297.2683,
        end = 1797235288634.4685
      const shots = studyShots(scene, end, peak)
      const after = shots.find((s) => s.key === scene.id + '-after')!
      expect(shots).toHaveLength(10)
      const valley = shots.filter((s) => !s.prairie)
      expect(shots.filter((s) => s.prairie).map((s) => s.offsetMs)).toEqual(
        valley.map((s) => s.offsetMs),
      )
      expect(valley.find((s) => s.key.endsWith('-shutter'))!.offsetMs + peak).toBe(end + 50)
      for (const shot of shots) {
        expect(trials(scene.id, shot)).toEqual(
          expect.arrayContaining(['glare', 'currentSky', 'directClassic']),
        )
      }
      expect(after.offsetMs + peak).toBe(end + 180)
      expect(after.key).toBe(scene.id + '-after')
      expect(frames(scene)).toHaveLength(3)
    }
  })
})
