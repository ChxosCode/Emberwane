import { observeAt } from '../astronomy/observation'
import { afterLastUtcMs, firstUtcMs } from '../astronomy/time'
import type { ObserverSite } from '../astronomy/earth'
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
function fade(site: ObserverSite, o: Opening, span: Span): Sequence | undefined {
  const end = o.endUtcMs
  const last = sun(site, end)
  if (last.azimuthDeg >= 180 || last.altitudeDeg < -17) return
  for (let t = end + minute; t < Math.min(end + 2 * hour, span.endUtcMs); t += minute) {
    const s = sun(site, t)
    if (s.altitudeDeg < -10) continue
    const start = Math.max(o.startUtcMs, t - 90 * minute)
    if (t - start < 45 * minute) return
    const [subject] = milkyWayCandidates(sampleAt(site, start))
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

export function withMotion(site: ObserverSite, opening: Opening, span: Span): Sequence {
  const { candidate: c, startUtcMs: start, endUtcMs: end } = opening
  if (c.family === 'milky-way') return fade(site, opening, span) ?? opening
  if (c.family === 'twilight' || (c.family === 'moonlight' && c.key === 'rising')) {
    const first = lightCandidates(sampleAt(site, start), c.family).find((x) => x.key === c.key)
    if (!first || end - start < 10 * minute) return opening
    const last = sampleAt(site, end)
    if (c.family === 'moonlight' && last.moon.altitudeDeg - first.targets[0]!.altitudeDeg < 4)
      return opening
    if (
      c.family === 'twilight' &&
      Math.abs(last.sky.sun.altitudeDeg - sun(site, start).altitudeDeg) < 5
    )
      return opening
    // A sustained twilight can last hours. Limit the shot so that the
    // horizon glow or rising Moon stays close to its opening direction.
    return transition(
      { ...first, quality: c.quality },
      start,
      Math.min(end, start + (c.family === 'moonlight' ? 45 : 90) * minute),
    )
  }
  return opening
}

/** Search around the two solstices or a single local night. A midnight
 * clock reading alone does not establish midnight Sun or polar night.
 * Refine the solar extrema and verify a complete surrounding solar cycle. */
export function polarOpenings(site: ObserverSite, span: Span): Sequence[] {
  if (Math.abs(site.latitudeDeg) < 65 || Math.abs(site.latitudeDeg) > 89) return []
  const best = new Map<string, Sequence>()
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
    const summer = min > 0
    if (!summer && max >= 0) continue
    const center = summer ? low : high
    let edge = center
    for (let at = center - 30 * minute; at <= center + 30 * minute; at += 2 * minute) {
      if (at < firstUtcMs || at >= afterLastUtcMs) continue
      const h = sun(site, at).altitudeDeg
      if (summer ? h < min : h > max) {
        edge = at
        if (summer) min = h
        else max = h
      }
    }
    if (summer ? min < 0.5 : max > -0.5) continue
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
