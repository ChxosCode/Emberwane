import { assert, expect, it, vi } from 'vitest'
import { winterSky } from '../observer/winterSky'
import { cloudField, defaultClouds, resolveClouds } from '../simulation/clouds/config'
import { placeRegion, editRegion } from '../simulation/clouds/weather'
import { cloudFrame } from '../simulation/clouds/field'
import { createScenario, resolveScenario } from './index'
import { encodeScenarioFile, readScenarioFile, reviewSavedSky } from './file'

const { sky, presentation, opening, aurora, meteors } = winterSky()
const { epochUtcMs, site } = sky
const defaults = defaultClouds('broken')
const placed = editRegion(
  placeRegion(
    cloudField(defaults, epochUtcMs, site.elevationM),
    'low',
    'clearing',
    { x: 0, y: 0.8, z: -0.6 },
    epochUtcMs + 4200.125,
  ),
  1,
  { drift: false },
  epochUtcMs + 4400.375,
)
const clouds = { ...defaults, enabled: true, regions: placed.regions, nextId: placed.nextId }
const base = { sky, opening, presentation, clouds }
const result = createScenario(base)
assert(result.ok)
const saved = result.scenario
const file = reviewSavedSky('Test', saved)
const read = (v: unknown) => readScenarioFile(new Blob([JSON.stringify(v)]))

it('requires Phase B and preserves enabled and parked weather with every authored/aurora combination', async () => {
  for (const enabled of [true, false])
    for (const events of [true, false])
      for (const lights of [true, false]) {
        const input = {
          ...base,
          clouds: { ...clouds, enabled },
          ...(events && { meteors: meteors! }),
          ...(lights && { aurora: aurora! }),
        }
        const result = createScenario(input)
        assert(result.ok)
        expect(result.scenario.formatVersion).toBe(5)
        const encoded = encodeScenarioFile('Night', result.scenario)
        assert(encoded.ok)
        const opened = await readScenarioFile(encoded.blob)
        assert(opened.ok)
        expect(opened.value.fileVersion).toBe(5)
        expect(opened.value.scenario).toStrictEqual(result.scenario)
        const again = encodeScenarioFile('Night', opened.value.scenario)
        assert(again.ok)
        expect(await again.blob.text()).toBe(await encoded.blob.text())
        const field = resolveClouds(opened.value.scenario.clouds, epochUtcMs, site.elevationM)
        if (enabled) {
          for (const offset of [5800, 3 * 3600000, 4200.125]) {
            expect(cloudFrame(field!, epochUtcMs + offset)).toStrictEqual(
              cloudFrame(placed, epochUtcMs + offset),
            )
          }
        } else expect(field).toBeNull()
      }
  const { atmosphere: _air, ...original } = sky
  expect(createScenario({ ...base, sky: original }).ok).toBe(false)
  expect(resolveScenario({ ...saved, sky: original }).ok).toBe(false)
})

it('preserves closed older formats and rejects malformed, downgraded and future weather before opening', async () => {
  for (const version of [1, 2, 3, 4]) {
    expect(resolveScenario({ ...saved, formatVersion: version }).ok).toBe(false)
    expect((await read({ ...file, fileVersion: version })).ok).toBe(false)
  }
  const getter = vi.fn()
  const region = clouds.regions[0]!
  const bad = (clouds: unknown) => ({ ...saved, clouds })
  expect(
    resolveScenario(bad(Object.defineProperty({ ...clouds }, 'revision', { get: getter }))).ok,
  ).toBe(false)
  expect(
    resolveScenario(
      bad({ ...clouds, regions: [Object.defineProperty({ ...region }, 'ray', { get: getter })] }),
    ).ok,
  ).toBe(false)
  expect(
    resolveScenario(
      bad({ ...clouds, regions: Object.defineProperty([region], 0, { get: getter }) }),
    ).ok,
  ).toBe(false)
  expect(getter).not.toHaveBeenCalled()
  expect(await read({ ...file, scenario: bad({ ...clouds, revision: 2 }) })).toMatchObject({
    ok: false,
    message: expect.stringMatching(/cloud model revision/i),
  })
  for (const change of [
    { enabled: 'yes' },
    { quality: 'balanced' },
    { seed: -1 },
    { coverage: 71 },
    { development: 101 },
    { phase: { ...clouds.phase, at: Infinity } },
    { regions: [region, region] },
    { nextId: 1 },
    { regions: [{ ...region, ray: { x: 1, y: 1, z: 1 } }] },
    { regions: [{ ...region, deck: 'high' }] },
    { regions: [{ ...region, shapeSeed: undefined }] },
    { regions: [{ ...region, privateNotes: 'private' }] },
    { regions: [{ ...region, kind: 'cloud', radius: 0 }] },
    { regions: [{ ...region, softness: 0 }] },
    { regions: [{ ...region, origin: { x: 0, z: 1e30 } }] },
    { regions: Array.from({ length: 9 }, (_, i) => ({ ...region, id: i + 1 })), nextId: 10 },
  ]) {
    const invalid = bad({ ...clouds, ...change })
    expect(resolveScenario(invalid).ok).toBe(false)
    const res = await read({ ...file, scenario: invalid })
    assert(!res.ok)
    expect(res.message).not.toContain('private')
    expect(res.message).toMatch(/cloud/i)
  }
  const duplicated = JSON.stringify(file).replace('"clouds":{', '"clouds":{"seed":0,')
  expect(await readScenarioFile(new Blob([duplicated]))).toMatchObject({
    ok: false,
    message: expect.stringMatching(/duplicate/i),
  })
  expect((await read({ ...file, scenario: bad(undefined) })).ok).toBe(false)
  expect(Object.isFrozen(saved.clouds!.regions[0]!.origin)).toBe(true)
  expect(saved.clouds!.phase).not.toBe(clouds.phase)
})
