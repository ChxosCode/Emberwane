// Offline observational comparison, excluded from the viewer and sky workers.
import { ecefToGeodetic, geodeticToEcef, rayEllipsoidInterval, WGS84 } from '../../astronomy/earth'
import { ecefToEci, ephemerisAt } from '../../astronomy/ephemeris'
import { DEG, equatorialToEci } from '../../astronomy/frames'
import { julianDateUtc } from '../../astronomy/time'
import { add, dot, magnitude, subtract } from '../../astronomy/vector'
import { ENTRY_KM, type Entry } from '../arrivals'
import { elements, type CompositionModel, type Inventory } from '../composition'
import { scale } from '../physics/path'
import { componentSolution, previousUtc } from '../solutions'

type EndPoint = readonly [latitudeDeg: number, longitudeDeg: number, heightKm: number]
export interface TrainMeteor {
  readonly id: string
  readonly startUtc: string
  readonly jd: number
  readonly vInit: number
  readonly massMg: number
  readonly peakKm: number
  readonly peakMag: number
  readonly ra: number
  readonly dec: number
  readonly vGeo: number
  readonly begin: EndPoint
  readonly end: EndPoint
}
export interface TrainPair {
  readonly parent: TrainMeteor
  readonly control: TrainMeteor
  readonly event: string
  readonly topKm: number
  readonly topErrorKm: number
  readonly bottomKm: number
  readonly bottomErrorKm: number
  readonly lowerMin: number
  readonly upperMin: number
  readonly obscured: boolean
}

const position = ([latitudeDeg, longitudeDeg, h]: EndPoint) =>
  geodeticToEcef({ latitudeDeg, longitudeDeg, elevationM: 1000 * h })

/** Retain the published fractional time until rounding the reconstructed
 * shell crossing. The WiPT2 frame timestamp belongs to a different clock. */
export function beginningMs(row: TrainMeteor) {
  const date = row.startUtc
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(date))
    throw new RangeError('Expected six fractional UTC digits')
  const t = Date.parse(date.slice(0, 19) + 'Z') + Number(date.slice(19, -1)) * 1000
  if (!(Math.abs(julianDateUtc(t) - row.jd) * 86400000 < 1))
    throw new RangeError('WiPT2 UTC and JD disagree')
  return t
}

/** WiPT2 records the Unix timestamp at completion of an approximately 1.5 s
 * readout. Average a synthetic signal over just the preceding 5 s exposure.
 * The archive reports seconds. Here the timestamp and callback use UTC ms. */
export function exposureMean(frameStampMs: number, signal: (utcMs: number) => number, steps = 100) {
  if (!Number.isSafeInteger(steps) || steps <= 0) throw new RangeError('Expected whole samples')
  const start = frameStampMs - 6500
  let sum = 0
  for (let i = 0; i < steps; i++) sum += signal(start + ((i + 0.5) * 5000) / steps)
  return sum / steps
}

/** Approximate inbound state. Extrapolate the reported WGS84 chord back to
 * Emberwane's 120 km shell at the reported ground-fixed initial speed. */
export function toTrainEntry(row: TrainMeteor): Entry {
  const start = position(row.begin)
  const chord = subtract(position(row.end), start)
  const direction = scale(chord, 1 / magnitude(chord))
  const backward = scale(direction, -1)
  const back = rayEllipsoidInterval(start, backward, ENTRY_KM)?.farKm
  if (!back || row.end[2] >= row.begin[2]) throw new RangeError('Expected a descending trajectory')
  const p = add(start, scale(backward, back))
  const utcMs = Math.round(beginningMs(row) - (back * 1000) / row.vInit)
  const velocity = scale(direction, row.vInit)
  // Fill inertial metadata using the arrival generator's co-rotation convention.
  const omega = 7.292115e-5
  const vEci = ecefToEci(
    add(velocity, { x: -omega * p.y, y: omega * p.x, z: 0 }),
    ephemerisAt(utcMs),
  )
  const flatten = (WGS84.equatorialRadiusKm + ENTRY_KM) / (WGS84.polarRadiusKm + ENTRY_KM)
  const normal = { x: p.x, y: p.y, z: p.z * flatten ** 2 }
  const incidence = -dot(direction, normal) / magnitude(normal)
  return {
    id: row.id,
    showerId: 'GEM',
    showerVersion: 1,
    utcMs,
    massMg: row.massMg,
    populationId: 'WiPT2-GEM',
    positionEcefKm: p,
    ...ecefToGeodetic(p),
    velocityEcefKmS: velocity,
    relativeKmS: row.vInit,
    velocityEciKmS: vEci,
    entryKmS: magnitude(vEci),
    geocentricKmS: row.vGeo,
    entryAngleDeg: Math.asin(Math.min(1, incidence)) / DEG,
    radiantEci: equatorialToEci({ raDeg: row.ra, decDeg: row.dec }),
    // Input is already an individual entry. There is no upstream population draw.
    offsetDeg: 0,
    flightFromPlaneS: 0,
  }
}

/** Independent check of spatial resampling on the descending study cases.
 * Locate the two altitude crossings in each diagnostic track. No deposited
 * buffers, atmospheric weights, train emission or optical signal are used. */
export function vaporInLayer(c: CompositionModel, lowKm: number, highKm: number): Inventory {
  if (!(highKm > lowKm)) throw new RangeError('Expected a positive layer thickness')
  const sum = { sodium: 0, magnesium: 0, iron: 0, other: 0 }
  for (const b of c.branches) {
    if (b.endMs === b.startMs) continue
    const flight = c.solution.system ? componentSolution(c.solution, b.id)! : c.solution
    const height = (time: number) =>
      ecefToGeodetic(flight.sampleMotion(time)!.position).elevationM / 1000
    const end = flight.sampleMotion(b.endMs) ? b.endMs : previousUtc(b.endMs)
    const upper = height(b.startMs)
    const lower = height(end)
    if (lower > upper) throw new RangeError('Layer check only supports descending tracks')
    if (upper <= lowKm || lower >= highKm) continue
    function remaining(h: number) {
      if (h >= upper) return b.initialMg
      if (h <= lower) return b.terminalMg
      let a = b.startMs,
        z = end
      for (let i = 0; i < 52; i++) {
        const t = (a + z) / 2
        if (t === a || t === z) break
        if (height(t) > h) a = t
        else z = t
      }
      return b.sample(z)!.solidMg
    }
    const top = remaining(highKm),
      bottom = remaining(lowKm)
    for (const metal of elements) sum[metal] += top[metal] - bottom[metal]
  }
  return sum
}
