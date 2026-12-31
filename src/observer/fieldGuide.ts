import { enuToHorizontal, rotate, type Horizontal } from '../astronomy/frames'
import type { SkyIdentities, StarIdentity } from '../astronomy/identities'
import type { Environment } from '../simulation/visibility/environment'
import type { Obstacle } from '../renderer/guidesLayout'
import { skyProjection } from './celestialGeometry'
import type { Target, skyTargets } from './celestialTargets'
import type { View } from './view'

type Directory = ReturnType<typeof skyTargets>
type Size = { w: number; h: number }
export interface Subject {
  target: Target
  x: number
  y: number
  brightness: number | null
}

export type FieldPage = 'highlights' | 'list'
export type FieldOrder = 'view' | 'brightness' | 'altitude'

// Membership and links describe recognizable patterns, not official regions.
// HIP identifiers stay stable across languages, aliases and catalog sorting.
const patterns = [
  { title: 'Great Square', stars: [113963, 113881, 677, 1067], closed: true },
  { title: 'Summer Triangle', stars: [91262, 102098, 97649], closed: true },
  { title: 'Winter Triangle', stars: [32349, 27989, 37279], closed: true },
  { title: 'Bowl of the Big Dipper', stars: [54061, 53910, 58001, 59774], closed: true },
  { title: 'Orion’s Belt', stars: [25930, 26311, 26727], closed: false },
  { title: 'The twins', stars: [36850, 37826], closed: false },
  { title: 'Handle tip', stars: [11767, 85822], closed: false },
]
const patternFor = (id: string) => patterns.find((p) => p.stars.some((hip) => id === 'star:' + hip))

const tips: Record<string, string> = {
  Markab: 'Look 16° east along the Great Square to find Algenib.',
  Algenib: 'This blue-white star marks the faintest corner of the Great Square.',
  Alpheratz: 'This corner of the Great Square of Pegasus belongs to Andromeda.',
  Scheat: 'Compare its warm light with the bluer Markab on the same side of the Great Square.',
  Yildun: 'This star is close to Polaris, along the handle of the Little Dipper.',
  Polaris: 'Watch the other stars turn around Polaris as you move through time.',
  Kochab: 'Look for this orange star at the outer edge of the Little Dipper’s bowl.',
  Pherkad: 'Pherkad and Kochab mark the outer edge of the Little Dipper’s bowl.',
  Dubhe: 'Follow the line from Merak through Dubhe to find Polaris.',
  Merak: 'Trace a line from Merak through Dubhe and keep going to find Polaris.',
  Muscida: 'This star lies in the Great Bear, beyond the familiar seven stars of the Big Dipper.',
  Mizar: 'Look close to Mizar for its much fainter neighbor Alcor.',
  Sirius: 'The brightest star in the night sky also marks one point of the Winter Triangle.',
  Castor: 'Compare the color of Castor with its warmer neighbor Pollux.',
  Pollux: 'Look for Castor, the other twin, about 4.5° away.',
  Vega: 'Vega is the brightest of the three stars in the Summer Triangle.',
  Deneb: 'Deneb marks the tail of Cygnus, the Swan.',
  Mintaka: 'Follow Orion’s Belt from Mintaka through Alnilam to Alnitak.',
  Alnilam: 'Alnilam sits between Mintaka and Alnitak in Orion’s Belt.',
  Alnitak: 'Alnitak marks the eastern end of Orion’s Belt.',
  Spica: 'Compare this blue-white point with the warmer light of Arcturus.',
  Arcturus: 'Follow the arc of the Big Dipper’s handle to this bright orange star.',
  Capella: 'Look for this bright golden point in the pentagon of Auriga.',
  Mirfak: 'Mirfak marks the central region of Perseus.',
  Betelgeuse: 'Compare this reddish star in Orion with blue-white Rigel.',
}

export function fieldNote(target: Target, identify = false) {
  if (identify && target.name === 'Markab')
    return 'Markab and Algenib mark the southern edge of the Great Square of Pegasus.'
  if (target.kind === 'sun')
    return 'Turn the clock forward to see how the Sun’s altitude changes the sky.'
  if (target.kind === 'moon')
    return (
      target.lunarNote ??
      target.subtitle + '. Change the date to see the illuminated fraction shift.'
    )
  if (target.kind === 'planet')
    return (
      'Track ' +
      target.name +
      ' against the background stars in ' +
      target.constellation +
      ' by changing the date.'
    )
  if (target.kind === 'comet')
    return 'Open the comet’s details to check its head and tail separately.'
  const tip = tips[target.name]
  if (tip) return tip
  const pattern = patternFor(target.id)
  if (pattern)
    return (
      target.name +
      ' belongs to ' +
      pattern.title +
      '. Compare its position with the neighboring stars.'
    )
  if ((target.altitudeDeg ?? 90) >= 0 && (target.altitudeDeg ?? 90) < 12)
    return 'Near the horizon, starlight passes through more air. Compare the catalog and received magnitudes.'
  return (
    'Trace ' +
    target.name +
    ' in the figure of ' +
    target.constellation +
    ' using its constellation guide.'
  )
}

export function fieldPosition(point: Horizontal) {
  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  return (
    Math.round(point.altitudeDeg) + '° ' + directions[Math.round((point.azimuthDeg + 360) / 45) % 8]
  )
}

function pixel(view: View, size: Size, point: Horizontal) {
  const projection = skyProjection(view, point, size.w / size.h)
  return projection
    ? { x: ((projection.x + 1) * size.w) / 2, y: ((1 - projection.y) * size.h) / 2 }
    : null
}

function clear(x: number, y: number, obstacles: readonly Obstacle[], padding: number) {
  return !obstacles.some(
    (o) =>
      x > o.left - padding &&
      x < o.right + padding &&
      y > o.top - padding &&
      y < o.bottom + padding,
  )
}

// Filter by geometry *before* asking the shared directory for terrain,
// extinction, glare and weather. Never run a catalog-wide cloud ray pass.
export function fieldSubjects(
  directory: Directory,
  stars: readonly StarIdentity[],
  env: Environment,
  view: View,
  size: Size,
  obstacles: readonly Obstacle[],
  order: FieldOrder,
) {
  const items: Subject[] = []
  function add(id: string, brightness: number | null) {
    const target = directory.resolve(id)
    if (!target?.position || !target.visible || target.status === 'Difficult to see') return
    const q = pixel(view, size, target.position)
    if (
      !q ||
      q.x < 18 ||
      q.x > size.w - 18 ||
      q.y < 30 ||
      q.y > size.h - 30 ||
      !clear(q.x, q.y, obstacles, 20)
    )
      return
    items.push({ target, ...q, brightness })
  }
  for (const body of directory.bodyIds()) add(body, null)
  if (directory.comets.id && directory.comets.head) add(directory.comets.id, null)
  const candidates = stars.flatMap((star) => {
    const local = rotate(star.direction, env.sky.eciToEnu)
    if (local.z < 0) return []
    const q = pixel(view, size, enuToHorizontal(local))
    if (
      !q ||
      q.x < 18 ||
      q.x > size.w - 18 ||
      q.y < 30 ||
      q.y > size.h - 30 ||
      !clear(q.x, q.y, obstacles, 20)
    )
      return []
    const distance = Math.hypot(q.x / size.w - 0.5, q.y / size.h - 0.5)
    return [{ star, score: star.magnitude + distance * 5 - (tips[star.name]?.length ? 1.1 : 0) }]
  })
  candidates.sort((a, b) => a.score - b.score || a.star.hip - b.star.hip)
  for (const { star } of candidates.slice(0, 24)) add('star:' + star.hip, star.magnitude)
  // Prefer one recognizable group when several of its stars are in the same view.
  const group = patterns.find(
    (p) =>
      p.stars.length >= 3 &&
      p.stars.every((hip) => items.some((m) => m.target.id === 'star:' + hip)),
  )
  if (group) {
    const priority = (a: Subject) => group.stars.indexOf(Number(a.target.id.slice(5)))
    items.sort(
      (a, b) => (priority(a) < 0 ? 100 : priority(a)) - (priority(b) < 0 ? 100 : priority(b)),
    )
  }
  const choices: Subject[] = []
  for (const item of items) {
    if (choices.every((o) => Math.hypot(o.x - item.x, o.y - item.y) >= 56)) choices.push(item)
    if (choices.length === 4) break
  }
  if (order === 'altitude') choices.sort((a, b) => b.target.altitudeDeg! - a.target.altitudeDeg!)
  if (order === 'brightness')
    choices.sort((a, b) => (a.brightness ?? Infinity) - (b.brightness ?? Infinity))
  return choices
}

export function finderChart(
  directory: Directory,
  target: Target,
  view: View,
  size: Size,
  ids: SkyIdentities,
) {
  const pattern = patternFor(target.id)
  if (!pattern || !target.visible) return null
  const raw = pattern.stars.map((hip) => directory.resolve('star:' + hip))
  const points = raw.flatMap((t) => {
    if (!t?.visible || !t.position) return []
    const p = pixel(view, size, t.position)
    if (!p || p.x < 0 || p.x > size.w || p.y < 0 || p.y > size.h) return []
    return [
      {
        ...p,
        id: t.id,
        name: t.name,
        warm: (ids.byHip.get(Number(t.id.slice(5)))?.bv ?? 0) > 0.9,
      },
    ]
  })
  if (points.length !== raw.length) return null
  const xs = points.map((t) => t.x),
    ys = points.map((t) => t.y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  const scale = 66 / Math.max(1, right - left, bottom - top)
  const scaled = points.map((t) => ({
    ...t,
    x: 56 + (t.x - (left + right) / 2) * scale,
    y: 55 + (t.y - (top + bottom) / 2) * scale,
  }))
  // Do not turn a foreshortened pattern into overlapping touch targets.
  if (
    scaled.some((p, i) =>
      scaled.slice(i + 1).some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < 43),
    )
  )
    return null
  const named = scaled.every(
    (p) =>
      Math.abs(p.x - 56) > 15 &&
      !scaled.some((q) => q !== p && (q.x - 56) * (p.x - 56) > 0 && Math.abs(q.y - p.y) < 42),
  )
  return { title: pattern.title, closed: pattern.closed, points: scaled, named }
}

export function markerSide(
  x: number,
  y: number,
  width: number,
  length: number,
  obstacles: readonly Obstacle[],
) {
  for (const side of x > width / 2 ? [-1, 1] : [1, -1]) {
    const edge = x + side * (length + 16)
    if (edge < 3 || edge > width - 3) continue
    if (clear(edge, y, obstacles, 18) && clear((x + edge) / 2, y, obstacles, 20)) return side
  }
  return 0
}
