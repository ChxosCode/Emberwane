import { describe, expect, it } from 'vitest'
import {
  compileEmission,
  emissionProfiles,
  firstNm,
  neutralColor,
  redden,
  samples,
  spectrumColor,
  spectrumY,
  swatch,
  type RGB,
} from './index'

const { geminid, normal, depleted, neutral } = emissionProfiles
const Y = (c: RGB) => (87098 / 409605) * c[0] + (175762 / 245763) * c[1] + (12673 / 175545) * c[2]
const bins = (s: Float64Array, start: number, end: number) =>
  s.slice(start - firstNm, end - firstNm + 1).reduce((a, b) => a + b, 0)

describe('Geminid emission models', () => {
  it('uses 1 nm CIE 1931 2° samples including the green maximum', () => {
    expect(samples).toBe(401)
    const line = new Float64Array(samples)
    for (const [nm, y] of [
      [380, 0.000039],
      [518, 0.6708752],
      [555, 1],
      [589, 0.7691547],
      [780, 0.00001499],
    ] as const) {
      line.fill(0)
      line[nm - firstNm] = 1
      expect(spectrumY(line)).toBe(y)
    }
  })

  it('preserves integrated group ratios and wavelength centroids on a discrete grid', () => {
    const line = compileEmission({ ...geminid, lines: 1 }).spectrum(35, 35)
    const mg = bins(line, 518, 519)
    const na = bins(line, 589, 590)
    const fe = bins(line, 526, 545)
    expect(na / mg).toBeCloseTo(0.24, 14)
    expect(fe / mg).toBeCloseTo(0.29, 14)
    expect(line[519 - firstNm]! / mg).toBeCloseTo(0.2, 12)
    expect(line[590 - firstNm]! / na).toBeCloseTo(0.2, 12)
    const moment = line
      .slice(526 - firstNm, 546 - firstNm)
      .reduce((m, value, i) => m + value * (i + 526), 0)
    expect(moment / fe).toBeCloseTo(535.5, 11)
    expect(line.reduce((sum, x) => sum + x, 0)).toBeCloseTo(na + mg + fe, 13)
    expect(bins(compileEmission({ ...depleted, lines: 1 }).spectrum(35, 35), 589, 590)).toBe(0)
  })

  it('matches the independent reference blends and maintains unit Y for all settings', () => {
    // CIE 1931 XYZ integration at the two centroids with a uniform Fe band.
    const line = compileEmission({ ...geminid, lines: 1 }).color(35, 35)
    expect(line[0]).toBeCloseTo(-0.5362383761, 9)
    expect(line[1]).toBeCloseTo(1.5672060045, 9)
    expect(line[2]).toBeCloseTo(-0.0940744508, 9)
    for (const setting of [
      geminid,
      normal,
      neutral,
      depleted,
      { ...geminid, sodium: 0, iron: 0, lines: 1 },
      { ...geminid, sodium: Number.MAX_VALUE, iron: Number.MAX_VALUE },
      { ...normal, evolution: true },
    ]) {
      const model = compileEmission(setting)
      for (const speed of [0, 17.5, 35, 40]) {
        const spectrum = model.spectrum(speed, 35)
        const color = model.color(speed, 35)
        expect(Math.min(...spectrum)).toBeGreaterThanOrEqual(0)
        expect(spectrumY(spectrum)).toBeCloseTo(1, 13)
        expect(Y(color)).toBeCloseTo(1, 13)
        const integrated = spectrumColor(spectrum)
        color.forEach((channel, i) => expect(channel).toBeCloseTo(integrated[i]!, 12))
      }
    }
  })

  it('keeps speed effects optional, causal and bounded by the line share', () => {
    const steady = compileEmission(geminid)
    const varying = compileEmission({ ...geminid, evolution: true })
    expect(steady.color(2, 35)).toBe(steady.color(35, 35))
    expect(varying.color(35, 35)).toEqual(steady.color(35, 35))
    expect(varying.lineShare(17.5, 35)).toBe(0.125)
    expect(varying.lineShare(36, 35)).toBe(0.5)
    expect(varying.color(0, 35)).toBe(neutralColor)
    expect(varying.color(17.5, 35)).toEqual(
      compileEmission({ ...geminid, lines: 0.125 }).color(35, 35),
    )
  })

  it('preserves diagnostic luminance across gamut mapping and sRGB encoding', () => {
    const previews = [
      [neutral, '#BCBCBC'],
      [geminid, '#60D283'],
      [normal, '#8CCB82'],
      [depleted, '#00D689'],
    ] as const
    for (const [setting, hex] of previews) {
      const actual = swatch(compileEmission(setting).color(35, 35))
      expect(actual).toBe(hex)
      const linear = (offset: number) => {
        const x = parseInt(actual.slice(offset, offset + 2), 16) / 255
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
      }
      expect(Y([linear(1), linear(3), linear(5)])).toBeCloseTo(0.5, 2)
    }
  })

  it('applies chromatic reddening without a second gray loss, including signed near-horizon colors', () => {
    expect(redden(neutralColor, 0)).toBe(neutralColor)
    const [r, g, b] = redden(neutralColor, 2)
    expect(g / r).toBeCloseTo(2 ** -0.21, 14)
    expect(b / r).toBeCloseTo(2 ** -0.5, 14)
    const veryGreen = compileEmission({ ...geminid, sodium: 0, iron: 0, lines: 1 }).color(35, 35)
    for (const color of [veryGreen, neutralColor, compileEmission(geminid).color(35, 35)]) {
      for (const loss of [0, 1, 8, 25.4, 1000, 1e5]) {
        const throughAir = redden(color, loss)
        expect(throughAir.every(Number.isFinite)).toBe(true)
        expect(Y(throughAir)).toBeCloseTo(1, 13)
      }
    }
  })

  it('snapshots the profile and gives callers independent spectra', () => {
    const settings = { ...geminid }
    const model = compileEmission(settings)
    settings.lines = 0
    const editable = model.spectrum(35, 35)
    editable.fill(0)
    expect(model.settings.lines).toBe(0.5)
    expect(model.version).toBe(1)
    expect(spectrumY(model.spectrum(35, 35))).toBeCloseTo(1, 13)
  })

  it('rejects invalid ratios, speed, attenuation and samples', () => {
    const model = compileEmission(geminid)
    for (const invalid of [NaN, -1, Infinity]) {
      for (const field of ['iron', 'sodium', 'lines'])
        expect(() => compileEmission({ ...geminid, [field]: invalid })).toThrow(RangeError)
      expect(() => model.color(invalid, 35)).toThrow(RangeError)
      expect(() => model.spectrum(35, invalid)).toThrow(RangeError)
      expect(() => redden(neutralColor, invalid)).toThrow(RangeError)
      expect(() => spectrumY(new Float64Array(samples).fill(invalid))).toThrow(RangeError)
    }
    expect(() => compileEmission({ ...geminid, lines: 1.1 })).toThrow(RangeError)
    expect(() => model.lineShare(0, 0)).toThrow(RangeError)
    expect(() => spectrumY(new Float64Array(400))).toThrow(RangeError)
    expect(() => spectrumColor(new Float64Array(samples))).toThrow(RangeError)
  })
})
