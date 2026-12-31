import { reactive } from 'vue'
import type { Horizon, Opportunity } from './types'

export type Mode = 'time' | 'photos'
export function itinerary(items: readonly Opportunity[], horizon: Horizon, mode: Mode) {
  const stops = items.slice()
  if (horizon === 'night' || mode === 'time') stops.sort((a, b) => a.utcMs - b.utcMs)
  return stops
}

export function nextStop(
  stops: readonly Opportunity[],
  index: number,
  local: boolean,
  utcMs: number,
) {
  if (index < 0) return
  for (let i = index + 1; i < stops.length; i++) {
    const target = stops[i]!
    if (!local || target.utcMs > utcMs) return target
  }
}

// Keep only selections and offsets for a single held sky. The worker still
// owns its bounded cache. Times and Photos can have different scroll ranges.
export function guideMemory() {
  const selected = new Map<Horizon, string>()
  const original = reactive(new Map<string, boolean>())
  const offsets = new Map<string, number>()
  return {
    choose(h: Horizon, item: Opportunity) {
      selected.set(h, item.id)
    },
    recall(h: Horizon, items: readonly Opportunity[], preferred?: Opportunity) {
      const id = selected.get(h) ?? preferred?.id
      return items.find((item) => item.id === id) ?? items[0] ?? null
    },
    useOriginal(h: Horizon, item: Opportunity, yes: boolean) {
      original.set(h + '/' + item.id, yes)
    },
    opening(h: Horizon, item: Opportunity, current: Opportunity | null): Opportunity {
      const same = current?.id === item.id
      const useOriginal =
        original.get(h + '/' + item.id) ?? (same && current.utcMs === item.original?.utcMs)
      const choice = (useOriginal && item.original) || item
      return same && current.utcMs === choice.utcMs ? current : choice
    },
    saveScroll(page: string, top: number) {
      offsets.set(page, top)
    },
    scroll(page: string) {
      return offsets.get(page) ?? 0
    },
    clear() {
      selected.clear()
      original.clear()
      offsets.clear()
    },
  }
}
