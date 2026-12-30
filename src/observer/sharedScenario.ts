import {
  authoredScenarioVersion,
  resolveScenario,
  scenarioFormatVersion,
  type Scenario,
} from '../scenarios'
import type { View } from './view'

export const siteFields = [
  ['latitudeDeg', 'Latitude', -90, 90],
  ['longitudeDeg', 'Longitude', -180, 180],
  ['elevationM', 'Elevation (m)', -500, 10000],
] as const

export function sharingDraft(saved: Scenario) {
  const { site } = saved.sky
  return {
    alternate: false,
    omit: false,
    latitudeDeg: String(site.latitudeDeg),
    longitudeDeg: String(site.longitudeDeg),
    elevationM: String(site.elevationM),
    view: null as Readonly<View> | null,
  }
}

export function canOmitAurora(saved: Scenario) {
  return saved.aurora?.placement.kind === 'creative' && !saved.aurora.enabled
}

// Preserve all scientific stamps, including the original meteor sources.
// Removing an inactive creative anchor can return the copy to v1 or v2.
export function sharedScenario(saved: Scenario, draft: ReturnType<typeof sharingDraft>) {
  const site = { ...saved.sky.site }
  const errors: Partial<Record<keyof typeof site, string>> = {}
  if (draft.alternate)
    for (const [key, , min, max] of siteFields) {
      const raw = draft[key].trim()
      const n = Number(raw)
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !(n >= min && n <= max))
        errors[key] = 'Enter a value from ' + min + ' to ' + max + '.'
      else site[key] = n
    }
  if (Object.keys(errors).length)
    return { errors, scenario: null, issue: 'Check the shared location.' }
  const { aurora: _aurora, ...rest } = saved
  const source =
    draft.omit && canOmitAurora(saved)
      ? {
          ...rest,
          formatVersion:
            saved.sky.exploration || saved.sky.atmosphere || saved.sky.meteorControls
              ? saved.formatVersion
              : saved.meteors
                ? authoredScenarioVersion
                : scenarioFormatVersion,
        }
      : saved
  const result = resolveScenario({
    ...source,
    sky: {
      ...saved.sky,
      site,
      // A substitute location must never disclose the original place or zone.
      ...(draft.alternate &&
        saved.sky.exploration && {
          exploration: {
            name: 'Custom location',
            zone: 'UTC',
            activity: saved.sky.exploration.activity,
          },
        }),
    },
    opening: { ...saved.opening, view: draft.view ? { ...draft.view } : saved.opening.view },
  })
  return result.ok
    ? { errors, scenario: result.scenario, issue: '' }
    : { errors, scenario: null, issue: 'This copy cannot be reproduced.' }
}
