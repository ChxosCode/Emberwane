import { expect, it } from 'vitest'
import { activityLabel, expectedLabel, fieldDirection } from './activityReadings'

it('keeps exact zero distinct from small activity and small expected counts', () => {
  expect([0, 1e-8, 0.00099, 0.001, 0.961, 1].map(activityLabel)).toEqual([
    '0.0%',
    '<0.1%',
    '<0.1%',
    '0.1%',
    '96.1%',
    '100.0%',
  ])
  expect([0, 0.003, 0.0099, 0.01, 1.424].map(expectedLabel)).toEqual([
    '0',
    '<0.01',
    '<0.01',
    '0.01',
    '1.42',
  ])
})

it('names the fixed field and keeps its exact geometry near the compass wrap', () => {
  expect(fieldDirection(0)).toBe('North · 0° AZ · 50° ALT · 52.5° radius')
  expect(fieldDirection(180)).toBe('South · 180° AZ · 50° ALT · 52.5° radius')
  expect(fieldDirection(359)).toBe('North · 359° AZ · 50° ALT · 52.5° radius')
})
