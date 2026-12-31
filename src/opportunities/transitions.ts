import { observeAt } from '../astronomy/observation'
import { wrapDegrees } from '../astronomy/frames'
import { afterLastUtcMs, firstUtcMs } from '../astronomy/time'
import type { ObserverSite } from '../astronomy/earth'
import type { ObservingConditions } from '../simulation/visibility/environment'
import type { Candidate, Opportunity } from './types'
import { hour, minute, type Span } from './calendar'
import { lightCandidates } from './light'
import { milkyWayCandidates } from './subjects'
import { sampleAt } from './sample'
import type { Opening } from './search'

type Sequence = Opening & Pick<Opportunity, 'playback'>
function transition(candidate: Candidate, start: number, end: number): Sequence {
  const length = (end - start) / 1000
  const speed = [60, 600, 3600].find((rate) => length / rate <= 45)!
  return {
    candidate,
    utcMs: start,
    startUtcMs: start,
    endUtcMs: end,
    playback: { endUtcMs: end, speed },
  }
}
function sun(site: ObserverSite, utcMs: number) {
  return observeAt({ site, epochUtcMs: utcMs }, 0).sun
}

// Keep the camera stationary. Only offer the accelerated sequence if
// morning overtakes the core while it is still high in the opening field.
function fade(
  site: ObserverSite,
  o: Opening,
  span: Span,
  source?: ObservingConditions,
): Sequence | undefined {
  const end = o.endUtcMs
  const last = sun(site, end)
  if (last.azimuthDeg >= 180 || last.altitudeDeg < -17) return
  for (let t = end + minute; t < Math.min(end + 2 * hour, span.endUtcMs); t += minute) {
    const s = sun(site, t)
    if (s.altitudeDeg < -10) continue
    const start = Math.max(o.startUtcMs, t - 90 * minute)
    if (t - start < 45 * minute) return
    const [subject] = milkyWayCandidates(sampleAt(site, start, source))
    if (!subject) return
    return transition(
      {
        ...subject,
        title: 'Milky Way before dawn',
        cue: 'Follow the dark lanes around the Galactic center as the sky brightens. Watch them fade before the brightest stars.',
      },
      start,
      t,
    )
  }
}

// Compare up to 25 clips from the shortlisted pass. At high latitudes many
// hours of twilight can include a nearly motionless first 90 minutes.
function lightSequence(
  site: ObserverSite,
  opening: Opening,
  source?: ObservingConditions,
): Sequence {
  const { candidate: c, startUtcMs: start, endUtcMs: end } = opening
  const moon = c.family === 'moonlight'
  const length = Math.min(end - start, (moon ? 45 : 90) * minute)
  const slack = end - start - length
  const steps = Math.min(24, Math.ceil(slack / (5 * minute)))
  let best: Sequence | undefined
  // Three degrees of lunar ascent (about six disks), or 2.5 mag of
  // directional twilight change (tenfold luminance) earn a Watch action.
  let strongest = moon ? 3 : 2.5
  for (let i = 0; length >= 10 * minute && i <= steps; i++) {
    const at = start + (steps ? Math.floor((slack * i) / (steps * minute)) * minute : 0)
    const a = sampleAt(site, at, source)
    const b = sampleAt(site, at + length, source)
    const first = lightCandidates(a, c.family).find((item) => item.key === c.key)
    if (!first || !lightCandidates(b, c.family).some((item) => item.key === c.key)) continue
    let change: number
    if (moon) change = b.moon.altitudeDeg - a.moon.altitudeDeg
    else {
      // Compare the same patch of sky in the stationary camera.
      const aim = { azimuthDeg: sun(site, at + length / 2).azimuthDeg, altitudeDeg: 7 }
      const sign = c.key === 'dawn' ? 1 : -1
      if (sign * (b.sky.sun.altitudeDeg - a.sky.sun.altitudeDeg) < 1) continue
      change = sign * (a.light.clearSample(aim).skyMag - b.light.clearSample(aim).skyMag)
    }
    if (change < strongest) continue
    strongest = change
    best = transition({ ...first, quality: c.quality }, at, at + length)
  }
  if (best) return best
  const cue = moon
    ? 'Look for the Moon low above the horizon.'
    : 'Look for the band of light above the horizon.'
  return { ...opening, candidate: { ...c, cue } }
}

export function withMotion(
  site: ObserverSite,
  opening: Opening,
  span: Span,
  source?: ObservingConditions,
): Sequence {
  const c = opening.candidate
  if (c.family === 'milky-way') return fade(site, opening, span, source) ?? opening
  if (c.family === 'twilight' || (c.family === 'moonlight' && c.key === 'rising'))
    return lightSequence(site, opening, source)
  return opening
}

function* solarExtremes(site: ObserverSite, span: Span) {
  if (Math.abs(site.latitudeDeg) < 65 || Math.abs(site.latitudeDeg) > 89) return
  const stride = span.endUtcMs - span.startUtcMs > 60 * 24 * hour ? 7 * 24 * hour : 24 * hour
  for (let day = span.startUtcMs; day < span.endUtcMs; day += stride) {
    let min = Infinity,
      max = -Infinity,
      low = day,
      high = day
    for (let at = day; at < Math.min(day + 24 * hour, span.endUtcMs); at += 30 * minute) {
      const h = sun(site, at).altitudeDeg
      if (h < min) {
        min = h
        low = at
      }
      if (h > max) {
        max = h
        high = at
      }
    }
    yield { min, max, low, high }
  }
}

function refineExtreme(site: ObserverSite, center: number, minimum: boolean) {
  let edge = center
  let altitude = sun(site, center).altitudeDeg
  for (let at = center - 30 * minute; at <= center + 30 * minute; at += 2 * minute) {
    if (at < firstUtcMs || at >= afterLastUtcMs) continue
    const h = sun(site, at).altitudeDeg
    if (minimum ? h < altitude : h > altitude) {
      edge = at
      altitude = h
    }
  }
  return { edge, altitude }
}

/** Fill the narrow gap between ordinary twilight and a confident midnight
 * Sun. The glow moves sideways even when solar elevation barely changes.
 * The cue makes no promise of a sunset or of darkness. */
export function lingeringTwilight(site: ObserverSite, span: Span): Sequence | undefined {
  for (const { min, max, low } of solarExtremes(site, span)) {
    if (min <= -2 || min >= 1 || max <= 0) continue
    const { edge, altitude } = refineExtreme(site, low, true)
    if (altitude <= -2 || altitude >= 0.5) continue
    const start = edge - 45 * minute
    const end = edge + 45 * minute
    if (start < span.startUtcMs || end >= span.endUtcMs) continue
    const a = sun(site, start)
    const b = sun(site, end)
    const arc = Math.abs(wrapDegrees(b.azimuthDeg - a.azimuthDeg + 180) - 180)
    if (Math.min(a.altitudeDeg, b.altitudeDeg) <= altitude || arc < 15) continue
    return transition(
      {
        family: 'twilight',
        key: 'midnight-glow',
        title: altitude < 0 ? 'Lingering twilight' : 'Midnight glow',
        cue: 'Follow the glow along the horizon as the Sun reaches its lowest point.',
        aim: { azimuthDeg: sun(site, edge).azimuthDeg, altitudeDeg: 14 },
        targets: [{ name: 'Twilight', altitudeDeg: 5, azimuthDeg: a.azimuthDeg }],
        quality: 0.64,
        fov: 60,
        metrics: { solarAltitudeDeg: a.altitudeDeg, solarExtremeDeg: altitude },
      },
      start,
      end,
    )
  }
}

/** Search around the two solstices or a single local night. A midnight
 * clock reading alone does not establish midnight Sun or polar night.
 * Refine the solar extrema and verify a complete surrounding solar cycle. */
export function polarOpenings(site: ObserverSite, span: Span): Sequence[] {
  const best = new Map<string, Sequence>()
  for (const { min, max, low, high } of solarExtremes(site, span)) {
    const summer = min > 0
    if (!summer && max >= 0) continue
    const { edge, altitude } = refineExtreme(site, summer ? low : high, summer)
    if (summer ? altitude < 0.5 : altitude > -0.5) continue
    const start = Math.max(span.startUtcMs, edge - 90 * minute),
      end = Math.min(span.endUtcMs - 1, edge + 90 * minute)
    if (
      end - start < 60 * minute ||
      edge - 12 * hour < firstUtcMs ||
      edge + 12 * hour >= afterLastUtcMs
    )
      continue
    let confirmed = true
    for (let at = edge - 12 * hour; at <= edge + 12 * hour; at += 30 * minute) {
      const h = sun(site, at).altitudeDeg
      if (summer ? h <= 0.4 : h >= -0.4) {
        confirmed = false
        break
      }
    }
    if (!confirmed) continue
    const a = sun(site, start),
      mid = sun(site, edge)
    const key = summer ? 'midnight-sun' : 'polar-night'
    const candidate: Candidate = {
      family: 'geography',
      key,
      title: summer ? 'Midnight Sun' : 'Polar night',
      cue: summer
        ? 'Watch the Sun dip toward the horizon and climb again without setting.'
        : 'Look toward the midday glow. The Sun stays below the horizon all day.',
      aim: { azimuthDeg: mid.azimuthDeg, altitudeDeg: Math.max(13, mid.altitudeDeg) },
      targets: [
        summer
          ? { name: 'Sun', ...a, radiusDeg: 0.28 }
          : { name: 'Polar twilight', altitudeDeg: 8, azimuthDeg: a.azimuthDeg },
      ],
      fov: 74,
      quality: 0.9 - 0.012 * Math.abs(mid.altitudeDeg - (summer ? 3 : -6)),
      metrics: { solarExtremeDeg: mid.altitudeDeg },
    }
    if ((best.get(key)?.candidate.quality ?? -1) < candidate.quality)
      best.set(key, transition(candidate, start, end))
  }
  return [...best.values()]
}
