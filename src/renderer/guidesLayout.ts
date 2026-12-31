import type { GuideAnchor, GuideFrame } from './guides'
import type { GuidePoint, GuideSegment } from './guidesProjection'

export interface Obstacle {
  left: number
  right: number
  top: number
  bottom: number
}

interface Placed {
  anchor: GuideAnchor
  side: number
  box: Obstacle
}

function around({ x, y }: GuidePoint, r: number): Obstacle {
  return { left: x - r, right: x + r, top: y - r, bottom: y + r }
}

function overlaps(a: Obstacle, b: Obstacle, padding = 0) {
  return (
    a.left < b.right + padding &&
    b.left < a.right + padding &&
    a.top < b.bottom + padding &&
    b.top < a.bottom + padding
  )
}

// A segment and a label are disjoint if separated along either screen
// axis or the normal to the stroke. Avoid covering a figure where possible.
function crosses({ a, b }: GuideSegment, box: Obstacle) {
  if (
    Math.max(a.x, b.x) < box.left ||
    Math.min(a.x, b.x) > box.right ||
    Math.max(a.y, b.y) < box.top ||
    Math.min(a.y, b.y) > box.bottom
  )
    return false
  const nx = b.y - a.y,
    ny = a.x - b.x
  const center = nx * (box.left + box.right - 2 * a.x) + ny * (box.top + box.bottom - 2 * a.y)
  return (
    Math.abs(center) <=
    Math.abs(nx) * (box.right - box.left) + Math.abs(ny) * (box.bottom - box.top)
  )
}

// Place the most important objects first. Each candidate has a short list
// of offsets. Prefer the previous side while moving by a few pixels, never
// retaining that preference across jumps, seeks or a viewport change.
const offsets = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
] as const

export function labelLayout() {
  const previous = new Map<string, Placed>()
  let utc = 0,
    width = 0,
    height = 0
  return (
    frame: GuideFrame,
    hud: readonly Obstacle[],
    measure: (a: GuideAnchor, compact: boolean) => number,
  ) => {
    const { anchors, clear, avoid } = frame
    if (
      width !== frame.width ||
      height !== frame.height ||
      frame.utcMs < utc ||
      frame.utcMs - utc > 250
    )
      previous.clear()
    utc = frame.utcMs
    width = frame.width
    height = frame.height
    const compact = width <= 760 || height <= 600
    const area = Math.max(
      0,
      width * height - hud.reduce((sum, b) => sum + (b.right - b.left) * (b.bottom - b.top), 0),
    )
    const limits = {
      figure: Math.max(2, Math.min(compact ? 4 : 8, Math.round(area / 117000))),
      star: Math.max(3, Math.min(compact ? 6 : 15, Math.round(area / 65000))),
      planet: compact ? 3 : 5,
      direction: 2,
      radiant: 1,
      flight: 2,
    }
    const fixed = hud.concat(avoid.map((p) => around(p, p.radius ?? 18)))
    const sorted = [...anchors].sort(
      (a, b) =>
        Number(b.selected) - Number(a.selected) ||
        a.priority - b.priority ||
        a.id.localeCompare(b.id),
    )
    const occupied = [...fixed]
    const markers: GuideAnchor[] = []
    const labels: Placed[] = []
    for (const a of sorted) {
      const marked =
        a.kind === 'radiant' || (a.selected && a.kind !== 'figure') || a.id === 'backtrace'
      const r = marked ? Math.max(a.radius + 4, 12) : a.radius
      if (marked) {
        const box = around(a, r)
        if (!fixed.some((obstacle) => overlaps(obstacle, box))) markers.push(a)
      }
      // Every named point reserves a small gap even if its name loses a
      // collision. A constellation center is not a visible point source.
      if (r > 0) occupied.push(around(a, r))
    }
    for (const a of sorted) {
      if (!a.selected && limits[a.kind] <= 0) continue
      if (fixed.some((box) => overlaps(around(a, 1), box))) continue
      const w = measure(a, compact) + 6,
        h = (compact ? 17 : 19) * (a.detail ? 2 : 1)
      // A selected disk reserves an extra four pixels for its outline,
      // then four for label padding. Clear both at every zoom.
      const gap = Math.max(
        a.selected || a.kind === 'radiant' ? 20 : 11,
        a.radius + (a.selected ? 9 : 7),
      )
      const last = previous.get(a.id)
      const preferred =
        last && Math.hypot(last.anchor.x - a.x, last.anchor.y - a.y) < 8 ? last.side : -1
      let best: Placed | undefined
      let cost = Infinity
      for (let i = -1; i < offsets.length; i++) {
        const side = i === -1 ? preferred : i
        if (side < 0 || (i === preferred && i !== -1)) continue
        const [dx, dy] = offsets[side]!
        const x = a.x + dx * (gap + w / 2)
        const y = a.y + dy * (gap + h / 2)
        const box = { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 }
        if (box.left < 9 || box.right > width - 9 || box.top < 9 || box.bottom > height - 9)
          continue
        if (occupied.some((other) => overlaps(other, box, 4))) continue
        if (!clear(box.left, box.bottom) || !clear(box.right, box.bottom) || !clear(x, box.bottom))
          continue
        let score = 0
        for (const arc of frame.strokes) if (crosses(arc, box)) score++
        if (score < cost) {
          cost = score
          best = { anchor: a, side, box }
        }
        if (!cost) break
      }
      if (!best) continue
      labels.push(best)
      limits[a.kind]--
      occupied.push(best.box)
    }
    previous.clear()
    for (const placed of labels) previous.set(placed.anchor.id, placed)
    return { labels, markers, compact }
  }
}
