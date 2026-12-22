import type { ScenarioOpening } from '../../scenarios'
import { resolveOpeningTime } from '../../scenarios/time'
import type { AppliedMeteor } from '../../observer/authoredSky'
import { offsetText } from '../../observer/meteorSchedule'
import { significant, standalone } from '../../observer/measurements'
import { meteorFacts } from '../../observer/meteorSummary'

// The compact list and its inspector share a readable independent unit.
// Keep the scientific editors, graph units and scenario values in milligrams.
export function compositionMass(mg: number) {
  if (mg >= 1000 && mg < 100000) return significant(mg / 1000, 5) + ' g'
  return standalone(mg, 'mg', { significantDigits: 5 })
}

// An unnamed sky has no opening yet. Its event display must remain anchored
// to the start, even as the live clock advances through the sky.
export function compositionOrigin(epoch: number, opening: ScenarioOpening | null) {
  return opening ? resolveOpeningTime(epoch, opening.time) : epoch
}

export function compositionEntries(events: readonly AppliedMeteor[], origin: number) {
  return events.map((event) => {
    const facts = meteorFacts(event, events)
    const offset = event.entry.utcMs - origin
    return {
      id: event.definition.id,
      name: event.definition.name || event.shower.singular,
      facts,
      event,
      mass: compositionMass(event.entry.massMg),
      offset,
      stamp: offsetText(offset),
    }
  })
}
export type CompositionEntry = ReturnType<typeof compositionEntries>[number]

export function trackGeometry(items: readonly CompositionEntry[], width: number) {
  const start = Math.min(0, ...items.map((item) => item.offset))
  const end = Math.ceil(Math.max(0, ...items.map((item) => item.offset)) / 1000) * 1000 + 4000
  const at = (offset: number) => (offset - start) / (end - start)
  const groups: { fraction: number; entries: CompositionEntry[] }[] = []
  for (const item of items) {
    const fraction = at(item.offset)
    const last = groups.at(-1)
    if (last && (fraction - last.fraction) * width < 44) last.entries.push(item)
    else groups.push({ fraction, entries: [item] })
  }
  return { start, end, at, groups }
}
