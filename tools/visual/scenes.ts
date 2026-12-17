import type { View } from '../../src/observer/view'

export const profiles = {
  desktop: { width: 1280, height: 800, dpr: 1 },
  retina: { width: 1280, height: 800, dpr: 2 },
  portrait: { width: 390, height: 844, dpr: 2 },
  landscape: { width: 844, height: 390, dpr: 2 },
}

export interface Scene {
  id: string
  name: string
  // Epoch is an absolute UTC. Relative targets use the physical solution's
  // exact fractional millisecond, including in the matching sky-only frame.
  epoch: string
  view: View
  entry?: string
  inspection?: 'fireball' | 'inspect' | 'train'
  anchor?: 'peak' | 'end'
  offsets?: number[]
  movie?: { beforeMs: number; afterMs: number }
}

const camera = (azimuth: number, altitude: number, fov = 72) => ({ azimuth, altitude, fov })
const utc = (time: string) => '2026-12-14T' + time + 'Z'
const gem = (suffix: string) => 'GEM.1.v1.837294.stream.' + suffix
const opening = gem('2z03k8.1.11.0')
const flash = {
  epoch: utc('08:01:26'),
  entry: opening,
  inspection: 'fireball',
  anchor: 'peak',
  offsets: [-200, 0, 100],
} as const satisfies Partial<Scene>

// V02 samples correspond to 7.100 … 7.720 s in Watch Geminids. Offset zero
// is always the primary still. Every view stays fixed throughout its series.
// The night pass shares the V11/V12 instant and camera bearings with dawn.
export const nightUtc = utc('08:03:48.871')
export const fireballMovie = { beforeMs: 1450, afterMs: 450 }
export const wrapBearings = [179.75, 180, 180.25]
export const scenes: Scene[] = [
  { id: 'V01', name: 'Quiet winter sky', epoch: utc('08:01:27.462'), view: camera(349, 45) },
  {
    id: 'V02',
    name: 'Opening Geminid',
    epoch: utc('08:01:27.462'),
    view: camera(349, 45),
    entry: opening,
    offsets: [-362, -212, -162, -112, -62, -29, 0, 33, 76, 98, 138, 178, 218, 258],
    movie: { beforeMs: 2400, afterMs: 1200 },
  },
  {
    id: 'V03',
    name: 'Faint Geminid',
    epoch: utc('08:01:04.196'),
    view: camera(350, 49),
    entry: gem('2z03k6.1.11.0'),
  },
  {
    id: 'V04',
    name: 'Fast transverse Geminid',
    epoch: utc('09:45:49.035'),
    view: camera(120, 54),
    entry: gem('2z041m.23.13.0'),
    offsets: [-200, 0, 200],
    movie: { beforeMs: 1600, afterMs: 1100 },
  },
  {
    id: 'V05',
    name: 'Near the radiant',
    epoch: utc('08:03:04.293'),
    view: camera(205, 79),
    entry: gem('2z03ki.1.10.1'),
  },
  {
    id: 'V06',
    name: 'Moonlit Geminid',
    epoch: '2024-12-14T08:06:07.991Z',
    view: camera(261, 40, 42),
    entry: gem('2v8wx0.1.10.0'),
  },
  {
    id: 'V07',
    name: 'Low southern Geminid',
    epoch: utc('08:03:48.871'),
    view: camera(180.28, 12.44, 40),
    entry: gem('2z03km.2.7.1'),
  },
  {
    id: 'V08',
    name: '1 kg fireball',
    ...flash,
    view: camera(349, 36),
    movie: fireballMovie,
  },
  {
    id: 'V09',
    name: 'Timed eight-way split',
    epoch: utc('08:01:26'),
    view: camera(349, 45, 18),
    entry: opening,
    inspection: 'inspect',
    anchor: 'peak',
    offsets: [-25, 0, 25],
  },
  {
    id: 'V10',
    name: 'Persistent train at one minute',
    epoch: utc('08:01:26'),
    view: camera(349, 45, 12),
    entry: opening,
    inspection: 'train',
    anchor: 'end',
    offsets: [-30000, 0, 60000],
  },
  { id: 'V11', name: 'Open Prairie', epoch: nightUtc, view: camera(180, 8) },
  { id: 'V12', name: 'Mountain Valley', epoch: nightUtc, view: camera(180, 8) },
  { id: 'V13', name: 'Dawn over the valley', epoch: utc('12:54:00'), view: camera(120, 14) },
  { id: 'V14', name: 'Galactic center', epoch: '2026-07-14T00:00:00Z', view: camera(100, 51) },
  { id: 'V15', name: 'Fireball behind the observer', ...flash, view: camera(180, 4, 36) },
]

// Supplemental art checks use the live camera and sky. Keep the ordinary
// 15-scene baseline stable for comparisons with the earlier releases.
export const landscapeScenes: Scene[] = [
  ...scenes.filter((s) => ['V11', 'V12', 'V13', 'V15'].includes(s.id)),
  { id: 'V11-day', name: 'Prairie by day', epoch: utc('16:00:00'), view: camera(180, 0) },
  { id: 'V12-day', name: 'Valley by day', epoch: utc('16:00:00'), view: camera(120, 14) },
]

export function frames(scene: Scene) {
  const series = (scene.offsets ?? [0]).map((offsetMs) => ({
    key: scene.id + (offsetMs === 0 ? '' : (offsetMs > 0 ? '+' : '') + offsetMs + 'ms'),
    offsetMs,
    view: scene.view,
    moonlight: true,
    prairie: scene.id === 'V07' || scene.id === 'V11' || scene.id === 'V11-day',
  }))
  const first = series[0]!
  if (scene.id === 'V06') series.push({ ...first, key: 'V06-no-moonlight', moonlight: false })
  if (scene.id === 'V07') series.push({ ...first, key: 'V07-obscured', prairie: false })
  if (scene.id === 'V13')
    for (const az of [0, 240])
      series.push({ ...first, key: 'V13-az' + az, view: { ...scene.view, azimuth: az } })
  return series
}
