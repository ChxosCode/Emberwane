import { assert, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { scenarioFileReview } from '../observer/scenarioFileReview'
import { defaultAurora, referenceAurora, type AuroraConfig } from '../simulation/aurora/config'
import { encodeScenarioFile, readScenarioFile, reviewSavedSky } from './file'
import { createScenario, resolveScenario } from './index'

const { sky, presentation, opening } = guideScenario()
const plain = { sky, presentation, opening }
const anchor = { latitudeDeg: -51.21646892356, longitudeDeg: 158.890124141, elevationM: 23.125 }
const creative = {
  ...defaultAurora('creative'),
  enabled: false,
  palette: 'custom',
  seed: 0,
  primaryColor: '#3Ab1F0',
  motion: 0,
  phaseUtcMs: sky.epochUtcMs + 123.375,
  motionOriginUtcMs: sky.epochUtcMs + 435.75,
  placement: { kind: 'creative', anchor, bearingDeg: 181.342, distanceKm: 122.1234 },
} satisfies AuroraConfig

function saved(aurora: AuroraConfig) {
  const result = createScenario({ ...plain, aurora })
  assert(result.ok)
  return result.scenario
}
const read = (v: unknown) => readScenarioFile(new Blob([JSON.stringify(v)]))

it.each([creative, { ...defaultAurora(), enabled: true }, { ...referenceAurora(), enabled: true }])(
  'round-trips $preset settings with $bands bands, preserving appearance and time anchors',
  async (config) => {
    const input = structuredClone(config)
    const scenario = saved(input)
    expect(scenario.formatVersion).toBe(3)
    expect(scenario.aurora).toStrictEqual(config)
    expect(scenario.aurora).not.toBe(input)
    expect(Object.isFrozen(scenario.aurora)).toBe(true)
    expect(Object.isFrozen(scenario.aurora!.placement)).toBe(true)
    expect(scenario).not.toHaveProperty('meteors')
    const file = encodeScenarioFile('Aurora', scenario)
    assert(file.ok)
    const opened = await readScenarioFile(file.blob)
    assert(opened.ok)
    expect(opened.value).toStrictEqual(reviewSavedSky('Aurora', scenario))
    expect(opened.value.fileVersion).toBe(3)
    const exported = encodeScenarioFile('Aurora', opened.value.scenario)
    assert(exported.ok)
    expect(await exported.blob.text()).toBe(await file.blob.text())
  },
)

it('discloses the original creative anchor separately from the site, even with the display off', () => {
  const source = structuredClone(creative)
  const scenario = saved(source)
  source.placement.anchor.latitudeDeg = 0
  const placement = scenario.aurora!.placement
  assert(placement.kind === 'creative')
  expect(Object.isFrozen(placement.anchor)).toBe(true)
  expect(scenarioFileReview(scenario)).toMatchObject({
    aurora: {
      preset: 'Creative storm',
      placement: 'Creative placement',
      anchor: {
        latitude: '51.21646892356° S',
        longitude: '158.890124141° E',
        elevation: '23.125 m',
      },
    },
  })
  expect(scenarioFileReview(saved(defaultAurora())).aurora?.anchor).toBeNull()
  expect(scenarioFileReview(plain).aurora).toBeNull()
})

it('keeps the version 3 file and definition closed and rejects untrusted private fields before opening', async () => {
  const file = reviewSavedSky('Review', saved(creative))
  for (const version of [1, 2]) {
    expect((await read({ ...file, fileVersion: version })).ok).toBe(false)
    expect(resolveScenario({ ...file.scenario, formatVersion: version }).ok).toBe(false)
  }
  expect(resolveScenario({ ...guideScenario(), formatVersion: 3 }).ok).toBe(false)
  const duplicate = JSON.stringify(file).replace('"aurora":{', '"aurora":{"se\\u0065d":33,')
  expect(await readScenarioFile(new Blob([duplicate]))).toMatchObject({
    ok: false,
    message: expect.stringMatching(/duplicate/i),
  })
  const withConfig = (aurora: unknown) => ({ ...file, scenario: { ...file.scenario, aurora } })
  for (const invalid of [
    undefined,
    null,
    { ...creative, quality: 'low' },
    { ...creative, privateDraft: 'private' },
    {
      ...creative,
      placement: { ...creative.placement, anchor: { ...anchor, workspace: 'private' } },
    },
  ]) {
    const rejected = await read(withConfig(invalid))
    assert(!rejected.ok)
    expect(rejected.message).not.toContain('private')
    expect(rejected.message).toMatch(/aurora/i)
  }
  expect(await read(withConfig({ ...creative, revision: 42 }))).toMatchObject({
    ok: false,
    message: expect.stringMatching(/aurora model revision/i),
  })
  const getter = vi.fn()
  for (const key of ['revision', 'preset', 'seed']) {
    const malformed = Object.defineProperty({ ...creative }, key, { get: getter })
    expect(resolveScenario(withConfig(malformed).scenario).ok).toBe(false)
  }
  expect(getter).not.toHaveBeenCalled()
})
