import { daylightGradient } from '../../exploration/daylight'
import type { Opportunity } from '../../opportunities/types'

type Stop = Pick<Opportunity, 'utcMs' | 'site' | 'playback'>

/** Leave some sky on either side of the stops. Each gap owns its daylight
 * colors and live cursor so close neighbors can have full-size tap targets
 * without detaching either mark from the sky time it represents. */
export function visitTrack<T extends Stop>(stops: readonly T[]) {
  const first = stops[0]
  if (!first) return []
  const times = stops.map((item) => item.utcMs)
  const pad = 45 * 60000
  const end = Math.max(...stops.map((item) => item.playback?.endUtcMs ?? item.utcMs))
  times.push(end + pad)
  return times.map((to, index) => {
    const from = times[index - 1] ?? first.utcMs - pad
    return {
      item: stops[index],
      gradient: daylightGradient(first.site, from, to),
      minutes: (to - from) / 60000,
      cursor(at: number) {
        return at >= from && at < to ? ((at - from) / (to - from)) * 100 + '%' : undefined
      },
    }
  })
}
