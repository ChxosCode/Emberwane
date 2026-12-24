import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { airProfile, flashForAir } from '../../src/simulation/optics/profile'
import { direct, probe, groundLight } from '../../src/simulation/optics/transport'
import { defaultFlash } from '../../src/simulation/illumination/types'
import { defaultConditions } from '../../src/simulation/visibility/environment'
import { extinctionMag, transmission } from '../../src/simulation/visibility/atmosphere'
import { flights, site, observer } from '../../src/simulation/illumination/examples'
import { observerDraw } from '../../src/simulation/visibility/perception'
import {
  createSightings,
  assessSolution,
  environmentAtPeak,
  type Sighting,
} from '../../src/simulation/visibility/sightings'
import { geminidShower, perseidShower, type ShowerDefinition } from '../../src/simulation/showers'
import { perseidMorning } from '../../src/simulation/showers/perseidBench'

function report(
  name: string,
  flight: Pick<Sighting['flight'], 'peakMs' | 'entry'>,
  sighting: Omit<Sighting, 'flight'>,
  altitudeDeg: number,
) {
  console.log(name, {
    id: flight.entry.id,
    altitudeDeg,
    emission: new Date(flight.peakMs).toISOString(),
    received: new Date(sighting.receivedMs).toISOString(),
    bestContrast: new Date(sighting.bestMs).toISOString(),
    magnitude: sighting.receivedMag,
    referenceProbability: sighting.referenceProbability,
    draw: observerDraw(flight.entry, defaultConditions.observerSeed),
    seen: sighting.seen,
  })
}

// Compare every individual event. Never use a matching aggregate to
// excuse changes to a low, faint or briefly visible flight.
function paired(shower: ShowerDefinition, start: number, minimumMg: number) {
  assert.deepEqual(site, perseidMorning.site)
  let low = false,
    high = false
  let total = 0,
    visible = 0,
    expected = 0,
    seen = 0
  for (let seed = 837294; seed < 837310; seed++) {
    const before = createSightings(site, seed, undefined, shower)
    const after = createSightings(site, seed, undefined, shower)
    for (let i = 0; i < 15; i++) {
      const t = start + i * 60000
      const first = before(t, t + 60000, defaultConditions, minimumMg)
      const second = after(t, t + 60000, { ...defaultConditions, atmosphere: 2 }, minimumMg)
      assert.equal(first.length, second.length)
      for (let j = 0; j < first.length; j++) {
        const a = first[j]!,
          b = second[j]!
        assert.equal(a.flight.entry.id, b.flight.entry.id)
        assert.equal(a.flight.peakMs, b.flight.peakMs)
        assert.equal(a.flight.peakIntensity, b.flight.peakIntensity)
        assert.equal(a.receivedMs, b.receivedMs)
        assert.equal(a.bestMs, b.bestMs)
        assert.equal(a.referenceMs, b.referenceMs)
        assert.equal(a.receivedMag, b.receivedMag)
        assert.equal(a.probability, b.probability)
        assert.equal(a.inField, b.inField)
        assert.equal(a.referenceProbability, b.referenceProbability)
        assert.equal(a.seen, b.seen)
        if ((!low || !high) && a.receivedMag < 4) {
          const { altitudeDeg } = observer.measure(a.flight, a.receivedMs)
          if ((!low && altitudeDeg < 15) || (!high && altitudeDeg > 80)) {
            report(altitudeDeg < 15 ? 'Low path' : 'Near zenith', a.flight, a, altitudeDeg)
            if (altitudeDeg < 15) low = true
            else high = true
          }
        }
        total++
        if (Number.isFinite(a.receivedMag)) visible++
        expected += a.referenceProbability
        if (a.seen) seen++
      }
    }
  }
  assert(seen > 0 && visible > seen && low && high)
  console.log({
    shower: shower.id,
    total,
    aboveHorizon: visible,
    expected,
    seen,
    expectedHourly: expected / 4,
  })
}
// A wavelength check only. The published 552.5 nm point and fit are for
// Paranal. They cannot determine a local aerosol profile in another sky.
const aerosolFit = 0.013 * 0.5525 ** -1.38
const extinction = 0.129
const old = defaultFlash.aerosolShare * extinction
const updated = flashForAir(defaultFlash, airProfile(extinction, 2635)).aerosolShare * extinction
console.log('Paranal 552.5 nm · aerosol extinction estimate', { aerosolFit, old, updated })
assert(Math.abs(updated - aerosolFit) < Math.abs(old - aerosolFit))

// Flat incident spectrum with a rectangular 89 nm band centered on
// 550 nm (an approximation to the Johnson V equivalent width). Integrate
// molecular and aerosol slopes, treating ozone as grey across this test band.
// This is a sensitivity check, not synthetic photometry of a real meteor.
const air = airProfile(0.2, 0)
console.table(
  [90, 45, 34, 10, 5, 2, 1].map((altitude) => {
    const mu = Math.sin((altitude * Math.PI) / 180)
    const beam = direct(air, 0, mu)
    let total = 0
    for (let j = 0; j < 89; j++) {
      const ratio = (506 + j) / 550
      const column = direct(
        {
          ...air,
          molecularRGB: [0, air.molecularRGB[1] * ratio ** -4, 0],
          aerosolRGB: [0, air.aerosolRGB[1] * ratio ** -1.38, 0],
        },
        0,
        mu,
      )
      assert(Number.isFinite(column[1]))
      total += column[1]
    }
    return {
      altitude,
      adopted: transmission(extinctionMag(altitude, 0.2)),
      green: beam[1],
      band: total / 89,
    }
  }),
)
const rows = readFileSync('tools/optics/reference.csv', 'utf8').trim().split('\n').slice(1)
assert.equal(rows.length, 24)
const sine = (deg: number) => Math.sin((deg * Math.PI) / 180)
const cases = rows.flatMap((line, i) => {
  if (i % 3) return []
  const [s, e, z] = line.split(',').map(Number) as [number, number, number]
  const single = probe(air, sine(e), sine(s), (z * Math.PI) / 180)
  const fine = probe(air, sine(e), sine(s), (z * Math.PI) / 180, Infinity, 512)
  for (let j = 0; j < 3; j++)
    assert(Math.abs(single.added[j]! - fine.added[j]!) < 0.01 * fine.added[j]! + 1e-7)
  return [
    {
      sun: s,
      elevation: e,
      azimuth: z,
      single: single.added[1],
      allOrders: Number(rows[i + 1]!.split(',')[4]),
    },
  ]
})
console.table(cases)
console.log('Horizontal light at +15° · unit source, single scattering', groundLight(air, sine(15)))
const start = Date.UTC(2024, 11, 14, 8, 6)
for (const moonlight of [true, false]) {
  const settings = { ...defaultConditions, azimuthDeg: 265, moonlight }
  const score = (air: boolean) =>
    createSightings(site, 837294)(
      start,
      start + 10000,
      air ? { ...settings, atmosphere: 2 } : settings,
      0.2,
    ).find((x) => x.flight.entry.id === 'GEM.1.v1.837294.stream.2v8wx0.1.10.0')
  const before = score(false)
  assert(before)
  assert.deepEqual(score(true), before)
  assert.equal(before.seen, !moonlight)
  assert.equal((100 * before.referenceProbability).toFixed(2), moonlight ? '34.54' : '71.43')
  report(
    moonlight ? 'Moon on' : 'Moon off',
    before.flight,
    before,
    observer.measure(before.flight, before.receivedMs).altitudeDeg,
  )
}
const fireball = flights.combined
const original = assessSolution(
  fireball,
  observer,
  environmentAtPeak(fireball, site, defaultConditions),
)
const revised = environmentAtPeak(fireball, site, { ...defaultConditions, atmosphere: 2 })
assert.deepEqual(assessSolution(fireball, observer, revised), original)
assert.equal(flashForAir(defaultFlash, revised.air), defaultFlash)
report(
  'Fragmented fireball',
  fireball,
  original,
  observer.measureSolution(fireball, original.receivedMs)!.altitudeDeg,
)
paired(geminidShower, Date.UTC(2026, 11, 14, 8), 0.2)
paired(perseidShower, perseidMorning.start, perseidShower.defaults.minimumMg)
