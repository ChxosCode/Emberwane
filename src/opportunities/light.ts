import { wrapDegrees } from '../astronomy/frames'
import type { Candidate, Family, Sample } from './types'

/** These describe the natural sky. Disabling sunlight or moonlight
 * must never create an astronomical night or move a rise time. */
export function lightCandidates(sample: Sample, family?: Family): Candidate[] {
  const result: Candidate[] = []
  const { sun } = sample.sky
  const h = sun.altitudeDeg
  if ((!family || family === 'twilight') && h >= -18 && h <= -2) {
    const dawn = sun.azimuthDeg < 180
    const azimuthDeg = sun.azimuthDeg
    result.push({
      family: 'twilight',
      key: dawn ? 'dawn' : 'dusk',
      title: dawn ? 'First light' : 'Evening twilight',
      cue: dawn
        ? 'Watch the glow spread along the horizon as the sky brightens.'
        : 'Watch the first stars emerge as the evening glow recedes.',
      quality: 0.64 - 0.02 * Math.abs(h + 8),
      fov: 62,
      aim: { azimuthDeg, altitudeDeg: 17 },
      targets: [{ name: 'Twilight', azimuthDeg, altitudeDeg: 7 }],
      metrics: { solarAltitudeDeg: h },
    })
  }
  if (h > -7) return result
  const moon = sample.moon
  if ((!family || family === 'dark') && h < -18 && moon.altitudeDeg + moon.diameterDeg / 2 < 0) {
    const azimuthDeg = wrapDegrees(sun.azimuthDeg + 180)
    result.push({
      family: 'dark',
      key: 'moonless',
      title: 'A moonless sky',
      cue: 'The whole Moon is below the horizon. Look high for fainter stars away from the twilight glow.',
      targets: [{ name: 'Dark sky', azimuthDeg, altitudeDeg: 58 }],
      fov: 78,
      quality: 0.46 + 0.17 * Math.min(1, (-18 - h) / 18),
      metrics: { solarAltitudeDeg: h, moonAltitudeDeg: moon.altitudeDeg },
    })
  }
  // Preserve geometric phase for labeling. A nearly full disk deep in
  // Earth's shadow cannot deliver a bright moonlit landscape.
  if (
    (!family || family === 'moonlight') &&
    moon.fraction >= 0.22 &&
    moon.altitudeDeg >= 2 &&
    (!sample.light.eclipse || sample.light.eclipseLight >= 0.8)
  ) {
    const { azimuthDeg, altitudeDeg, diameterDeg, fraction } = moon
    const rising = altitudeDeg <= 13 && azimuthDeg < 180
    const targetAltitude = rising ? 4 : 26
    const title = rising
      ? 'The rising Moon'
      : fraction > 0.8
        ? 'A moonlit night'
        : 'Moon above the horizon'
    result.push({
      family: 'moonlight',
      key: rising ? 'rising' : 'moonlit',
      title,
      cue: rising
        ? 'Watch the Moon climb above the horizon.'
        : 'Follow the lit edge of the Moon and compare the surrounding sky with the opposite horizon.',
      quality:
        0.18 +
        0.42 * fraction * sample.light.eclipseLight +
        0.2 * Math.max(0, 1 - Math.abs(targetAltitude - altitudeDeg) / 24),
      targets: [{ name: 'Moon', azimuthDeg, altitudeDeg, radiusDeg: diameterDeg / 2 }],
      aim: { azimuthDeg, altitudeDeg: rising ? 12 : Math.max(10, altitudeDeg - 6) },
      fov: rising ? 37 : 55,
      metrics: { moonFraction: fraction, moonAltitudeDeg: altitudeDeg, solarAltitudeDeg: h },
    })
  }
  return result
}
