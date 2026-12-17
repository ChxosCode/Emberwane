import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import catalogText from '../assets/catalog-hyg41.csv?raw'
import { equatorialToEci } from '../astronomy/frames'
import { magnitude } from '../astronomy/vector'
import { displayPower, loadCatalog, parseCatalog } from './catalog'

const stars = parseCatalog(catalogText)

afterEach(() => vi.unstubAllGlobals())

it('loads the pinned catalog and rejects incomplete or duplicated scientific data', async () => {
  const rows = catalogText.trimEnd().split('\n')
  const truncated = rows.slice(0, 105).join('\n')
  expect(parseCatalog(truncated)).toHaveLength(100)
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(truncated))
    .mockResolvedValueOnce(new Response([...rows.slice(0, -1), rows[5]].join('\n')))
    .mockResolvedValueOnce(new Response(catalogText))
  vi.stubGlobal('fetch', request)
  await expect(loadCatalog()).rejects.toThrow()
  await expect(loadCatalog()).rejects.toThrow()
  await expect(loadCatalog()).resolves.toHaveLength(8870)
  expect(request.mock.calls[2]![1]).toMatchObject({
    cache: 'reload',
    integrity: 'sha256-' + createHash('sha256').update(catalogText).digest('base64'),
  })
})

describe('HYG 4.1 Hipparcos selection', () => {
  it('covers both hemispheres with distinct identifiers and directions through V +6.5', () => {
    expect(stars).toHaveLength(8870)
    expect(new Set(stars.map((star) => star.hip)).size).toBe(stars.length)
    expect(new Set(stars.map((s) => [s.raDeg, s.decDeg].join(','))).size).toBe(stars.length)
    expect(stars.every((s) => Math.abs(magnitude(equatorialToEci(s)) - 1) < 1e-12)).toBe(true)
    expect(Math.max(...stars.map((s) => s.magnitude))).toBe(6.5)
    expect(Math.min(...stars.map((s) => s.magnitude))).toBe(-1.44)
    expect(stars.filter((s) => s.bv === null)).toHaveLength(3)
  })

  it.each([
    ['Sirius', 32349, 101.28722, -16.71612, -1.44, 0.009],
    ['Polaris', 11767, 37.94625, 89.26411, 1.97, 0.636],
    ['Castor', 36850, 113.64951, 31.88828, 1.58, 0.034],
    ['Pollux', 37826, 116.32915, 28.0262, 1.16, 0.991],
  ] as const)(
    'converts HYG right ascension from hours to degrees for %s',
    (_name, hip, ra, dec, mag, bv) => {
      const star = stars.find((s) => s.hip === hip)!
      expect(star.raDeg).toBeCloseTo(ra, 4)
      expect(star.decDeg).toBeCloseTo(dec, 4)
      expect(star.magnitude).toBe(mag)
      expect(star.bv).toBe(bv)
    },
  )

  it('rejects an empty or incorrect payload before filling the GPU buffers', () => {
    expect(() => parseCatalog('# missing data')).toThrow()
    expect(() => parseCatalog('<html></html>')).toThrow()
    expect(() => parseCatalog('32349,6.75,-93,1.4,0.0')).toThrow()
  })
})

describe('display response', () => {
  it('keeps darkness black, faint stars distinct, and the bright end bounded', () => {
    expect(displayPower(0)).toBe(0)
    expect(displayPower(-1)).toBe(0)
    expect(displayPower(10 ** (-0.4 * 6.5))).toBeCloseTo(0.232, 3)
    expect(displayPower(10 ** (-0.4 * 3))).toBeCloseTo(0.699, 3)
    expect(displayPower(1)).toBeCloseTo(1.067, 3)
    expect(displayPower(10000)).toBeLessThanOrEqual(1.1)
    for (let mag = -3; mag <= 9; mag += 0.25) {
      expect(displayPower(10 ** (-0.4 * mag))).toBeGreaterThan(
        displayPower(10 ** (-0.4 * (mag + 0.25))),
      )
    }
  })
})
