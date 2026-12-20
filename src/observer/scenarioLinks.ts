import { shallowReactive, shallowRef } from 'vue'
import type { LocalScenario } from '../persistence'
import type { Scenario } from '../scenarios'
import { sameSettings } from './workProtection'

/** Each visit owns its association. A guided visit never borrows the ID of
 * the observation that Leave example will restore. */
export function skyLink(baseline: Scenario | null, custom = false, temporary = false) {
  return shallowReactive({
    record: null as LocalScenario | null,
    baseline,
    custom,
    temporary,
  })
}
export type SkyLink = ReturnType<typeof skyLink>

export function changedSky(link: SkyLink, sky: Scenario) {
  if (!link.record && (link.temporary || link.custom)) return link.custom
  const baseline = link.record?.scenario ?? link.baseline
  return (
    !!baseline &&
    (!sameSettings(sky.sky, baseline.sky) || !sameSettings(sky.presentation, baseline.presentation))
  )
}

export function useScenarioLinks() {
  const current = shallowRef(skyLink(null))
  let origin: { link: SkyLink; sky: Scenario | null } | null = null

  function start(baseline: Scenario | null, custom = false) {
    origin = null
    current.value = skyLink(baseline, custom)
  }

  function visit(sky: Scenario | null) {
    origin ??= { link: current.value, sky }
    current.value = skyLink(null, false, true)
  }

  function leave() {
    if (origin) current.value = origin.link
    origin = null
  }

  function forget(id: string) {
    for (const link of [current.value, origin?.link]) {
      if (link?.record?.id === id) {
        link.record = null
        link.custom = true
      }
    }
  }

  // A tab can rename a row that was changed elsewhere since the live sky
  // was opened. Only adopt the new revision for matching prior revisions.
  function rename(record: LocalScenario, previous: string) {
    for (const link of [current.value, origin?.link]) {
      if (link?.record?.id === record.id) {
        link.record =
          link.record.revision === previous ? record : { ...link.record, name: record.name }
      }
    }
  }

  return { current, start, visit, leave, forget, rename, origin: () => origin }
}
