import type { ObserverSite } from '../../../src/astronomy/earth'
import { siteFields } from '../../../src/observer/sharedScenario'
import { references } from './reference'

export type NamedSite = ObserverSite & { name: string }
export const referenceSites = (['N1', 'H1', 'H2', 'M1', 'M3'] as const).map((id) => ({
  id,
  site: references[id].site,
}))

export function siteDraft(site: ObserverSite) {
  return {
    latitudeDeg: String(site.latitudeDeg),
    longitudeDeg: String(site.longitudeDeg),
    elevationM: String(site.elevationM),
  }
}

// Keep incomplete coordinates as typed, including a lone sign or decimal point.
// A blank coordinate must never silently move the observer to zero.
export function readSite(draft: ReturnType<typeof siteDraft>) {
  const position = { latitudeDeg: 0, longitudeDeg: 0, elevationM: 0 }
  const errors: Partial<Record<keyof ObserverSite, string>> = {}
  for (const [key, , min, max] of siteFields) {
    const raw = draft[key].trim().replace(/^−/, '-')
    const value = Number(raw)
    if (
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ||
      !(value >= min && value <= max)
    )
      errors[key] = 'Enter a value from ' + min + ' to ' + max + '.'
    else position[key] = value
  }
  const preset = referenceSites.find(({ site }) =>
    siteFields.every(([key]) => site[key] === position[key]),
  )
  const site: NamedSite | null = Object.keys(errors).length
    ? null
    : { ...position, name: preset?.site.name ?? 'Custom' }
  return { errors, site, id: site && preset ? preset.id : 'custom' }
}
