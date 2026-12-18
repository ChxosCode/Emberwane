/** Distance from the initial press in CSS pixels, independent of event rate. */
export const tapTolerance = 4
type Contact = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>
type Intent = 'tap' | 'drag' | 'pinch'
type Motion =
  | { kind: 'drag'; dx: number; dy: number; first: boolean }
  | { kind: 'pinch'; before: number; after: number; centerX: number }

/** One contact sequence belongs to a single surface. A pinch can never turn
 * back into a tap or drag, even if another finger lands before the last lifts. */
export function createPointerGesture() {
  const points = new Map<number, { x: number; y: number }>()
  let intent: Intent | null = null

  function down(e: Contact & Pick<PointerEvent, 'button'>): Intent | null {
    if (e.button !== 0 || points.has(e.pointerId)) return null
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size === 1) intent = 'tap'
    else if (points.size === 2 && intent) intent = 'pinch'
    else intent = null
    return intent
  }
  function move(e: Contact): Motion | null {
    const point = points.get(e.pointerId)
    if (!point || !intent) return null
    const x = e.clientX,
      y = e.clientY
    if (intent === 'pinch') {
      const [a, b] = points.values()
      const other = point === a ? b : a
      if (!other) return null
      const before = Math.hypot(point.x - other.x, point.y - other.y)
      point.x = x
      point.y = y
      const after = Math.hypot(x - other.x, y - other.y)
      if (!before || !after || before === after) return null
      return { kind: 'pinch', before, after, centerX: (x + other.x) / 2 }
    }
    const dx = x - point.x,
      dy = y - point.y
    const first = intent === 'tap'
    if (first && Math.hypot(dx, dy) < tapTolerance) return null
    intent = 'drag'
    point.x = x
    point.y = y
    return { kind: 'drag', first, dx, dy }
  }
  function cancel(e: Pick<Contact, 'pointerId'>) {
    if (points.delete(e.pointerId)) intent = null
  }
  function up(e: Contact): Intent | null {
    const point = points.get(e.pointerId)
    if (!point) return null
    const result =
      intent === 'tap' && Math.hypot(e.clientX - point.x, e.clientY - point.y) >= tapTolerance
        ? 'drag'
        : intent
    cancel(e)
    return result
  }
  function reset() {
    points.clear()
    intent = null
  }
  return {
    down,
    move,
    up,
    cancel,
    reset,
    get active() {
      return points.size > 0
    },
  }
}
