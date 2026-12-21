import { expect, it, vi } from 'vitest'
import { guideScenario } from '../../../e2e/fixtures/guideScenario'
import { appearanceVersion } from '../../simulation/appearance'
import { compositionVersion } from '../../simulation/composition/profiles'
import { emissionVersion } from '../../simulation/emission'
import { STRUCTURE_VERSION } from '../../simulation/fragmentation/settings'
import { profileKey } from '../../simulation/materials'
import { createShowerRegistry } from '../../simulation/showers'
import { currentCatalog, resolveScenario, type ScenarioIssue } from '../index'
import {
  createMeteor,
  duplicateMeteor,
  resolveMeteor,
  resolveMeteorSet,
  type MeteorResult,
} from './index'
import { referenceMeteor, valid } from './fixture'

const { epoch, values, shower } = referenceMeteor()
const { definition } = valid(createMeteor(values, epoch))

function rejects(
  result: MeteorResult<unknown>,
  path: string,
  code: ScenarioIssue['code'] = 'invalid',
) {
  expect(result).toEqual({
    ok: false,
    issues: expect.arrayContaining([expect.objectContaining({ path, code })]),
  })
}

it('owns the nested values, keeps the source immutable and leaves v1 skies closed', () => {
  const data = structuredClone(values)
  const event = valid(createMeteor(data, epoch))
  Reflect.set(data.experiment, 'massMg', 9)
  Reflect.set(data.source, 'seed', 42)
  Reflect.set(data.breakup!, 'count', 10)
  expect(event.definition).toEqual(definition)
  for (const value of [
    event,
    event.definition,
    event.definition.experiment,
    event.definition.time,
    event.definition.source,
    event.definition.breakup,
    event.definition.appearance,
    event.definition.spectrum?.settings,
    event.entry,
    event.incident.draws,
    event.original.positionEcefKm,
    event.entry.velocityEcefKmS,
  ])
    expect(Object.isFrozen(value)).toBe(true)
  expect(Reflect.set(event.entry.positionEcefKm, 'x', 0)).toBe(false)
  expect(valid(resolveMeteor(JSON.parse(JSON.stringify(event.definition)), epoch))).toEqual(event)
  const sky = guideScenario()
  expect(sky.formatVersion).toBe(1)
  expect(resolveScenario({ ...sky, meteors: [definition] }).ok).toBe(false)
  rejects(createMeteor(definition, epoch), 'meteor.compatibility', 'unexpected')
  rejects(resolveMeteor(values, epoch), 'meteor.compatibility', 'missing')
})

it('requires the original cell, time and population and keeps the scheduled time independent', () => {
  const source = values.source
  for (const patch of [
    { seed: 0 },
    { utcMs: source.utcMs + 1 },
    { id: source.id + '0' },
    { id: values.id },
  ]) {
    rejects(
      resolveMeteor({ ...definition, source: { ...source, ...patch } }, epoch),
      'meteor.source',
    )
  }
  for (const [field, bad] of [
    ['seed', -1],
    ['utcMs', source.utcMs + 0.5],
    ['id', 'a'.repeat(257)],
  ] as const)
    rejects(
      resolveMeteor({ ...definition, source: { ...source, [field]: bad } }, epoch),
      'meteor.source.' + field,
    )
  rejects(
    resolveMeteor({ ...definition, source: { ...source, populationId: 'unknown' } }, epoch),
    'meteor.source.populationId',
    'unknown-resource',
  )
  rejects(
    resolveMeteor({ ...definition, source: { ...source, showerId: 'unknown' } }, epoch),
    'meteor.source.showerId',
    'unknown-resource',
  )
  rejects(
    resolveMeteor({ ...definition, source: { ...source, showerVersion: 9 } }, epoch),
    'meteor.source.showerVersion',
    'incompatible-revision',
  )
  for (const offsetMs of [-0.125, 0.000001, Infinity, Number.MAX_SAFE_INTEGER])
    rejects(
      resolveMeteor({ ...definition, time: { kind: 'relative', offsetMs } }, epoch),
      'meteor.time.offsetMs',
    )
  rejects(
    resolveMeteor({ ...definition, time: { kind: 'absolute', utcMs: epoch + 0.125 } }, epoch),
    'meteor.time.utcMs',
  )
  expect(
    valid(resolveMeteor({ ...definition, time: { kind: 'relative', offsetMs: -1000 } }, epoch))
      .entry.utcMs,
  ).toBe(epoch - 1000)
  rejects(resolveMeteor(definition, NaN), 'sky.epochUtcMs')
})

it('rejects conflicting IDs and competing claims atomically, even for disjoint minutes', () => {
  const later = { ...definition, id: 'authored:later', time: { kind: 'relative', offsetMs: 60000 } }
  rejects(resolveMeteorSet([definition, later], epoch), 'meteors[1].source.id')
  rejects(
    resolveMeteorSet([definition, { ...later, role: 'addition', id: definition.id }], epoch),
    'meteors[1].id',
  )
  rejects(duplicateMeteor(definition, definition.id, epoch), 'meteor.id')
  for (const id of [
    definition.source.id,
    '',
    'authored:',
    'authored:a/body',
    'authored:a.b',
    'authored:' + 'a'.repeat(65),
  ])
    rejects(resolveMeteor({ ...definition, id }, epoch), 'meteor.id')
  const other = referenceMeteor('PER')
  const per = valid(createMeteor({ ...other.values, id: 'authored:per' }, epoch))
  const mixed = valid(resolveMeteorSet([definition, per.definition], epoch))
  expect(mixed.events.map((e) => e.shower.id)).toEqual(['PER', 'GEM'])
  expect(mixed.replacementFor(per.original.id)).toEqual(per)
  expect(mixed.replacementFor(definition.source.id)?.definition).toEqual(definition)
  expect(valid(resolveMeteorSet([], epoch)).events).toEqual([])
  rejects(resolveMeteorSet([], NaN), 'sky.epochUtcMs')
  expect(() => mixed.entriesBetween(epoch + 1, epoch, [])).toThrow(RangeError)
})

it('refuses private fields, injected draws, sparse lists and accessors without evaluating them', () => {
  for (const key of [
    'workspace',
    'draws',
    'knots',
    'realization',
    'observerSeed',
    'train',
    'recovery',
  ])
    rejects(resolveMeteor({ ...definition, [key]: {} }, epoch), 'meteor.' + key, 'unexpected')
  for (const key of ['tracking', 'gain', 'exposure', 'surface', 'illumination', 'trainGlare'])
    rejects(
      resolveMeteor({ ...definition, appearance: { ...definition.appearance, [key]: 1 } }, epoch),
      'meteor.appearance.' + key,
      'unexpected',
    )
  const read = vi.fn(() => definition)
  const source = Object.defineProperty({ ...definition.source }, 'id', { get: read })
  rejects(resolveMeteor({ ...definition, source }, epoch), 'meteor.source.id')
  const list = Object.defineProperty([definition], 0, { get: read })
  rejects(resolveMeteorSet(list, epoch), 'meteors[0]')
  rejects(resolveMeteorSet(Array(1), epoch), 'meteors')
  rejects(resolveMeteorSet({ ...definition }, epoch), 'meteors')
  const recipe = Object.defineProperty({}, 'kind', { get: read })
  rejects(resolveMeteor({ ...definition, spectrum: recipe }, epoch), 'meteor.spectrum.kind')
  expect(read).not.toHaveBeenCalled()
})

it('validates physical and visual controls at the supported editor limits', () => {
  for (const [key, bad] of [
    ['massMg', 0],
    ['speedKmS', 76],
    ['densityKgM3', 99],
    ['efficiencyPercent', NaN],
    ['heatMJkg', 31],
  ] as const)
    rejects(
      resolveMeteor({ ...definition, experiment: { ...definition.experiment, [key]: bad } }, epoch),
      'meteor.experiment.' + key,
    )
  for (const [key, bad] of [
    ['threshold', 1001],
    ['bins', 17],
    ['batches', 9],
    ['minDiameterUm', 500],
  ] as const)
    rejects(
      resolveMeteor({ ...definition, breakup: { ...definition.breakup, [key]: bad } }, epoch),
      'meteor.breakup.' + key,
    )
  const spectrum = definition.spectrum
  if (spectrum?.kind !== 'material') throw Error('Expected composition')
  const composition = {
    ...spectrum.composition,
    fractions: { ...spectrum.composition.fractions, sodium: 0.5 },
  }
  rejects(
    resolveMeteor({ ...definition, spectrum: { ...spectrum, composition } }, epoch),
    'meteor.spectrum.composition.fractions',
  )
  rejects(
    resolveMeteor(
      { ...definition, spectrum: { ...spectrum, settings: { lines: 2, evolution: true } } },
      epoch,
    ),
    'meteor.spectrum.settings.lines',
  )
  rejects(
    resolveMeteor({ ...definition, appearance: { ...definition.appearance, glare: 1 } }, epoch),
    'meteor.appearance.glare',
  )
  rejects(resolveMeteor({ ...definition, profile: 'population' }, epoch), 'meteor.profile')
})

it('requires the event dependencies even when the surrounding sky would not use them', () => {
  const revisions = definition.compatibility
  expect(revisions).toEqual({
    generator: 'v1',
    calibrationVersion: shower.calibrationVersion,
    sharedScience: currentCatalog.sharedScience,
    thermal: currentCatalog.flightModels.thermal,
    material: profileKey('mixture'),
    breakup: STRUCTURE_VERSION,
    composition: compositionVersion,
    emission: emissionVersion,
    appearance: appearanceVersion,
  })
  for (const [key, old] of Object.entries(revisions)) {
    const changed = {
      ...definition,
      compatibility: { ...revisions, [key]: typeof old === 'string' ? 'old' : old + 1 },
    }
    rejects(resolveMeteor(changed, epoch), 'meteor.compatibility.' + key, 'incompatible-revision')
    rejects(
      duplicateMeteor(changed, 'authored:later', epoch),
      'meteor.compatibility.' + key,
      'incompatible-revision',
    )
  }
  rejects(
    resolveMeteor({ ...definition, version: 2 }, epoch),
    'meteor.version',
    'unsupported-format',
  )
  const flightModels = { ...currentCatalog.flightModels, empirical: 77, classical: 19 }
  expect(
    valid(resolveMeteor(definition, epoch, { ...currentCatalog, flightModels })).definition,
  ).toEqual(definition)
  rejects(
    resolveMeteor(definition, epoch, {
      ...currentCatalog,
      flightModels: { ...flightModels, thermal: 88 },
    }),
    'meteor.compatibility.thermal',
    'incompatible-revision',
  )
  const showers = createShowerRegistry([{ ...shower, models: { ...shower.models, thermal: null } }])
  rejects(
    resolveMeteor(definition, epoch, { ...currentCatalog, showers }),
    'meteor.source',
    'unsupported-choice',
  )
  const plain = valid(
    createMeteor({ ...values, breakup: null, spectrum: null, appearance: null }, epoch),
  )
  expect(plain.definition.compatibility).toMatchObject({
    breakup: null,
    composition: null,
    emission: null,
    appearance: null,
  })
})
