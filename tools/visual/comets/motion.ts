import { DEG, enuToHorizontal, wrapDegrees } from '../../../src/astronomy/frames'
import { observeAt, type SkySnapshot } from '../../../src/astronomy/observation'
import { dot } from '../../../src/astronomy/vector'
import { view } from './geometry'
import { motionTracks } from './motionSamples'
import { references, type PlateId } from './reference'

export function motionRange(id: PlateId) {
  const { startUtcMs, endUtcMs } = motionTracks[id]
  return { startUtcMs, endUtcMs, anchorUtcMs: Date.parse(references[id].utc) }
}

function angularMix(a: number, b: number, t: number) {
  if (t === 0) return a
  if (t === 1) return b
  return wrapDegrees(a + (wrapDegrees(b - a + 180) - 180) * t)
}

// These short, site-specific tracks do not extrapolate between observing
// nights. Earth rotates continuously, even between consecutive table rows.
// If supplied, sky must describe the plate site at this same UTC.
export function cometAt(
  id: PlateId,
  utcMs: number,
  sky?: Pick<SkySnapshot, 'localSiderealDeg' | 'eciToEnu' | 'sun'>,
) {
  const { startUtcMs, endUtcMs, samples } = motionTracks[id]
  if (!Number.isFinite(utcMs) || utcMs < startUtcMs || utcMs > endUtcMs) return null
  const minute = (utcMs - startUtcMs) / 60_000
  let i = 1
  while (samples[i]![0] < minute) i++
  const a = samples[i - 1]!
  const b = samples[i]!
  const t = (minute - a[0]) / (b[0] - a[0])
  const mix = (k: 2 | 3 | 4 | 5) => a[k] + (b[k] - a[k]) * t
  const ra = angularMix(a[1], b[1], t)
  const dec = mix(2)
  const antiSunPA = angularMix(a[6], b[6], t)

  // Horizons apparent RA and Dec already include observer parallax and
  // precession to date. Rotate directly using Emberwane's sidereal time.
  const site = references[id].site
  const frame = sky ?? observeAt({ site, epochUtcMs: utcMs }, 0)
  const phi = site.latitudeDeg * DEG
  const h = (frame.localSiderealDeg - ra) * DEG
  const x = Math.cos(dec * DEG) * Math.cos(h)
  const z = Math.sin(dec * DEG)
  const { azimuthDeg: az, altitudeDeg: alt } = enuToHorizontal({
    x: -Math.cos(dec * DEG) * Math.sin(h),
    y: z * Math.cos(phi) - x * Math.sin(phi),
    z: z * Math.sin(phi) + x * Math.cos(phi),
  })
  const head = view(az, alt)
  const pole = frame.eciToEnu[2]
  const north = Math.atan2(dot(pole, head.right), dot(pole, head.up)) / DEG
  // Sky position angle increases eastward, screen angles clockwise from up.
  const away = wrapDegrees(north - antiSunPA + 180) - 180
  return {
    utcMs,
    az,
    alt,
    ra,
    dec,
    r: mix(3),
    delta: mix(4),
    elongation: mix(5),
    antiSunPA,
    away,
    head,
    sun: frame.sun,
  }
}
