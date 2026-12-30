import { DEG, enuToHorizontal, equatorialToEci, rotate, wrapDegrees } from '../astronomy/frames'
import { activeStream } from '../exploration/seasons'
import { meanStream } from '../simulation/arrivals/kinematics'
import { streamMetrics } from '../simulation/showers'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import type { Candidate, Sample, Target } from './types'

// J2000 and V from assets/catalog-hyg41.csv, names from stellar-identities.csv.
// HYG 4.1, David Nash (Astronexus), adapted under CC BY-SA 4.0. See docs/catalog.md.
// Only these 21 anchors are needed in the worker. Tests compare them with the
// full display catalog, including the Great Square across zero right ascension.
function star(name: string, raHours: number, decDeg: number, magnitude: number) {
  return { name, direction: equatorialToEci({ raDeg: 15 * raHours, decDeg }), magnitude }
}

const patterns = [
  {
    key: 'great-square',
    title: 'Great Square of Pegasus',
    cue: 'Trace four corners around a patch of sky with few bright stars.',
    fov: 32,
    stars: [
      star('Markab', 23.079348, 15.205264, 2.49),
      star('Scheat', 23.062901, 28.082789, 2.44),
      star('Alpheratz', 0.139791, 29.090432, 2.07),
      star('Algenib', 0.220598, 15.183596, 2.83),
    ],
  },
  {
    key: 'summer-triangle',
    title: 'Summer Triangle',
    cue: 'Start at bright Vega and trace the wide triangle through Deneb and Altair.',
    fov: 52,
    stars: [
      star('Vega', 18.61564, 38.783692, 0.03),
      star('Deneb', 20.690532, 45.280338, 1.25),
      star('Altair', 19.846388, 8.868322, 0.76),
    ],
  },
  {
    key: 'winter-triangle',
    title: 'Winter Triangle',
    cue: 'Compare the warm color of Betelgeuse with Sirius and Procyon.',
    fov: 44,
    stars: [
      star('Sirius', 6.752481, -16.716116, -1.44),
      star('Betelgeuse', 5.919529, 7.407063, 0.45),
      star('Procyon', 7.655033, 5.224993, 0.4),
    ],
  },
  {
    key: 'dipper-bowl',
    title: 'Bowl of the Big Dipper',
    cue: 'Find the four corners of the bowl. Megrez is the faintest, where the handle begins.',
    fov: 22,
    stars: [
      star('Dubhe', 11.062155, 61.751033, 1.81),
      star('Merak', 11.030677, 56.382427, 2.34),
      star('Phecda', 11.897168, 53.69476, 2.41),
      star('Megrez', 12.257086, 57.032617, 3.32),
    ],
  },
  {
    key: 'orion-belt',
    title: 'Orion’s Belt',
    cue: 'Follow the short row of three stars from Mintaka through Alnilam to Alnitak.',
    fov: 10,
    stars: [
      star('Mintaka', 5.533445, -0.299092, 2.25),
      star('Alnilam', 5.603559, -1.20192, 1.69),
      star('Alnitak', 5.679313, -1.942572, 1.74),
    ],
  },
  {
    key: 'southern-cross',
    title: 'Southern Cross',
    cue: 'Trace the long axis from orange Gacrux to blue-white Acrux, then find the crossbar.',
    fov: 15,
    stars: [
      star('Gacrux', 12.519429, -57.113212, 1.59),
      star('Acrux', 12.443311, -63.099092, 0.77),
      star('Mimosa', 12.795359, -59.688764, 1.25),
      star('Imai', 12.252427, -58.748928, 2.79),
    ],
  },
]

const fraction = (value: number) => Math.min(1, Math.max(0, value))

export function stellarCandidates(sample: Sample): Candidate[] {
  const { sky } = sample
  if (sky.sun.altitudeDeg > -9) return []
  const result: Candidate[] = []
  for (const { key, title, cue, fov, stars } of patterns) {
    let minAltitudeDeg = 90
    let minContrastMag = Infinity
    const targets: Target[] = []
    for (const { name, direction, magnitude } of stars) {
      const point = enuToHorizontal(rotate(direction, sky.eciToEnu))
      if (point.altitudeDeg < 15) break
      // The limit already includes one air mass. Require every anchor to
      // clear the local threshold, including the faint corner of a pattern.
      const { light } = sample
      const k = light.conditions.extinction
      const margin =
        light.clearSample(point).limit + k - extinctionMag(point.altitudeDeg, k) - magnitude
      if (margin < 1) break
      minAltitudeDeg = Math.min(minAltitudeDeg, point.altitudeDeg)
      minContrastMag = Math.min(minContrastMag, margin)
      targets.push({ name, ...point, magnitude })
    }
    if (targets.length !== stars.length) continue
    result.push({
      family: 'stars',
      key,
      title,
      cue,
      fov,
      targets,
      quality: 0.3 + 0.3 * Math.sin(minAltitudeDeg * DEG) + 0.22 * fraction(minContrastMag / 5),
      metrics: { minAltitudeDeg, minContrastMag },
    })
  }
  return result
}

export function milkyWayCandidates(sample: Sample): Candidate[] {
  const { sky } = sample
  if (sky.sun.altitudeDeg > -16) return []
  const center = enuToHorizontal(sky.galacticToEnu[0])
  if (center.altitudeDeg < 12) return []
  // At 20.4 mag/arcsec² the Milky Way layer clears its background fade.
  // Sample the core itself because moonlight varies across the field.
  const { skyMag } = sample.light.clearSample(center)
  if (skyMag < 20.4) return []
  return [
    {
      family: 'milky-way',
      key: 'galactic',
      title: 'Milky Way core',
      cue: 'Follow the broad glow around the Galactic center and trace the dark lanes across it.',
      fov: 68,
      targets: [{ name: 'Galactic center', ...center }],
      quality:
        0.4 + 0.3 * Math.sin(center.altitudeDeg * DEG) + 0.3 * fraction((skyMag - 20.4) / 1.3),
      metrics: { skyMag },
    },
  ]
}

export function meteorCandidates(sample: Sample): Candidate[] {
  const { sky } = sample
  if (sky.sun.altitudeDeg > -12) return []
  const longitude = sky.solarLongitudeJ2000Deg
  const shower = activeStream(longitude)
  if (!shower) return []
  const { activity } = streamMetrics(shower, longitude, shower.defaults.minimumMg)
  if (activity < 0.1) return []
  // The observing calendar is independent of the active physical stream.
  const primary = shower.populations.find((p) => p.id === shower.primaryPopulationId)!
  const direction = meanStream(primary.motion, longitude).radiant
  const radiant = enuToHorizontal(rotate(direction, sky.eciToEnu))
  if (radiant.altitudeDeg < 20) return []

  // At right angles in azimuth, a field 50° up lies 40–75° from the
  // radiant. Paths have less foreshortening here. Prefer the darker side.
  const field = (offset: number) => {
    const point = { altitudeDeg: 50, azimuthDeg: wrapDegrees(radiant.azimuthDeg + offset) }
    return { point, skyMag: sample.light.clearSample(point).skyMag }
  }
  const right = field(90),
    left = field(-90)
  const { point, skyMag } = right.skyMag >= left.skyMag ? right : left
  if (skyMag < 18.5) return []
  const height = Math.sin(radiant.altitudeDeg * DEG)
  const radiantOffsetDeg = Math.acos(height * Math.sin(point.altitudeDeg * DEG)) / DEG
  return [
    {
      family: 'meteors',
      key: shower.id,
      title: shower.name,
      cue: `Watch about ${Math.round(radiantOffsetDeg)}° from the radiant for longer trails. Quiet stretches are normal.`,
      fov: 80,
      targets: [{ name: shower.singular + ' watch area', ...point }],
      quality: 0.15 + 0.55 * activity * height + 0.3 * fraction((skyMag - 18.5) / 3.2),
      metrics: {
        activity,
        radiantAltitudeDeg: radiant.altitudeDeg,
        radiantAzimuthDeg: radiant.azimuthDeg,
        radiantOffsetDeg,
        skyMag,
      },
    },
  ]
}
