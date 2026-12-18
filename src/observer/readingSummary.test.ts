import { expect, it } from 'vitest'
import { geminidShower } from '../simulation/showers'
import { spokenMeasurement } from './readingSummary'
import { describeSky } from './viewSummary'

it.each([
  ['Emitted optical power (W) · Whole flight', 'Emitted optical power (watts) · Whole flight'],
  ['1,480 W', '1,480 watts'],
  ['Na/Mg', 'sodium to magnesium'],
  ['Fe/Mg', 'iron to magnesium'],
  ['Solid inventory (mg) · Mg 0 mg', 'Solid inventory (milligrams) · magnesium 0 milligrams'],
  ['No Mg signal', 'No magnesium signal'],
  ['−0.052 mag', 'negative 0.052 magnitudes'],
  ['+0.064 mag', 'positive 0.064 magnitudes'],
  ['<0.01%', 'less than 0.01 percent'],
  ['>99.99%', 'greater than 99.99 percent'],
  ['2.000e-5 mag', '2.000 times ten to the power of negative 5 magnitudes'],
  ['1.292e-14', '1.292 times ten to the power of negative 14'],
  ['0 µlx·s', '0 microlux seconds'],
  ['µcd/m²', 'microcandelas per square meter'],
  ['34.450 km/s', '34.450 kilometers per second'],
  ['50° ALT · 0° AZ', '50 degrees altitude · 0 degrees azimuth'],
  ['—', 'Unavailable'],
  ['2026-12-14 08:01:27.711 UTC', '2026-12-14 08:01:27.711 UTC'],
])('makes %s unambiguous without rounding', (text, spoken) => {
  expect(spokenMeasurement(text)).toBe(spoken)
})

const demo = {
  camera: { azimuth: 0, altitude: 24, fov: 72 },
  sky: null,
  center: '',
  selected: null,
  optics: null,
  flights: false,
  entries: false,
}

it('describes the fictional camera without invented astronomical data', () => {
  const result = describeSky(demo)
  expect(result.title).toBe('Fictional demo shower')
  expect(result.summary).toBe('Facing north, 24° above the horizon.')
  expect(result.rows).toEqual([])
})

it('keeps the direction and the selected object independent of shower activity', () => {
  const observed = {
    ...demo,
    sky: { shower: geminidShower, radiant: null, sun: { altitudeDeg: -20, azimuthDeg: 12 } },
    center: 'Cepheus',
    camera: { ...demo.camera, azimuth: 349, altitude: 45 },
    selected: {
      name: 'Castor',
      kind: 'star',
      azimuthDeg: 187.9,
      altitudeDeg: 79.9,
      status: 'Above horizon',
    },
  } as const
  const snapshot = describeSky(observed)
  expect(snapshot.summary).toBe(
    'Facing north toward Cepheus, 45° above the horizon. Meteor layers are off.',
  )
  expect(Object.fromEntries(snapshot.rows)).toMatchObject({
    'Selected object': 'Castor · Above horizon · Outside the camera view',
    'Object position': '187.9° azimuth · 79.9° altitude',
  })
  expect(describeSky({ ...observed, flights: true }).summary).toContain('out of season')
  expect(
    describeSky({ ...observed, camera: { ...observed.camera, altitude: 90 } }).summary,
  ).toContain('straight up')
})
