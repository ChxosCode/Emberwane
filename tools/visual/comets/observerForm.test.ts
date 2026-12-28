import { expect, it } from 'vitest'
import { readSite, referenceSites, siteDraft } from './observerForm'

it('round trips each reference site without mutating its coordinates', () => {
  for (const { id, site } of referenceSites) {
    const draft = siteDraft(site)
    expect(readSite(draft)).toEqual({ id, site, errors: {} })
    draft.longitudeDeg = '0'
    expect(readSite(draft).id).toBe('custom')
    expect(site.longitudeDeg).not.toBe(0)
  }
})

it('reads signed decimal coordinates, including the extrema of the supported sky', () => {
  expect(readSite({ latitudeDeg: '−90', longitudeDeg: '+180', elevationM: '-500' }).site).toEqual({
    name: 'Custom',
    latitudeDeg: -90,
    longitudeDeg: 180,
    elevationM: -500,
  })
  expect(readSite({ latitudeDeg: '90', longitudeDeg: '-180', elevationM: '10000' }).site).toEqual({
    name: 'Custom',
    latitudeDeg: 90,
    longitudeDeg: -180,
    elevationM: 10000,
  })
  const site = { latitudeDeg: 1e-8, longitudeDeg: -45.03523, elevationM: 21.32 }
  expect(readSite(siteDraft(site)).site).toEqual({ ...site, name: 'Custom' })
})

it('retains invalid field text and withholds the entire location', () => {
  for (const raw of [
    '',
    ' ',
    '+',
    '−',
    '-.',
    '1e',
    '0xff',
    '23 north',
    '-90.1',
    '91',
    'Infinity',
    'NaN',
  ]) {
    const fields = { latitudeDeg: raw, longitudeDeg: '-181', elevationM: '10001' }
    const result = readSite(fields)
    expect(result.site).toBeNull()
    expect(Object.keys(result.errors)).toHaveLength(3)
    expect(fields.latitudeDeg).toBe(raw)
  }
})
