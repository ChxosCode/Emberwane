import { references, type PlateId } from './reference'

interface Interval {
  id: PlateId
  startUtcMs: number
  endUtcMs: number
}

interface Cursor {
  scene: Interval
  elapsedMs: number
  seek(offset: number): void
}

// Never join adjacent nights with a synthetic path. Only co-located plates
// of the same apparition in the current sampled window can share a scrubber.
const anchors = (Object.keys(references) as PlateId[]).map((id) => ({
  id,
  utcMs: Date.parse(references[id].utc),
}))

export function bookmarks(scene: Interval) {
  const { id, startUtcMs, endUtcMs } = scene
  return anchors
    .filter(
      (mark) =>
        mark.id[0] === id[0] &&
        references[mark.id].site === references[id].site &&
        mark.utcMs >= startUtcMs &&
        mark.utcMs <= endUtcMs,
    )
    .map((mark) => ({ ...mark, offset: mark.utcMs - startUtcMs }))
}

export function jump(study: Cursor, id: PlateId) {
  const mark = bookmarks(study.scene).find((m) => m.id === id)
  if (mark) study.seek(mark.offset)
}

export function step(study: Cursor, direction: -1 | 1, large = false) {
  const duration = study.scene.endUtcMs - study.scene.startUtcMs
  const target = study.elapsedMs + direction * (large ? 600_000 : 60_000)
  study.seek(Math.max(0, Math.min(duration, target)))
}
