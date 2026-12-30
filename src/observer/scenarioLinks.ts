import { shallowReactive, shallowRef } from 'vue'
import type { LocalScenario, WorkspaceSession } from '../persistence'
import type { Scenario } from '../scenarios'
import { skySettings } from '../exploration/seasons'
import { sameSettings } from './workProtection'

/** Each visit owns its association. A guided visit never borrows the ID of
 * the observation that Leave example will restore. */
export function skyLink(baseline: Scenario | null, custom = false, temporary = false) {
  return shallowReactive({
    record: null as LocalScenario | null,
    // Display provenance belongs to this visit only. It never identifies a
    // local record or authorizes an update to a similarly named scenario.
    importedTitle: null as string | null,
    // Only acquisition, explicit resume or a committed transfer supplies this.
    // Merely opening a named sky leaves its private work unclaimed.
    session: null as WorkspaceSession | null,
    baseline,
    // Only a deliberate Apply opening may replace a named sky's opening.
    openingEdited: false,
    custom,
    // A resumed investigation can refer to an older definition and opening.
    // Keep that distinction until the user explicitly saves the sky.
    diverged: false,
    temporary,
  })
}
export type SkyLink = ReturnType<typeof skyLink>

export function changedSky(link: SkyLink, sky: Scenario) {
  if (!link.record && (link.custom || link.openingEdited)) return true
  if (!link.record && link.temporary && !link.baseline)
    return !!sky.meteors || !!sky.aurora || !!sky.clouds
  const baseline = link.record?.scenario ?? link.baseline
  return (
    !!baseline &&
    (!sameSettings(sky.meteors, baseline.meteors) ||
      !sameSettings(sky.aurora, baseline.aurora) ||
      !sameSettings(sky.clouds, baseline.clouds) ||
      !sameSettings(
        skySettings(sky, link.temporary && !link.record),
        skySettings(baseline, link.temporary && !link.record),
      ) ||
      !sameSettings(sky.presentation, baseline.presentation) ||
      ((link.diverged || link.openingEdited) && !sameSettings(sky.opening, baseline.opening)))
  )
}

export function useScenarioLinks() {
  const current = shallowRef(skyLink(null))
  let origin: { link: SkyLink; sky: Scenario | null; hasDrafts: boolean } | null = null

  let release: ((session: WorkspaceSession) => void) | undefined
  type Retirement = (link: SkyLink, removed: boolean, release: () => void) => void
  let onRetirement: Retirement | undefined
  function onRetire(handler: Retirement) {
    onRetirement = handler
  }
  function onRelease(handler: (session: WorkspaceSession) => void) {
    release = handler
  }
  // A parked origin is still recoverable in this visit. Only retire a link
  // when the observer actually commits the change that removes it.
  function retire(link: SkyLink, removed = false) {
    const finish = () => {
      if (link.session) release?.(link.session)
      link.session = null
    }
    if (onRetirement) onRetirement(link, removed, finish)
    else finish()
  }

  // Applying a draft continues its own unnamed slot, including a temporary
  // guide becoming a custom sky. A named or parked slot never moves here.
  function configure(baseline: Scenario | null, custom: boolean) {
    const link = current.value
    if (link.record) return start(baseline, custom)
    if (origin) retire(origin.link)
    origin = null
    link.diverged = false
    link.temporary = false
    link.openingEdited = false
    link.importedTitle = null
    link.baseline = baseline
    link.custom = custom
  }

  function dispose() {
    retire(current.value, true)
    if (origin) retire(origin.link, true)
    origin = null
  }

  function start(baseline: Scenario | null, custom = false) {
    retire(current.value)
    if (origin) retire(origin.link)
    origin = null
    current.value = skyLink(baseline, custom)
  }

  function visit(sky: Scenario | null, hasDrafts = false) {
    if (origin) retire(current.value)
    else origin = { link: current.value, sky, hasDrafts }
    current.value = skyLink(null, false, true)
  }

  function leave() {
    if (!origin) return
    retire(current.value)
    current.value = origin.link
    origin = null
  }

  function forget(id: string) {
    for (const link of [current.value, origin?.link]) {
      if (link?.record?.id === id) {
        link.record = null
        link.diverged = false
        retire(link, true)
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

  return {
    current,
    start,
    configure,
    visit,
    leave,
    forget,
    rename,
    onRelease,
    onRetire,
    dispose,
    origin: () => origin,
  }
}
