import { describe, expect, it } from 'vitest'
import { parseCatalog } from '../renderer/catalog'
import catalogText from '../assets/catalog-hyg41.csv?raw'
import names from '../assets/stellar-identities.csv?raw'
import { constellationAt, constellationOf } from './constellations'
import { createIdentities, normalizeName, type FigureVertex } from './identities'
import { equatorialToEci } from './frames'
import { magnitude } from './vector'

const catalog = parseCatalog(catalogText)
const ids = createIdentities(catalog)

describe('HIP identity and region registration', () => {
  it('keeps every HIP sample aligned with its star, metadata, J2000 region and Recovery slot', () => {
    expect(ids.stars).toHaveLength(8870)
    expect(ids.byHip.size).toBe(8870)
    expect(ids.stars.filter((s) => s.proper)).toHaveLength(351)
    expect(ids.stars.filter((s) => s.designation)).toHaveLength(3055)
    const rows = names
      .trimEnd()
      .split(/\r?\n/)
      .filter((s) => /^\d+,/.test(s))
    expect(rows).toHaveLength(8870)
    const mismatches = ids.stars.filter((star, i) => {
      const data = catalog[i]!
      const [hip, code] = rows[i]!.split(',')
      return (
        star.index !== i ||
        data.hip !== star.hip ||
        String(data.hip) !== hip ||
        ids.byHip.get(data.hip) !== star ||
        star.code !== code ||
        constellationAt(star.direction).code !== code ||
        !ids.byCode.has(star.code) ||
        Math.abs(magnitude(star.direction) - 1) > 1e-12
      )
    })
    expect(mismatches).toEqual([])
  })

  it('still indexes real HIP names and region codes with a partial catalog, without joining gaps', () => {
    const castor = catalog.find((s) => s.hip === 36850)!
    const sub = createIdentities([castor])
    expect(sub.figures).toHaveLength(0)
    expect(sub.search('Castor')[0]).toMatchObject({ index: 0, hip: 36850, code: 'Gem' })
    expect(createIdentities([]).search('Gem')).toEqual([])
    expect(createIdentities([{ ...castor, hip: 999999 }]).stars[0]).toMatchObject({
      name: 'HIP 999999',
      code: 'Gem',
    })
  })

  it('resolves a direction in degrees through both poles, RA wrap and the Monoceros/Gemini boundary', () => {
    const region = (raDeg: number, decDeg: number) => constellationOf({ raDeg, decDeg })
    expect(region(0, 90).code).toBe('UMi')
    expect(region(0, -90).code).toBe('Oct')
    expect(region(359.99, 0)).toEqual(region(-0.01, 0))
    expect(region(360, 0)).toEqual({ name: 'Pisces', code: 'Psc' })
    // At this right ascension the boundary is +12° in B1875, about +11.875° in J2000.
    expect(region(101, 11.87).code).toBe('Mon')
    expect(region(101, 11.88).code).toBe('Gem')
    expect(region(100, 80).name).toBe('Camelopardalis')
    expect(region(215, 12).name).toBe('Boötes')
    expect(() => region(0, 91)).toThrow(RangeError)
    expect(() => region(NaN, 0)).toThrow(RangeError)
    expect(() => constellationAt({ x: 0, y: 0, z: 0 })).toThrow(RangeError)
  })
})

describe('Constellation line topology', () => {
  it('resolves 88 figures and every independent stroke, keeping guide coordinates out of the catalog', () => {
    expect(ids.byCode.size).toBe(88)
    expect(ids.figures).toHaveLength(88)
    const unique = new Map<number, FigureVertex>()
    const edges = new Set<string>()
    let paths = 0
    for (const figure of ids.figures) {
      expect(ids.byCode.get(figure.code)).toBe(figure)
      expect(magnitude(figure.direction)).toBeCloseTo(1, 12)
      expect(new Set(figure.lines.flat())).toEqual(new Set(figure.vertices))
      for (const line of figure.lines) {
        expect(line.length).toBeGreaterThan(1)
        paths++
        for (const [i, vertex] of line.entries()) {
          unique.set(vertex.hip, vertex)
          expect(vertex.direction).toEqual(equatorialToEci(vertex))
          if (vertex.index !== null) expect(ids.stars[vertex.index]).toBe(vertex)
          if (!i) continue
          const previous = line[i - 1]!.hip
          expect(previous).not.toBe(vertex.hip)
          const key = [previous, vertex.hip].sort().join('-')
          expect(edges.has(key)).toBe(false)
          edges.add(key)
        }
      }
    }
    expect(paths).toBe(219)
    expect(edges.size).toBe(696)
    expect(unique.size).toBe(711)
    expect(
      [...unique.values()]
        .filter((v) => v.index === null)
        .map((v) => v.hip)
        .sort(),
    ).toEqual([30665, 33165])
    expect(ids.byHip.has(33165)).toBe(false)
    expect(ids.search('HIP 30665')).toEqual([])
    expect(ids.byCode.get('Ser')!.lines).toHaveLength(2)
  })

  it('keeps the region of a direction separate from the figure it helps illustrate', () => {
    const cross = ids.byCode.get('Mon')!.vertices.find((v) => v.hip === 30665)!
    expect(cross.index).toBeNull()
    expect(constellationAt(cross.direction)).toEqual({ name: 'Gemini', code: 'Gem' })
  })
})

describe('Local identity search', () => {
  it('ranks exact identifiers first, and accepts Greek names, abbreviations and punctuation', () => {
    for (const q of [
      'castor',
      'ALPHA GEMINORUM',
      'Alpha Gem',
      'Alp Gem',
      'α Gem',
      'α Geminorum',
      '66 Gem',
      'HIP 36850',
      'hip-036850',
      '36850',
    ]) {
      expect(ids.search(q)[0]).toBe(ids.byHip.get(36850))
    }
    expect(ids.byHip.get(36850)).toMatchObject({ proper: 'Castor', designation: 'α Geminorum' })
    expect(ids.search('HIP 25')[0]).toMatchObject({ hip: 25, name: 'HIP 25', designation: null })
    expect(ids.search('polaris')[0]).toMatchObject({ hip: 11767, name: 'Polaris' })
    expect(ids.search('North star')[0]).toBe(ids.byHip.get(11767))
    expect(normalizeName('Boötes')).toBe('bootes')
    // A recovered Flamsteed value in HYG where its older combined field is empty.
    expect(ids.search('20 Gem')[0]).toBe(ids.byHip.get(31158))
    expect(normalizeName('α¹ Cen')).toBe('alpha1cen')
    expect(ids.search('alpha centauri').map((x) => x.name)).toEqual(['Rigil Kentaurus', 'Toliman'])
    expect(ids.search('α² Cen')[0]).toBe(ids.byHip.get(71681))
    expect(ids.search('α Boötis')[0]).toBe(ids.search('alpha bootis')[0])
  })

  it('ranks all 88 exact figure names first and treats asterisms as aliases', () => {
    for (const f of ids.figures) {
      expect(ids.search(f.name)[0]).toBe(f)
      expect(ids.search(f.code)[0]).toBe(f)
    }
    for (const [alias, code] of [
      ['Big Dipper', 'UMa'],
      ['Little Dipper', 'UMi'],
      ['Orion’s Belt', 'Ori'],
      ['Orion Belt', 'Ori'],
      ['Southern Cross', 'Cru'],
    ] as const) {
      expect(ids.search(alias)[0]).toBe(ids.byCode.get(code))
    }
    expect(ids.search('Gemini', 3).map((x) => x.name)).toEqual(['Gemini', 'Pollux', 'Castor'])
    expect(ids.search('  ')).toEqual([])
    expect(ids.search('???')).toEqual([])
    expect(ids.search('HIP 0')).toEqual([])
    expect(ids.search('hip', 0)).toEqual([])
    expect(ids.search('missing1234567')).toEqual([])
  })
})
