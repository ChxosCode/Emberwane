import { expect, it } from 'vitest'
import { lagStudy } from './lag'
import { scenes } from './scenes'

it('anchors each close-up at the active leader and conserves light under tracking', () => {
  const study = lagStudy()
  const split = study.rows[0]!
  const erosion = study.rows[1]!
  expect(study.transferMs - study.entryUtcMs).toBe(1150)
  expect(study.fragmentCount).toBe(8)
  // One weighted group owns the eight coincident fragments. The exposure
  // still spans the transfer, so the 16 ms flux differs from peak flux.
  expect(split.utcMs - study.transferMs).toBeCloseTo(0.932, 3)
  expect(split.activeGroups).toBe(1)
  expect(split.separationM).toBe(0)
  expect(erosion.activeGroups).toBe(6)
  expect(erosion.separationM).toBeCloseTo(233.711, 3)

  for (const [row, azimuth, altitude, power, angularSpeed, flux] of [
    [split, 349.283235, 43.570224, 2915.224, 14.223, 0.724954],
    [erosion, 349.123039, 45.427628, 767.249, 13.722, 0.37261],
  ] as const) {
    expect(row.view.azimuth).toBeCloseTo(azimuth, 5)
    expect(row.view.altitude).toBeCloseTo(altitude, 5)
    expect(row.view.fov).toBe(1)
    expect(row.opticalW).toBeCloseTo(power, 3)
    expect(row.angularDegS).toBeCloseTo(angularSpeed, 3)
    expect(row.flux.video).toBeCloseTo(flux, 5)
    expect(row.flux.tracked).toBe(row.flux.video)
  }
})

it('separates physical lag from exposure and synthetic wake on the V09 entry', () => {
  const study = lagStudy()
  expect(study.entryId).toBe(scenes.find((scene) => scene.id === 'V09')!.entry)
  expect(study.entryUtcMs).toBe(Date.parse('2026-12-14T08:01:26.533Z'))
  const split = study.rows.find((row) => row.scene === 'split')!
  const erosion = study.rows.find((row) => row.scene === 'erosion')!
  expect(split.utcMs - study.entryUtcMs).toBeCloseTo(1150.932, 2)
  expect(erosion.utcMs - study.entryUtcMs).toBe(1018)

  // These similar 16 ms streaks have very different instantaneous profiles.
  expect(split.video).toBeCloseTo(12.545, 2)
  expect(erosion.video).toBeCloseTo(12.54, 2)
  expect(split.instant).toBeCloseTo(0, 7)
  expect(split.tracked).toBeCloseTo(0, 7)
  expect(erosion.instant).toBeCloseTo(3.09, 2)
  expect(erosion.tracked).toBeCloseTo(3.236, 2)
  // Removing only the synthetic wake still leaves the tapered 50 ms sweep.
  expect(split.noWake).toBeCloseTo(31.997, 2)
  expect(erosion.noWake).toBeCloseTo(32.6, 2)
  expect(split.observation).toBeCloseTo(34.744, 2)
  expect(erosion.observation).toBeCloseTo(39.1, 2)
  expect(study).toEqual(lagStudy())
})
