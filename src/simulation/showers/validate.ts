import { WGS84 } from '../../astronomy/earth'
import { ENTRY_KM } from '../arrivals/geometry'
import { meanStream, SPEED_SIGMA_LIMIT } from '../arrivals/kinematics'
import type { resolvePopulations } from '../arrivals/profile'
import { structureLabels } from '../fragmentation/settings'
import { materialProfiles } from '../materials'
import { emissionProfiles } from '../emission'
import { compositionProfiles } from '../composition/profiles'
import type { EmpiricalCalibration, ShowerDefinition } from './types'

const models = ['empirical', 'classical', 'thermal'] as const
type Streams = ReturnType<typeof resolvePopulations>

function requireValid(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new RangeError(reason)
}

function validateCalibration(c: EmpiricalCalibration) {
  const {
    minHeightKm: low,
    maxHeightKm: high,
    minBeginKm,
    anchors,
    anchorScatter,
    onsetRolloffKm,
  } = c
  const a = WGS84.equatorialRadiusKm
  const tangent = (height: number) =>
    Math.sqrt((a + (height * a) / WGS84.polarRadiusKm) ** 2 - (a + low) ** 2)
  requireValid(
    low >= 0 &&
      minBeginKm >= low + 2 &&
      high >= minBeginKm &&
      high < ENTRY_KM &&
      Number.isFinite(c.maxFlightKm) &&
      c.maxFlightKm >= tangent(ENTRY_KM) + tangent(high),
    'Invalid empirical height or unsafe flight search bound',
  )
  requireValid(
    [c.magnitudeSigma, c.magnitudeIntercept, c.speedCoefficient, c.massCoefficient].every(
      Number.isFinite,
    ) &&
      c.massCoefficient > 0 &&
      c.magnitudeSigma >= 0,
    'Invalid empirical magnitude model',
  )
  requireValid(
    [c.beginSlopeKm, c.endSlopeKm, c.beginSigmaKm, c.peakSlope, c.peakSigma].every(
      Number.isFinite,
    ) &&
      c.beginSigmaKm >= 0 &&
      c.peakSigma >= 0 &&
      Math.abs(c.endCorrelation) <= 1 &&
      c.minAngleDeg > 0 &&
      c.slantReferenceDeg >= c.minAngleDeg &&
      c.slantReferenceDeg <= 90,
    'Invalid empirical slant or scatter parameters',
  )
  requireValid(anchors.length >= 2, 'Empirical calibration needs at least two anchors')
  if (onsetRolloffKm !== undefined) {
    requireValid(
      Number.isFinite(onsetRolloffKm) && onsetRolloffKm > 0 && onsetRolloffKm <= high - minBeginKm,
      'Invalid empirical onset rolloff',
    )
  }
  if (anchorScatter !== undefined) {
    requireValid(
      Array.isArray(anchorScatter) &&
        anchorScatter.length === anchors.length &&
        Array.from(anchorScatter).every(
          (row) =>
            Array.isArray(row) &&
            row.length === 3 &&
            row.every(Number.isFinite) &&
            row[0] >= 0 &&
            row[1] >= 0 &&
            Math.abs(row[2]) <= 1,
        ),
      'Invalid empirical anchor scatter',
    )
  }
  let last = -Infinity
  for (const row of anchors) {
    const [mag, begin, end, peak, scatter] = row
    requireValid(
      row.length === 5 &&
        row.every(Number.isFinite) &&
        mag > last &&
        begin >= minBeginKm &&
        begin <= high &&
        end >= low &&
        end < begin &&
        peak > 0 &&
        peak < 1 &&
        scatter >= 0,
      'Invalid empirical magnitude or height anchor',
    )
    last = mag
  }
}

// Drift is linear between knots except at the wrapped ±180° boundary.
// Include both one-sided extrema and a full ten-second block of lead-in.
function speedBounds({ profile, motion }: Streams[number]) {
  let min = Infinity,
    max = -Infinity
  const sample = (angle: number) => {
    const { geocentricKmS: v } = meanStream(motion, angle)
    min = Math.min(min, v)
    max = Math.max(max, v)
  }
  for (let i = 1; i < profile.nodes.length; i++) {
    const [start, first] = profile.nodes[i - 1]!,
      [end, last] = profile.nodes[i]!
    if (!first && !last) continue
    const lo = start - 0.00013
    sample(lo)
    sample(end)
    const wrap = motion.referenceLongitudeDeg + 180
    const next = wrap + 360 * Math.ceil((lo - wrap) / 360)
    if (next <= end) {
      sample(next - 1e-8)
      sample(next)
    }
  }
  const margin = motion.speedSigmaKmS * SPEED_SIGMA_LIMIT
  return [min - margin, max + margin] as const
}

export function validateDefinition(s: ShowerDefinition, streams: Streams) {
  requireValid(
    Number.isSafeInteger(s.calibrationVersion) && s.calibrationVersion > 0,
    'Invalid calibration version',
  )
  requireValid(
    s.name?.trim() &&
      s.singular?.trim() &&
      s.source?.label?.trim() &&
      s.source.limitations?.trim() &&
      s.source.references?.length &&
      s.source.references.every((ref) => ref.trim()),
    'Missing shower name or scientific provenance',
  )
  requireValid(
    s.classification === 'annual' || s.classification === 'synthetic',
    'Unknown shower classification',
  )
  requireValid(
    s.nominalZhr === undefined || (Number.isFinite(s.nominalZhr) && s.nominalZhr >= 0),
    'Invalid nominal ZHR',
  )
  const primary = s.populations.find((p) => p.id === s.primaryPopulationId)
  requireValid(primary, 'Unknown primary population')
  const { calendar, stars, constellation, streamLabel, calendarLabel } = s.guide
  requireValid(
    constellation?.trim() &&
      streamLabel?.trim() &&
      calendarLabel?.trim() &&
      new Set(stars).size === stars.length &&
      stars.every((n) => Number.isSafeInteger(n) && n > 0),
    'Invalid shower navigation landmarks',
  )
  if (calendar) {
    requireValid(
      calendar.length >= 2 &&
        calendar.at(-1)![0] - calendar[0]![0] <= 360 &&
        calendar.every(
          ([x, ra, dec], i) =>
            [x, ra, dec].every(Number.isFinite) &&
            Math.abs(dec) <= 90 &&
            (!i || x > calendar[i - 1]![0]),
        ),
      'Invalid calendar radiant samples',
    )
  }
  const maxMg = Math.max(...streams.map((p) => p.mass.maxMg))
  requireValid(
    s.massThresholds.includes(s.defaults.minimumMg) &&
      s.massThresholds.every((m, i) => m > 0 && m < maxMg && (!i || m > s.massThresholds[i - 1]!)),
    'Invalid mass thresholds or default minimum mass',
  )
  requireValid(models.includes(s.defaults.model), 'Invalid default sky model')
  for (const stream of streams) {
    const p = s.populations.find((p) => p.id === stream.id)!
    const d = { ...s.defaults, ...p.defaults }
    requireValid(
      Object.hasOwn(materialProfiles, d.profile) &&
        Object.hasOwn(structureLabels, d.structure) &&
        Object.hasOwn(emissionProfiles, d.emission) &&
        Object.hasOwn(compositionProfiles, d.composition),
      'Invalid material, breakup, emission or composition default for ' + p.id,
    )
    const [minSpeed, maxSpeed] = speedBounds(stream)
    // The guide follows the primary mean even while only a secondary
    // stream is active. That fit must cover the union of active seasons.
    if (stream.id !== primary.id) speedBounds({ ...stream, motion: primary.motion })
    requireValid(
      Number.isFinite(minSpeed) && Number.isFinite(maxSpeed),
      'No active interval for ' + p.id,
    )
    const support = { ...s.models, ...p.models }
    requireValid(support[s.defaults.model], 'Unsupported default sky model for ' + p.id)
    for (const model of models) {
      const spec = support[model]
      if (spec === null) continue
      requireValid(
        spec &&
          spec.description?.trim() &&
          ['observational', 'experimental', 'synthetic'].includes(spec.confidence),
        'Missing model support declaration for ' + model,
      )
      const [m0, m1] = spec.massMg,
        [v0, v1] = spec.geocentricKmS
      requireValid(
        [m0, m1, v0, v1].every(Number.isFinite) &&
          m0 > 0 &&
          v0 > 0 &&
          m0 <= p.mass.minMg &&
          m1 >= p.mass.maxMg &&
          minSpeed >= v0 &&
          maxSpeed <= v1,
        'Population ' + p.id + ' exceeds ' + model + ' calibration range',
      )
    }
    if (support.empirical) validateCalibration(support.empirical)
  }
}
