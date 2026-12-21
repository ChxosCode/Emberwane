import { Color, DataUtils, LinearFilter, RepeatWrapping } from 'three'
import { expect, it } from 'vitest'
import { terrainFromAlpha } from '../landscapes/obstruction'
import { auroraColumns, auroraRows, type AuroraField } from '../simulation/aurora/field'
import { createAuroraLight } from './auroraLight'
import { createLandscape } from './landscape'

function band(azimuth: number, flux: number): AuroraField {
  const data = new Float32Array(auroraColumns * auroraRows)
  data[auroraColumns * 3 + (azimuth * auroraColumns) / 360] = flux
  return { luminance: data, ambient: [flux, 0, 0] }
}
const primary = new Color(0.1, 1, 0.2),
  other = new Color(1, 0, 0)

it('packs adjacent UTC samples and can pan, seek and interpolate without rebuilding the texture', () => {
  const layer = createAuroraLight()
  const before = band(90, 0.0001),
    after = band(270, 0.0003)
  const read = (mix: number) =>
    layer.prepare({ before, after, mix }, null, primary, other, other, 1)
  const start = read(0)
  const { texture } = start
  expect(texture.minFilter).toBe(LinearFilter)
  expect(texture.wrapS).toBe(RepeatWrapping)
  const version = texture.version
  const grid = texture.image.data as Uint16Array
  expect(DataUtils.fromHalfFloat(grid[2 * (auroraColumns * 3 + 45)]!) / 1024).toBeCloseTo(0.0001, 6)
  expect(DataUtils.fromHalfFloat(grid[2 * (auroraColumns * 3 + 135) + 1]!) / 1024).toBeCloseTo(
    0.0003,
    6,
  )
  expect(start.incident.x).toBeGreaterThan(0.9)
  const balanced = read(0.25)
  expect(balanced.incident.x).toBeCloseTo(0, 6)
  expect(balanced.ambient.g).toBeCloseTo(0.00015, 8)
  expect(read(1).incident.x).toBeLessThan(-0.9)
  expect(read(0).incident.x).toBeGreaterThan(0.9)
  expect(texture.version).toBe(version)
  layer.prepare({ before: after, after: before, mix: 1 }, null, primary, other, other, 1)
  expect(texture.version).toBe(version + 1)
  layer.dispose()
})

it('keeps diffuse terrain light through a flash reset and reevaluates a switched horizon without mutating the sky field', () => {
  const layer = createAuroraLight()
  const surface = createLandscape()
  const before = band(0, 0.0004)
  const pair = { before, after: before, mix: 0 }
  const active = layer.prepare(pair, null, primary, other, other, 1)
  const version = active.texture.version
  surface.setAurora(active, 0.001)
  surface.update(null, 0.001)
  expect(surface.uniforms.auroraAmbient.value.g).toBeCloseTo(0.4)
  expect(surface.uniforms.auroraIncident.value.y).toBeGreaterThan(0.9)
  expect(surface.uniforms.landscapeScale.value).toBe(0)
  const blocked = terrainFromAlpha(1, 1, Uint8Array.of(255))
  const hidden = layer.prepare(pair, blocked, primary, other, other, 1)
  expect(hidden.texture.version).toBe(version)
  expect(hidden.ambient.g).toBe(0)
  expect(hidden.incident.length()).toBe(0)
  surface.setAurora(null, 0)
  expect(surface.uniforms.auroraIncident.value.length()).toBe(0)
  expect(surface.uniforms.auroraAmbient.value.g).toBe(0)
  layer.dispose()
})
