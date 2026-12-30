import type { ObserverSite } from '../astronomy/earth'
import { record } from '../scenarios/fields'
import { placeFields, readSite } from './locationFields'
import { chicago, type Place } from './places'

const key = 'emberwane.lastSite'
type Location = { site: ObserverSite; place: Place }
const readLocation = record<Location>({ site: readSite, place: record(placeFields) })

export function startupSite(): Location {
  try {
    const saved = window.localStorage.getItem(key)
    const parsed = saved && readLocation(JSON.parse(saved), '', [])
    if (parsed) return parsed
  } catch {
    // Private browsing and malformed preferences still allow local exploration.
  }
  return chicago
}

export function rememberSite({ site, place }: Location) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ site, place }))
  } catch {
    // Storage is optional. Keep the successfully rendered location in this tab.
  }
}
