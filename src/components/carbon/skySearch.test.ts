import { describe, it, expect } from 'vitest'
import { findInObservation, mergeResults } from './skySearch'
import { winterSky } from '../../observer/winterSky'
import { resolveMeteorSet } from '../../scenarios/meteors'

const scenario = winterSky()
const set = resolveMeteorSet(scenario.meteors, scenario.sky.epochUtcMs)
if (!set.ok) throw Error('Invalid Winter’s Last Light fixture')
const entries = set.value.events

describe('Find in observation', () => {
  it('distinguishes guided visits, shower controls and authored entries for the same query', () => {
    const matches = findInObservation('Geminids', 'Geminids', 'Active bands', entries, true)
    expect(matches.map((m) => m.kind)).toContain('visit')
    expect(matches.filter((m) => m.kind === 'meteor')).toHaveLength(3)
    expect(matches.find((m) => m.kind === 'control' && m.destination === 'meteors')).toBeDefined()
    expect(new Set(matches.map((m) => m.key)).size).toBe(matches.length)
  })
  it('preserves distinct identities, Unicode and ordering for simultaneous names', () => {
    const event = entries[1]!
    const named = ['北極光 Å', '北極光 A\u030a'].map((name, i) => ({
      ...event,
      definition: { ...event.definition, name, id: `authored:test-${i}` as const },
    }))
    const matches = findInObservation('北極光 å', 'Perseids', 'Off', named, true)
    expect(matches.map((result) => result.key)).toEqual(['authored:test-0', 'authored:test-1'])
    expect(matches[0]!.subtitle).not.toEqual(matches[1]!.subtitle)
    expect(matches[0]!.name).toBe('北極光 Å')
  })
  it('keeps an off effect searchable and excludes unavailable activity reports', () => {
    expect(findInObservation('northern lights', 'Geminids', 'Off', [], false)).toMatchObject([
      { kind: 'control', destination: 'aurora', subtitle: 'Off' },
    ])
    expect(findInObservation('activity', 'Geminids', 'Off', [], false)).toEqual([])
    expect(mergeResults('unknown', [], [])).toEqual([])
  })
  it('finds the current weather independently of the meteor layers', () => {
    for (const term of [
      '',
      'weather',
      'clouds',
      'cloud cover',
      'cloud size',
      'coverage',
      'vertical growth',
    ]) {
      expect(
        findInObservation(term, 'Geminids', 'Off', [], false, 'Scattered · 2 placements'),
      ).toContainEqual(
        expect.objectContaining({
          kind: 'control',
          destination: 'clouds',
          subtitle: 'Scattered · 2 placements',
        }),
      )
    }
  })
  it.each([
    ['cloud seed', 'cloudSeed'],
    ['cloud wind', 'cloudWind'],
    ['wind direction', 'cloudWind'],
    ['add cloud', 'cloudPlacements'],
    ['clear a gap', 'cloudPlacements'],
    ['clearing', 'cloudPlacements'],
    ['cloud quality', 'cloudQuality'],
    ['moon size', 'diskScale'],
    ['solar disk', 'diskScale'],
    ['enhanced moon', 'diskScale'],
    ['Sun and Moon scale', 'diskScale'],
  ])('opens the appropriate editor for %s without applying a change', (term, destination) => {
    expect(findInObservation(term, 'Geminids', 'Off', [], false)).toMatchObject([
      { kind: 'control', destination },
    ])
  })
  it('keeps catalog identities ahead of related destinations for keyboard selection', () => {
    const radiant = {
      id: 'radiant',
      kind: 'radiant' as const,
      group: 'Shower',
      name: 'Geminid radiant',
      subtitle: 'Mean stream',
      status: 'Above horizon',
      azimuthDeg: 189,
      altitudeDeg: 80,
      canCenter: true,
      canFrame: false,
      code: null,
      constellation: 'Gemini',
      distanceDeg: null,
      details: [],
    }
    const list = mergeResults(
      'Geminids',
      [radiant],
      findInObservation('Geminids', 'Geminids', 'Off', entries, true),
    )
    expect(list[0]).toMatchObject({ key: 'object:radiant', kind: 'object', target: radiant })
  })
})

describe('Find destinations by intent', () => {
  const actions = (q: string, available = { featured: true, opening: false }) =>
    findInObservation(q, 'Geminids', 'Off', [], true, 'Off', available)
  it.each([
    'Perseids',
    ' perseid ',
    'Perseids meteor shower',
    'Watch Perseids',
    'set up Perseids here',
  ])('pairs a reversible visit and site-preserving setup for %s', (query) => {
    const list = actions(query)
    expect(list).toContainEqual(
      expect.objectContaining({ kind: 'visit', example: 'watchPerseids' }),
    )
    expect(list).toContainEqual(expect.objectContaining({ kind: 'setup', showerId: 'PER' }))
    expect(new Set(list.map((r) => r.key)).size).toBe(list.length)
  })
  it('keeps partial constellation queries separate', () => {
    for (const term of ['Gemini', 'Perseus', 'α Gem', 'Polaris', 'Gem', ''])
      expect(actions(term).some((r) => r.kind === 'setup')).toBe(false)
  })
  it.each([
    ['speed', ['speed', 'cloudWind']],
    ['seed', ['simulationSeed', 'observerSeed', 'auroraSeed', 'cloudSeed']],
    ['time', ['time', 'observation']],
    ['change shower', ['settings']],
    ['meteors', ['meteors', 'activity', 'overview']],
    ['brightness', ['brightness']],
    ['help', ['help']],
    ['playback', ['speed']],
  ] as const)('scopes %s without ambiguous blank subtitles', (term, expected) => {
    const results = actions(term).filter((r) => r.kind === 'control')
    expect(results.map((r) => r.destination)).toEqual(expected)
    expect(results.every((r) => r.subtitle.length > 0)).toBe(true)
  })
  it('offers only replays present in this sky', () => {
    expect(actions('replay')).toMatchObject([{ destination: 'replay' }])
    expect(actions('replay', { featured: false, opening: false })).toEqual([])
    expect(actions('replay', { featured: false, opening: true })).toMatchObject([
      { destination: 'scenario', subtitle: expect.stringMatching(/replay/) },
    ])
  })
})
it('keeps explicit setup requests first and does not offer missing weather editors', () => {
  const result = findInObservation('Set  up Perseids here', 'Geminids', 'Off', [], true)
  expect(result[0]).toMatchObject({ kind: 'setup', showerId: 'PER' })
  const limited = { featured: false, opening: false, cloudEditing: false }
  for (const q of ['wind speed', 'weather seed', 'add cloud']) {
    expect(findInObservation(q, 'Geminids', 'Off', [], true, 'Off', limited)).toEqual([])
  }
  expect(findInObservation('Clouds', 'Geminids', 'Off', [], true, 'Off', limited)[0]).toMatchObject(
    { destination: 'clouds' },
  )
})

it('keeps ordinary discovery free of diagnostics while offering useful visits and adjustments', () => {
  const guided = (q: string) =>
    findInObservation(q, 'Perseids', 'Off', [], true, 'Off', {
      guided: true,
      featured: true,
      opening: false,
    })
  expect(guided('seed')).toEqual([])
  for (const word of ['train', 'split', 'grain lag', 'fictional demo', 'reference observer'])
    expect(guided(word)).toEqual([])
  expect(guided('fireball frequency')).toMatchObject([{ destination: 'meteors' }])
  expect(guided('watch again')).toMatchObject([{ destination: 'watchAgain' }])
  expect(guided('last meteor')).toMatchObject([{ destination: 'lastMeteor' }])
  expect(guided('lunar scale')).toMatchObject([{ destination: 'diskScale' }])
  expect(guided('Perseids')).toContainEqual(expect.objectContaining({ example: 'watchPerseids' }))
})

it('finds snapshots and existing named meteors without offering scenario editing', () => {
  const find = (q: string) =>
    findInObservation(q, 'Geminids', 'Off', entries, true, 'Off', {
      guided: true,
      featured: false,
      opening: true,
    })
  for (const term of ['scenario', 'replay opening', 'composition', 'choreography'])
    expect(find(term)).toEqual([])
  for (const term of ['save observation', 'bookmark', 'update'])
    expect(find(term)[0]).toMatchObject({ name: 'Save observation', destination: 'scenario' })
  for (const term of ['import', 'export', 'resume', 'saved observations'])
    expect(find(term)[0]).toMatchObject({ name: 'Library', destination: 'library' })
  expect(find('Through the veil')).toMatchObject([{ kind: 'meteor', key: 'authored:winter-veil' }])
})
