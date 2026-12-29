import { effectScope, nextTick, reactive, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import { defaultConditions } from '../../../src/simulation/visibility/environment'
import { defaultClouds, type CloudConfig } from '../../../src/simulation/clouds/config'
import { settings, sides } from './bridge'
import { useEnvironmentStudy } from './environmentStudy'
import { historicOpening } from './history'
import type { Scene } from './scenes'

function setup() {
  const scope = effectScope()
  const scene = historicOpening(null, 'N3')
  const conditions = ref({ ...defaultConditions })
  const openShot = vi.fn(async (_shot: Scene) => {})
  const study = reactive({
    scene,
    settings: settings('integrated'),
    ready: true,
    playing: false,
    replaying: false,
    rate: 10,
    elapsedMs: scene.anchorUtcMs - scene.startUtcMs,
    utcMs: scene.anchorUtcMs,
    view: { ...scene.view },
    terrain: null,
    landscape: 'open-prairie' as const,
    conditions: () => conditions.value,
    clouds: { saved: undefined as CloudConfig | undefined, field: null, pending: false },
    seek: vi.fn(),
    reset: vi.fn(async () => {}),
    openShot,
  })
  const comparison = scope.run(() => useEnvironmentStudy(study))!
  return { study, comparison, conditions, openShot, scope }
}

it('switches only on a confirmed activation and restores the exact working sky at the new cursor', async () => {
  const { study, comparison, conditions, openShot, scope } = setup()
  expect(sides({ ...study.settings, split: true })).toEqual(['integrated', 'refined2'])
  comparison.save()
  conditions.value = { ...defaultConditions, extinction: 0.45 }
  study.clouds.saved = defaultClouds('broken')
  study.view.fov = 12
  study.utcMs += 3000
  await comparison.toggle()
  const requested = openShot.mock.calls[0]![0]
  expect(requested.relocation).toMatchObject({
    conditions: defaultConditions,
    utcMs: study.utcMs,
    opening: { rate: study.rate, view: study.view, autoplay: false },
  })
  // A failed request leaves the working environment active until retry succeeds.
  expect(comparison.showing).toBe(false)
  study.scene = requested
  await nextTick()
  expect(comparison.showing).toBe(true)
  study.utcMs += 5000
  study.view.azimuth = 45
  await comparison.toggle()
  expect(openShot.mock.calls[1]![0].relocation).toMatchObject({
    conditions: { extinction: 0.45 },
    clouds: defaultClouds('broken'),
    utcMs: study.utcMs,
    opening: { view: study.view },
  })
  study.scene = historicOpening(null, 'H1')
  await nextTick()
  expect(comparison.reference).toBeUndefined()
  scope.stop()
})

it('captures one camera-center reading and marks it stale when time or environment changes', () => {
  const { study, comparison, conditions, scope } = setup()
  const held = study.utcMs
  study.settings.hold = { kind: 'appearance', utcMs: held }
  study.utcMs += 60000
  comparison.read()
  expect(comparison.stale).toBe(false)
  const saved = comparison.reading!.result
  expect(saved.appearanceUtcMs).toBe(held)
  expect(saved.skyUtcMs).toBe(study.utcMs)
  expect(saved.probe.azimuthDeg).toBe(study.view.azimuth)
  study.view.azimuth = 12
  expect(comparison.stale).toBe(true)
  expect(comparison.reading!.result.probe.azimuthDeg).toBe(saved.probe.azimuthDeg)
  comparison.read()
  expect(comparison.stale).toBe(false)
  conditions.value = { ...defaultConditions, skyMag: 17 }
  expect(comparison.stale).toBe(true)
  comparison.read()
  study.utcMs += 1000
  expect(comparison.stale).toBe(true)
  scope.stop()
})
