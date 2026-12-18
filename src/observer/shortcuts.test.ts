import { expect, test } from 'vitest'
import { repeatableShortcut, shortcutKey, shortcutTitle } from './shortcuts'
import { describeView } from './viewSummary'
import { defaultPerception } from '../simulation/perception/types'
import { geminidShower } from '../simulation/showers'

const key = {
  defaultPrevented: false,
  isComposing: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  code: 'KeyJ',
  key: 'j',
}
test('only continuous sky commands and timeline steps repeat', () => {
  for (const key of ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'j', 'l', '+', '=', '-'])
    expect(repeatableShortcut(key)).toBe(true)
  for (const key of ['h', 'b', 'c', 'd', 'o', 'g', 'v', 'r', 'p', '1', ' ', 'escape'])
    expect(repeatableShortcut(key)).toBe(false)
})
test('modified browser commands, consumed keys and input composition are left alone', () => {
  for (const property of ['ctrlKey', 'metaKey', 'defaultPrevented', 'isComposing', 'altKey']) {
    expect(shortcutKey({ ...key, [property]: true }, true, false)).toBeNull()
  }
  expect(shortcutKey({ ...key, altKey: true, key: '∆' }, true, true)).toBe('j')
  expect(shortcutKey({ ...key, altKey: true, code: 'KeyB', key: 'b' }, true, true)).toBeNull()
})

test('turning off character commands suppresses matching hints and preserves navigation', () => {
  for (const symbol of ['?', 'J', 'L', '2', '-', '=', '+', 'h']) {
    expect(shortcutKey({ ...key, key: symbol }, false, true)).toBeNull()
  }
  for (const special of [' ', 'Escape', 'ArrowRight']) {
    expect(shortcutKey({ ...key, key: special }, false, true)).toBe(special.toLowerCase())
  }
  expect(shortcutTitle('Reset', 'R', false)).toBe('Reset')
  expect(shortcutTitle('Reset', 'R', true)).toBe('Reset (R)')
})

test('view summaries freeze the selected cursor, layers, signed offset and recovery target', () => {
  const state: Parameters<typeof describeView>[0] = {
    sky: {
      site: { latitudeDeg: 0, longitudeDeg: 0, elevationM: 12 },
      utcMs: 11_000,
      shower: geminidShower,
    },
    inspection: {
      selected: null,
      inspecting: true,
      paths: true,
      skyModel: 'empirical',
      current: 'thermal',
      flightsEnabled: true,
      trainMode: false,
      recoveryMode: true,
      utcMs: 11_250,
      trialStatus: 'failed',
      active: null,
      enhanced: true,
      thermalPreview: '',
      appliedThermal: null,
      selectedBranch: undefined,
    },
    camera: { azimuth: -90, altitude: 30, fov: 1.5 },
    elapsed: 11,
    playing: false,
    speed: 0.1,
    endMs: 12_500,
    entriesEnabled: true,
    referenceAzimuth: 180,
    recovery: {
      slot: 'B',
      configured: defaultPerception,
      history: null,
      target: { hip: 760, magnitude: 6 },
    },
  }
  const sample = describeView(state)
  state.inspection.utcMs = 15_000
  expect(sample.stamp).toBe('1970-01-01 00:00:11.250 UTC')
  expect(Object.fromEntries(sample.context)).toMatchObject({
    Geminids: 'flights',
    Azimuth: '270°',
    'Experiment calculation': 'Failed',
    'Applied result': 'No current solution',
    'Reference field': expect.stringMatching(/South.*180° AZ.*50° ALT.*52.5° radius/),
    'Meteor display': 'Enhanced · 40× display gain',
    'Recovery time': '1.250 s before flight end',
    Observer: 'B',
    Target: 'HIP 760',
  })
  state.inspection.recoveryMode = false
  state.inspection.trainMode = true
  expect(Object.fromEntries(describeView(state).context)).toMatchObject({
    Geminids: 'flights, flight paths',
    'Train age': '2.500 s after flight end',
  })
  state.endMs = state.inspection.utcMs
  state.held = true
  expect(Object.fromEntries(describeView(state).context)).toMatchObject({
    'Train age': 'At flight end',
    Playback: 'Time held · 0.1×',
  })
})
