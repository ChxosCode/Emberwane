import type { GuidePoint } from '../renderer/guidesProjection'

interface Placement {
  width: number
  height: number
  side: boolean
  margin: number
  cardWidth: number
  cardHeight: number
  anchor: GuidePoint
  tail: readonly GuidePoint[]
}

// The head or the lead tail marker always has priority. Among usable
// placements, avoid covering the bright part of the plume. A portrait
// card may scroll earlier to keep the object and its label in sight.
export function cometPlacement({
  width,
  height,
  side,
  margin,
  cardWidth,
  cardHeight,
  anchor,
  tail,
}: Placement) {
  function candidate(opposite: boolean) {
    const edge = opposite ? anchor.y : height - anchor.y
    const available = side ? cardHeight : Math.min(cardHeight, Math.max(128, edge - margin - 24))
    const left = side ? (opposite ? width - margin - cardWidth : margin) : (width - cardWidth) / 2
    const top = side ? height - available : opposite ? margin : height - margin - available
    function covers(p: GuidePoint, padding: number) {
      return (
        p.x >= left - padding &&
        p.x <= left + cardWidth + padding &&
        (side || (p.y >= top - padding && p.y <= top + available + padding))
      )
    }
    // Samples are sorted by strength. Favor the brighter knots while still
    // accounting for broad arcs that cross the middle of the screen.
    const overlap = tail.reduce((sum, p, i) => sum + (covers(p, 10) ? 0.6 + 0.4 / (i + 1) : 0), 0)
    const score = (covers(anchor, 20) ? 100 : 0) + overlap + (cardHeight - available) / 500
    return { opposite, edge, score }
  }
  const a = candidate(false),
    b = candidate(true)
  return b.score < a.score ? b : a
}
