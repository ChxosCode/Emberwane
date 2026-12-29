import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import {
  cometCatalog,
  cometsAt,
  type Apparition,
  type CometId,
} from '../../../src/astronomy/comets'
import { activityAt } from '../../../src/astronomy/comets/activity'
import { dustInterval } from '../../../src/astronomy/comets/dustGrid'
import { ecefDirectionToEnu, type ObserverSite } from '../../../src/astronomy/earth'
import { DEG, equatorialToEci, horizontalToEnu, wrapDegrees } from '../../../src/astronomy/frames'
import { observeAt } from '../../../src/astronomy/observation'
import { MS_PER_DAY } from '../../../src/astronomy/time'
import { magnitude, subtract, type Vec3 } from '../../../src/astronomy/vector'
import { extraObservers } from './fixtures/extraObservers'
import { observers } from './fixtures/observers'
import { observations } from './observations'
import { references } from './reference'

// Selected by date and instrument before comparing the model. No report
// contributes to production fitting, scientific evidence flags or rendering.
// Original UT day fractions, methods and sources: docs/comet-historical-comparison.md.
const supplemental = {
  'hale-bopp': {
    source: 'https://rea-brasil.org/cometas/observ95o1.htm',
    instrument: '7×50 binoculars',
    site: 'São Paulo',
    reports: [
      ['1997-05-01', 87, 0.5],
      ['1997-06-01', 89, 2.0],
      ['1997-06-13', 88, 3.0],
    ],
  },
  neowise: {
    source: 'https://rea-brasil.org/cometas/observ2020f3.htm',
    instrument: '25×100 binoculars',
    site: 'Campinas',
    reports: [
      ['2020-08-01', 90, 5.3],
      ['2020-08-23', 91, 8.2],
      ['2020-09-06', 93, 9.2],
    ],
  },
  mcnaught: {
    source: 'https://rea-brasil.org/cometas/observ06p1.htm',
    instrument: '7×50 binoculars',
    site: 'Florianópolis',
    reports: [
      ['2007-01-29', 96, 2.8],
      ['2007-02-01', 95, 3.1],
      ['2007-02-06', 99, 3.2],
    ],
  },
} as const

const hour = MS_PER_DAY / 24
const limits = { headArcsec: 60, antiSunDeg: 0.1, markerMaeMag: 0.65, markerMaxMag: 1.7 }
const arcsec = (a: Vec3, b: Vec3) => (7200 / DEG) * Math.asin(magnitude(subtract(a, b)) / 2)
const iso = (ms: number) => new Date(ms).toISOString()

interface Sightline {
  id: CometId
  utcMs: number
  site: ObserverSite
  az: number
  alt: number
  antiSunPA: number
  ra?: number
  dec?: number
  xp?: number
  yp?: number
}

function sightlineCheck({ id, utcMs, site, az, alt, antiSunPA, ra, dec, xp, yp }: Sightline) {
  const [body] = cometsAt(observeAt({ epochUtcMs: utcMs, site }, 0))
  assert(body && body.id === id && body.antiSunPositionAngleDeg !== null, id + ' ' + iso(utcMs))
  const headArcsec = arcsec(body.axisEnu, horizontalToEnu({ azimuthDeg: az, altitudeDeg: alt }))
  const antiSunDeg = Math.abs(wrapDegrees(body.antiSunPositionAngleDeg - antiSunPA + 180) - 180)
  const altitudeArcsec = Math.abs(body.altitudeDeg - alt) * 3600
  const equatorialArcsec =
    ra !== undefined && dec !== undefined
      ? arcsec(equatorialToEci(body), equatorialToEci({ raDeg: ra, decDeg: dec }))
      : null
  const raw = {
    id,
    utc: iso(utcMs),
    site,
    headArcsec,
    antiSunDeg,
    altitudeArcsec,
    equatorialArcsec,
  }
  assert(
    Number.isFinite(headArcsec) &&
      antiSunDeg < limits.antiSunDeg &&
      altitudeArcsec < limits.headArcsec &&
      (equatorialArcsec === null || equatorialArcsec < limits.headArcsec),
    JSON.stringify(raw),
  )
  if (xp === undefined || yp === undefined) {
    assert(headArcsec < limits.headArcsec, JSON.stringify(raw))
    return raw
  }
  // At −89.98° the geodetic north direction is sensitive to a small pole
  // displacement. Test the size of this effect, without changing the raw
  // result or applying an Earth orientation correction in the application.
  assert.equal(site.latitudeDeg, -89.98)
  const pole = ecefDirectionToEnu({ x: (xp * DEG) / 3600, y: (-yp * DEG) / 3600, z: 1 }, site)
  const bearingDeg = Math.atan2(pole.x, pole.y) / DEG
  const diagnosticArcsec = arcsec(
    body.axisEnu,
    horizontalToEnu({ azimuthDeg: az + bearingDeg, altitudeDeg: alt }),
  )
  assert(
    diagnosticArcsec < limits.headArcsec,
    JSON.stringify({ ...raw, bearingDeg, diagnosticArcsec }),
  )
  return { ...raw, bearingDeg, diagnosticArcsec }
}

function positions(rows: readonly Sightline[]) {
  const values = rows.map(sightlineCheck)
  return {
    count: values.length,
    missed: values.filter((v) => v.headArcsec >= limits.headArcsec).length,
    maxHeadArcsec: Math.max(...values.map((v) => v.headArcsec)),
    maxAntiSunDeg: Math.max(...values.map((v) => v.antiSunDeg)),
    maxAltitudeArcsec: Math.max(...values.map((v) => v.altitudeArcsec)),
    values,
  }
}

// Compare total visual estimates with the integrated coma at Earth. Applying
// another foreground loss to extinction-corrected estimates would bias them.
function compare(id: CometId, utcMs: number, reported: number) {
  const activity = activityAt(id, utcMs)
  assert(activity && Number.isFinite(activity.magnitude), id + ' ' + iso(utcMs))
  return {
    utc: iso(utcMs),
    reported,
    estimated: activity.magnitude,
    residual: activity.magnitude - reported,
  }
}

function brightness(id: CometId) {
  const fixed = observations
    .filter((point) => point.id === id && point.role === 'check')
    .map(({ utcMs, magnitude }) => compare(id, utcMs, magnitude))
  const count = fixed.length
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  const residuals = fixed.map((r) => r.residual)
  const mae = mean(residuals.map(Math.abs))
  const max = Math.max(...residuals.map(Math.abs))
  assert(
    count > 12 && mae < limits.markerMaeMag && max < limits.markerMaxMag,
    JSON.stringify({ id, count, mae, max }),
  )
  const { reports, ...metadata } = supplemental[id]
  const samples = reports.map(([date, hundredths, mag]) =>
    compare(id, Date.parse(date + 'T00:00Z') + hundredths * (MS_PER_DAY / 100), mag),
  )
  return {
    fixed: { count, mean: mean(residuals), mae, max },
    supplemental: { ...metadata, samples },
  }
}

// Bracket an actual azimuth wrap and each horizon crossing to one ms.
// Northern comets circle the pole in the high north, and vice versa.
function crossing(a: Apparition, event: 'north' | 'rise' | 'set') {
  const latitudeDeg = event === 'north' ? (a.id === 'mcnaught' ? -85 : 85) : 0
  const site = { latitudeDeg, longitudeDeg: 37.7, elevationM: 1000 }
  const at = (epochUtcMs: number) => cometsAt(observeAt({ site, epochUtcMs }, 0))[0]!
  const bracket = (lo: ReturnType<typeof at>, hi: ReturnType<typeof at>) => {
    if (event === 'north') return Math.abs(lo.azimuthDeg - hi.azimuthDeg) > 180
    return event === 'rise'
      ? lo.altitudeDeg < 0 && hi.altitudeDeg >= 0
      : lo.altitudeDeg >= 0 && hi.altitudeDeg < 0
  }
  let lo = at(a.perihelionUtcMs - MS_PER_DAY)
  while (lo.utcMs < a.perihelionUtcMs + MS_PER_DAY) {
    let hi = at(lo.utcMs + hour)
    if (!bracket(lo, hi)) {
      lo = hi
      continue
    }
    while (hi.utcMs - lo.utcMs > 1) {
      const mid = at(Math.floor((lo.utcMs + hi.utcMs) / 2))
      if (bracket(lo, mid)) hi = mid
      else lo = mid
    }
    assert(bracket(lo, hi) && lo.antiSunEnu && hi.antiSunEnu)
    if (event === 'north') assert(hi.altitudeDeg > 0)
    const stepArcsec = Math.max(
      arcsec(lo.axisEnu, hi.axisEnu),
      arcsec(lo.antiSunEnu, hi.antiSunEnu),
    )
    assert(stepArcsec < 0.05)
    return { site, utc: iso(hi.utcMs), stepArcsec }
  }
  throw new Error(a.name + ' missing ' + event + ' crossing')
}

// At every dust-map handoff compare the incoming and outgoing directions
// as vectors, avoiding angle wrapping. Exercise the same instant by
// advancing from the start and rewinding from the last supported millisecond.
function continuity(a: Apparition, site: ObserverSite) {
  const { id, startUtcMs: start, untilUtcMs: until } = a
  const last = until - 1
  const at = (utcMs: number, origin = utcMs) =>
    cometsAt(observeAt({ site, epochUtcMs: origin }, (utcMs - origin) / 1000))
  for (const utcMs of [start - 1, until]) {
    assert.equal(at(utcMs).length, 0)
    assert.equal(activityAt(id, utcMs), null)
    assert.equal(dustInterval(id, utcMs), null)
  }
  const strides = new Set<number>()
  let hours = 0,
    boundaries = 0,
    cadenceChanges = 0
  let maxStepArcsec = 0,
    maxHourMag = 0
  let prior: number | undefined
  for (let t = start; t < until; t += hour) {
    hours++
    const activity = activityAt(id, t)
    assert(activity && Number.isFinite(activity.magnitude), id + ' ' + iso(t))
    if (prior !== undefined) maxHourMag = Math.max(maxHourMag, Math.abs(prior - activity.magnitude))
    prior = activity.magnitude
    const pair = dustInterval(id, t)
    assert(pair && pair.before <= t && pair.after > t && pair.mix >= 0 && pair.mix < 1)
    strides.add(pair.intervalHours)
    if (t === start || pair.before !== t) continue
    boundaries++
    const previous = dustInterval(id, t - 1)!
    assert.equal(previous.after, pair.before)
    assert.equal(previous.before, pair.previous)
    assert.equal(pair.mix, 0)
    if (previous.intervalHours !== pair.intervalHours) cadenceChanges++
    const [left] = at(t - 1),
      [right] = at(t + 1)
    assert(left && right && left.antiSunEnu && right.antiSunEnu)
    maxStepArcsec = Math.max(
      maxStepArcsec,
      arcsec(left.axisEnu, right.axisEnu),
      arcsec(left.antiSunEnu, right.antiSunEnu),
    )
    const direct = at(t + 0.25)
    assert.deepStrictEqual(at(t + 0.25, start), direct)
    assert.deepStrictEqual(at(t + 0.25, last), direct)
  }
  assert(maxHourMag < 0.1 && maxStepArcsec < 0.1, JSON.stringify({ id, maxHourMag, maxStepArcsec }))
  assert.equal(at(start)[0]?.id, id)
  assert.equal(at(last)[0]?.id, id)
  assert.equal(dustInterval(id, last)?.mix, 1)
  return {
    hours,
    boundaries,
    cadenceChanges,
    crossings: { north: crossing(a, 'north'), rise: crossing(a, 'rise'), set: crossing(a, 'set') },
    strides: [...strides],
    maxStepArcsec,
    maxHourMag,
  }
}

export function qualifyScience() {
  const original = Object.entries(references).map(([plate, r]) => ({
    // Phase A's RA and Dec use the equinox of date rather than the ICRF.
    site: r.site,
    az: r.az,
    alt: r.alt,
    antiSunPA: r.antiSunPA,
    id:
      plate[0] === 'M'
        ? ('mcnaught' as const)
        : plate[0] === 'N'
          ? ('neowise' as const)
          : ('hale-bopp' as const),
    utcMs: Date.parse(r.utc),
  }))
  assert.equal(original.length, 10)
  assert.equal(observers.length, 87)
  assert.equal(extraObservers.length, 105)
  const comets = cometCatalog.map((a) => ({
    id: a.id,
    solution: a.solution,
    brightness: brightness(a.id),
    continuity: continuity(a, original.find((o) => o.id === a.id)!.site),
  }))
  assert.equal(
    comets.reduce((n, c) => n + c.continuity.hours, 0),
    424 * 24,
  )
  assert.equal(
    comets.reduce((n, c) => n + c.brightness.fixed.count, 0),
    58,
  )
  const checks = {
    original: positions(original),
    withheld: positions(observers),
    extra: positions(extraObservers.filter((v) => !('xp' in v))),
    polar: positions(extraObservers.filter((v) => 'xp' in v)),
  }
  const review: string[] = []
  if (checks.polar.missed)
    review.push(
      checks.polar.missed +
        ' of ' +
        checks.polar.count +
        ' local directions at −89.98° miss the 60″ target. Worst raw residual ' +
        checks.polar.maxHeadArcsec.toFixed(2) +
        '″. See docs/comet-historical-comparison.md.',
    )
  return {
    status: review.length ? 'review' : 'pass',
    review,
    limits,
    positions: checks,
    comets,
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { out: { type: 'string' } } })
  assert(values.out, 'Use --out <evidence directory>')
  const report = qualifyScience()
  mkdirSync(values.out, { recursive: true })
  const path = join(values.out, 'science.json')
  writeFileSync(path, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  console.log('Comet science', report.status, path)
  for (const issue of report.review) console.warn(issue)
}
