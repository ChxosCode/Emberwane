import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { cloudFrame, cloudTransmission, densityAt } from '../../../src/simulation/clouds/field.ts'
import { defaultStructure } from '../../../src/simulation/clouds/morphology.ts'
import { placeRegion, weather, type Weather } from '../../../src/simulation/clouds/weather.ts'
import type { TestRay } from './probeClouds.ts'
import type { RayPoint } from './marchProbe.ts'

function direction(i: number, count: number) {
  const y = Math.pow(i / (count - 1), 2)
  const q = Math.sqrt(1 - y * y)
  return { x: q * Math.cos(i * 2.39996), y, z: q * Math.sin(i * 2.39996) }
}

// The study exposes isolated readbacks of field.glsl and traverse.glsl.
// Compare the former with the CPU field. Use identical fixed ray locations
// with and without empty-span skipping to isolate the conservative bounds
// from the adaptive marcher's redistribution of its sample budget.
export async function checkArtField(page: Page) {
  const points: RayPoint[] = Array.from({ length: 512 }, (_, i) => ({
    ...direction(i, 512),
    pixel: 4451 * i,
  }))
  const results = []
  for (const artistic of ['revived', 'evolved'] as const) {
    let samples = 0,
      rays = 0,
      maxDensityError = 0,
      maxBeamError = 0,
      skippedVsFixed = 0,
      skippedSpans = 0
    for (const [seed, time, coverage] of [
      [153, 8000, 37],
      [12, -59000, 59],
      [999999, 43200000, 24],
    ] as const) {
      const base = weather('fair', seed, 0, { radius: 6371.18 })
      let w: Weather = {
        ...base,
        artistic,
        morphology: {
          version: 1,
          generator: 'sculpted',
          low: { ...defaultStructure(), shear: 1 },
          high: defaultStructure(),
        },
        low: {
          ...base.low,
          coverage,
          base: 1.6,
          thickness: 0.85,
          scale: 2.9,
          speed: 12,
          depth: 5.2,
        },
      }
      if (seed === 12) {
        w = placeRegion(w, 'low', 'cloud', direction(51, 64), time - 10000)
        w = placeRegion(w, 'low', 'clearing', direction(50, 64), time)
      }
      const frame = cloudFrame(w, time)
      const spots: TestRay[] = Array.from({ length: 64 }, (_, i) => ({
        ...direction(i, 64),
        h: [0, 0.002, 0.025, 0.096, 0.21, 0.42, 0.65, 0.89][i % 8]!,
        distance: i % 5 === 1 ? 6 : 2000,
        deck: 0,
        east: i * 1.7 - 48,
        south: 7 * Math.sin(7 * i),
      }))
      const gpu = await page.evaluate(({ w, time, spots }) => window.probeClouds!(w, time, spots), {
        w,
        time,
        spots,
      })
      for (const [i, p] of spots.entries()) {
        const rho = densityAt(frame.low, p.east, p.south, p.h)
        const beam = cloudTransmission(frame, p, p.distance)
        maxDensityError = Math.max(maxDensityError, Math.abs(rho - gpu[i]!.density))
        maxBeamError = Math.max(maxBeamError, Math.abs(beam - gpu[i]!.beam))
        samples++
      }
      const [fixed, skip, combined] = await page.evaluate(
        ({ w, time, points }) => {
          const trial = {
            patternLeft: 'screen',
            hierarchy: true,
            spacingM: 350,
            maxSamples: 64,
          } as const
          return window.probeMarch!(w, time, points, [
            { ...trial, marchLeft: 'fixed' },
            { ...trial, marchLeft: 'skip' },
            { ...trial, marchLeft: 'combined' },
          ])
        },
        { w, time, points },
      )
      assert(fixed && skip && combined)
      const skipped: number[][] = [skip, combined]
      for (let i = 0; i < points.length; i++) {
        const start = i * 4,
          checks = start + points.length * 4
        const read = (bytes: number[]) => bytes[start]! * 256 + bytes[start + 1]!
        skippedVsFixed = Math.max(skippedVsFixed, Math.abs(read(fixed) - read(skip)) / 65535)
        skippedSpans += skip[checks]!
        for (const trial of skipped) {
          assert.equal(trial[checks + 3], 255, 'Missing march readback')
          assert.equal(trial[checks + 1], 0, 'Skipped a nonempty interval')
        }
        assert(combined[start + 2]! <= 64, 'Exceeded Combined ray budget')
        rays++
      }
    }
    assert(
      maxDensityError <= 0.01 && maxBeamError <= 0.01,
      `${artistic} field mismatch: ${maxDensityError}, ${maxBeamError}`,
    )
    assert(
      skippedSpans > 0 && skippedVsFixed <= 1 / 65535,
      `${artistic} skipped spans: ${skippedSpans}, transmission error ${skippedVsFixed}`,
    )
    results.push({
      artistic,
      samples,
      maxDensityError,
      maxBeamError,
      rays,
      skippedSpans,
      skippedVsFixed,
    })
  }
  return results
}
