import { expect, it } from 'vitest'
import { skyDirection, skyProjection } from '../../../src/observer/celestialGeometry'
import { maskFixture } from '../../../src/landscapes/maskFixture'
import { terrainBlocks } from '../../../src/landscapes/obstruction'
import { naturalLight, sampleAt } from '../../../src/opportunities/sample'
import { resolveClouds } from '../../../src/simulation/clouds/config'
import { environment } from '../../../src/simulation/visibility/environment'
import { scenarioFor, scenes, type ScaleScene } from './scenes'

const scene = (id: string) => scenes.find((shot) => shot.id === id)!
const masks = {
  'open-sky': maskFixture('open-sky'),
  'open-prairie': maskFixture('open-prairie'),
  'mountain-valley': maskFixture('mountain-valley'),
}
function body(shot: ScaleScene, t = shot.openingUtcMs) {
  const sample = sampleAt(shot.site, t)
  return shot.subject === 'moon' ? sample.moon : sample.sky.sun
}

it.each(scenes)('opens $id on its measured disk, in frame throughout the replay', (shot) => {
  const { sky, presentation, opening } = scenarioFor(shot)
  expect(sky.epochUtcMs).toBe(shot.startUtcMs)
  expect(presentation).toMatchObject({ flights: false, planets: true, twinkling: false })
  expect(opening).toMatchObject({
    time: { kind: 'absolute', utcMs: shot.openingUtcMs },
    rate: shot.speed,
    autoplay: false,
    view: { ...shot.view, fov: 72 },
  })
  expect(shot.openingUtcMs).toBeGreaterThan(shot.startUtcMs)
  expect(shot.openingUtcMs).toBeLessThan(shot.endUtcMs)
  const p = body(shot)
  const mask = masks[shot.landscapeId]
  expect(terrainBlocks(mask, p)).toBe(false)
  expect(p.azimuthDeg).toBeCloseTo(shot.view.azimuth, 1)
  // A 2.5° radius bounds these disks even at the 8× display ceiling.
  const disk = { azimuth: p.azimuthDeg, altitude: p.altitudeDeg, fov: 5 }
  for (let i = 0; i < 36; i++) {
    const angle = (2 * Math.PI * i) / 36
    const edge = skyDirection(disk, Math.cos(angle), Math.sin(angle), 1)
    expect(terrainBlocks(mask, edge)).toBe(false)
  }
  for (let i = 0; i <= 24; i++) {
    const t = shot.startUtcMs + ((shot.endUtcMs - shot.startUtcMs) * i) / 24
    const pt = skyProjection(shot.view, body(shot, t), 320 / 844)!
    expect(Math.max(Math.abs(pt.x), Math.abs(pt.y))).toBeLessThan(0.83)
  }
})

it.each(['rise', 'sunset', 'horizon'])(
  '%s marks the physical center crossing the actual mask',
  (id) => {
    const shot = scene(id)
    const t = shot.contactUtcMs!
    const blocked = (at: number) => terrainBlocks(masks[shot.landscapeId], body(shot, at))
    expect(t).toBeGreaterThan(shot.startUtcMs)
    expect(t).toBeLessThan(shot.endUtcMs)
    expect(blocked(t - 1000)).toBe(id === 'rise')
    expect(blocked(t)).toBe(id !== 'rise')
    if (id !== 'horizon') expect(body(shot, t).altitudeDeg).toBeGreaterThan(2)
  },
)

it('pairs a full Moon with a moving cloud edge on the same sightline', () => {
  const plain = scene('prairie')
  const cloud = scene('clouds')
  expect(cloud.view).toEqual(plain.view)
  expect(cloud.openingUtcMs).toBe(plain.openingUtcMs)
  const { sky, clouds } = scenarioFor(cloud)
  const weather = resolveClouds(clouds, sky.epochUtcMs, sky.site.elevationM)!
  const light = (at: number) =>
    environment(sampleAt(sky.site, at).sky, { ...naturalLight, weather })
  const opening = light(cloud.openingUtcMs)
  expect(opening.moon.fraction).toBeGreaterThan(0.999)
  expect(opening.moon).toEqual(body(plain))
  expect(light(cloud.startUtcMs).clouds!.moon).toBeLessThan(0.01)
  expect(opening.clouds!.moon).toBeCloseTo(0.66, 2)
  expect(light(cloud.endUtcMs).clouds!.moon).toBeGreaterThan(0.99)
})

it('includes Venus just below and left of the crescent', () => {
  const shot = scene('crescent')
  const { planets, moon } = sampleAt(shot.site, shot.openingUtcMs)
  const venus = planets.find((p) => p.name === 'Venus')!
  expect(moon.fraction).toBeCloseTo(0.073, 3)
  expect(venus.altitudeDeg).toBeLessThan(moon.altitudeDeg)
  expect(venus.azimuthDeg).toBeLessThan(moon.azimuthDeg)
  expect(venus.azimuthDeg).toBeCloseTo(286.41, 1)
  expect(Math.abs(skyProjection(shot.view, venus, 320 / 844)!.x)).toBeLessThan(0.25)
})

it('contrasts the summer Sun crossing north with a high daylight Sun', () => {
  const shot = scene('midnight')
  const low = body(shot).altitudeDeg
  expect(low).toBeGreaterThan(3)
  expect(body(shot, shot.startUtcMs).altitudeDeg).toBeGreaterThan(low)
  expect(body(shot, shot.endUtcMs).altitudeDeg).toBeGreaterThan(low)
  expect(body(shot, shot.startUtcMs).azimuthDeg).toBeGreaterThan(340)
  expect(body(shot, shot.endUtcMs).azimuthDeg).toBeLessThan(20)
  expect(body(scene('daylight')).altitudeDeg).toBeGreaterThan(50)
})
