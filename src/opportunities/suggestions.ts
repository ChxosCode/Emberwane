import { onScopeDispose, ref, shallowRef, watch } from 'vue'
import { searchKey } from '../exploration/searchKey'
import { civil, displayDate } from '../exploration/civil'
import { useGuide, type Collection } from './guide'
import { createDiscovery } from './client'
import { observingSites } from './sites'
import type { Horizon, Opportunity } from './types'

export interface Suggestion {
  set: Collection
  item: Opportunity
}
const regions = new Map(observingSites.map((s) => [s.place.name, s.region]))
const aliases: Record<string, string> = {
  'lunar-eclipse': 'lunar eclipse blood moon',
  'milky-way': 'galaxy galactic center',
  meteors: 'shower shooting stars',
  twilight: 'sun horizon',
  geography: 'sun Arctic',
  dark: 'moonless',
  moonlight: 'lunar',
  comets: 'comet historical',
  stars: 'star pattern constellation',
}
export function matchesOpportunity(query: string, item: Opportunity, horizon: Horizon) {
  const time = civil(item.utcMs, item.place.zone)
  const words = searchKey(
    [
      item.title,
      item.key,
      item.family,
      aliases[item.family],
      item.place.name,
      regions.get(item.place.name),
      displayDate(time.date),
      time.clock.slice(0, 5),
      horizon === 'night' ? 'tonight this night' : '',
      horizon === 'world' ? 'worldwide' : '',
      item.key === 'dawn' ? 'sunrise' : item.key === 'dusk' ? 'sunset' : '',
      item.targets.map((t) => t.name).join(' '),
    ].join(' '),
  )
  return searchKey(query)
    .split(' ')
    .every((w) => words.includes(w))
}

// Only a visible surface can request a suggestion. A Find query never
// supersedes the open guide or alters the deliberate visit history.
export function useSuggestions(input: () => string | null) {
  const guide = useGuide()
  const matches = shallowRef<Suggestion[]>([])
  const pending = ref(false)
  const failed = ref(false)
  const client = createDiscovery()
  let anchor: ReturnType<typeof guide.context> = null
  onScopeDispose(client.dispose)
  watch(
    input,
    (text, _, cleanup) => {
      matches.value = []
      pending.value = failed.value = false
      if (text === null) {
        anchor = null
        return
      }
      if (text && searchKey(text).length < 2) return
      // A single Find session costs at most one completed search per scope,
      // even when typing while the astronomical clock is moving.
      const base = (anchor ??= guide.context())
      if (!base) return
      const abort = new AbortController()
      const { signal } = abort
      pending.value = true
      const timer = window.setTimeout(
        async () => {
          try {
            // Find must reach a dated eclipse even outside the ranked windows.
            if (text && /\beclips|\bblood\s*moon/i.test(text)) {
              const horizon = 'highlights' as const
              const { items } = await client.search(
                {
                  ...base.request,
                  horizon,
                  eclipse: { mode: 'search', query: text },
                  viewport: { width: innerWidth, height: innerHeight },
                },
                signal,
              )
              signal.throwIfAborted()
              const set: Collection = { source: base, horizon, items: [...items] }
              matches.value = items.slice(0, 6).map((item) => ({ item, set }))
              return
            }
            const horizons: Horizon[] = text ? ['night', 'world', 'year', 'highlights'] : ['night']
            for (const horizon of horizons) {
              const { items } = await client.search(
                { ...base.request, horizon, viewport: { width: innerWidth, height: innerHeight } },
                signal,
              )
              signal.throwIfAborted()
              const set: Collection = { source: base, horizon, items: [...items] }
              for (const item of items) {
                if (!text && item.visibility === 'blocked') continue
                if (text && !matchesOpportunity(text, item, horizon)) continue
                if (matches.value.some((m) => m.item.id === item.id)) continue
                matches.value = [...matches.value, { item, set }]
                if (!text || matches.value.length >= 4) return
              }
            }
          } catch {
            if (!signal.aborted) failed.value = true
          } finally {
            if (!signal.aborted) pending.value = false
          }
        },
        text ? 300 : 160,
      )
      cleanup(() => {
        abort.abort()
        clearTimeout(timer)
      })
    },
    { immediate: true },
  )
  return { matches, pending, failed }
}
