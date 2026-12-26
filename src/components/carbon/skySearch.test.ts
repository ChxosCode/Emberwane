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
      'cloud seed',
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
    ['cloud wind', 'cloudWind'],
    ['wind direction', 'cloudWind'],
    ['add cloud', 'cloudPlacements'],
    ['clear a gap', 'cloudPlacements'],
    ['clearing', 'cloudPlacements'],
    ['cloud quality', 'cloudQuality'],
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
