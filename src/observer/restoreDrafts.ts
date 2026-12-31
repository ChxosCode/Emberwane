import { withMeteorControls } from '../simulation/arrivals/controls'
import { parseUtc } from '../astronomy/time'
import { cometCatalog } from '../astronomy/comets/catalog'
import type { EditorDraft, WorkingSnapshot } from '../persistence/workspace'
import { checkShower, currentCatalog } from '../scenarios/compatibility'
import type { Scenario, ScenarioIssue } from '../scenarios/types'
import { readValues } from '../scenarios/validation'
import { breakupDefaults } from '../simulation/fragmentation/settings'
import { catalogShowerKey, showerRegistry } from '../simulation/showers'
import { experimentLimits } from '../simulation/solutions/experiment'
import { setupDraft, type SetupDraft } from './setupDraft'
import { setupDrafts } from './workspaceDrafts'

function invalid(): never {
  throw new RangeError('This workspace contains unsupported editor fields or staged settings.')
}

// These are editor field identifiers, never paths to assign. Their text can
// be invalid or empty, and is passed only to a matching editor after commit.
function supported({ editor, field }: EditorDraft) {
  switch (editor) {
    case 'camera':
      return ['azimuth', 'altitude', 'fov'].includes(field)
    case 'conditions':
      return field === 'observerSeed'
    case 'aurora':
    case 'activity':
      return field === 'seed'
    case 'experiment':
      return Object.hasOwn(experimentLimits, field)
    case 'breakup':
      return (
        field !== 'mode' && field !== 'trigger' && Object.hasOwn(breakupDefaults('split'), field)
      )
    case 'composition':
      return /^(fractions|preferences)\.(sodium|magnesium|iron)$/.test(field)
    case 'train':
      return /^wind\.(85|90|95)\.(eastMS|northMS)$/.test(field)
    case 'recovery':
      return field === 'hip'
    default:
      return false
  }
}

// Reuse the sky and shower readers for every staged choice. Parse only the
// last committed location. The native editors validate any raw overrides.
function readSetup(scenario: Scenario, rows: readonly EditorDraft[]): SetupDraft {
  const fields = new Map(rows.map(({ field, text }) => [field, text]))
  const value = (field: string) => fields.get(field) ?? invalid()
  const committed = (field: string) => fields.get('committed.' + field) ?? value(field)
  const coordinate = (field: string) => {
    const text = committed(field)
    if (!/^-?(?:\d+|\d*\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) invalid()
    return Number(text)
  }
  const epochUtcMs = parseUtc(committed('date'), committed('time'))
  const site = {
    latitudeDeg: coordinate('latitudeDeg'),
    longitudeDeg: coordinate('longitudeDeg'),
    elevationM: coordinate('elevationM'),
  }
  const limit = value('conditions.limit')
  const conditions = {
    skyMag: Number(value('conditions.skyMag')),
    extinction: Number(value('conditions.extinction')),
    moonlight: value('conditions.moonlight') === 'true',
    sunlight: value('conditions.sunlight') === 'true',
    sensitivity: Number(value('conditions.sensitivity')),
    limit: limit === 'null' ? null : Number(limit),
    azimuthDeg: Number(value('conditions.azimuthDeg')),
    observerSeed: Number(value('conditions.observerSeed')),
  }
  const choices = showerRegistry.list.map((shower) => {
    const { id, version } = shower
    const prefix = 'shower.' + catalogShowerKey(shower) + '.'
    const issues: ScenarioIssue[] = []
    const values = readValues(
      {
        sky: {
          epochUtcMs,
          site,
          landscapeId: value('landscapeId'),
          shower: { id, version },
          seed: Number(value('seed')),
          model: value(prefix + 'model'),
          profile: value(prefix + 'profile'),
          structure: value(prefix + 'structure'),
          minimumMg: Number(value(prefix + 'minimumMg')),
          conditions,
        },
        presentation: {
          ...scenario.presentation,
          entries: value('entries') === 'true',
          flights: value('flights') === 'true',
          paths: value('paths') === 'true',
          enhanced: value('enhanced') === 'true',
          spectral: value('spectral') === 'true',
          optics: value('optics'),
        },
        opening: scenario.opening,
      },
      'workspace.setup',
      issues,
    )
    if (!values || !checkShower(values.sky, currentCatalog, issues) || issues.length) invalid()
    const { model, profile, structure, minimumMg } = values.sky
    return { values, choice: { shower, model, profile, structure, minimumMg } }
  })
  const selected = choices.find(({ choice }) => catalogShowerKey(choice.shower) === value('shower'))
  if (!selected) invalid()
  const { sky, presentation } = selected.values
  const { entries, flights, paths, enhanced, spectral, optics } = presentation
  const draft = setupDraft({
    ...selected.choice,
    ...(scenario.sky.atmosphere && { atmosphere: scenario.sky.atmosphere }),
    ...(scenario.sky.lunarEclipses && { lunarEclipses: scenario.sky.lunarEclipses }),
    observation: { epochUtcMs, site },
    seed: sky.seed,
    conditions: { ...sky.conditions },
    landscapeId: sky.landscapeId,
    entries,
    flights,
    paths,
    enhanced,
    spectral,
    optics,
  })
  for (const { choice } of choices)
    Object.assign(
      draft.choices.find((c) => c.shower === choice.shower)!,
      { ...choice, shower: withMeteorControls(choice.shower, scenario.sky.meteorControls) },
    )

  // A user may have changed the date since choosing the target, or still
  // be typing an invalid date. Check IDs here and visibility at application.
  const comet = (key: string) => {
    const id = fields.get(key)
    return id === undefined ? undefined : (cometCatalog.find((c) => c.id === id)?.id ?? invalid())
  }
  draft.requestedComet = comet('comet.requested')
  draft.centerComet = comet('comet.center')
  draft.skipOpening = fields.get('opening.skip') === 'true'

  // Only canonical strings emitted by setupDrafts can become options. This
  // also rejects coercions such as an empty seed silently becoming zero.
  for (const { field, text } of setupDrafts(draft)) {
    if (fields.get(field) !== text) invalid()
    fields.delete(field)
  }
  for (const field of Object.keys(draft.location)) {
    if (!fields.delete(field)) invalid()
    fields.delete('committed.' + field)
  }
  fields.delete('raw.seed')
  fields.delete('raw.conditions.observerSeed')
  if (fields.size) invalid()
  return draft
}

/** Run on a validated, detached snapshot before changing the active visit. */
export function validateWorkspaceDrafts(snapshot: WorkingSnapshot): SetupDraft | undefined {
  const setup: EditorDraft[] = []
  for (const row of snapshot.observation.drafts) {
    if (row.editor === 'setup') setup.push(row)
    else if (!supported(row)) invalid()
  }
  for (const study of [snapshot.investigation, snapshot.previous]) {
    if (study && !study.drafts.every(supported)) invalid()
  }
  return setup.length ? readSetup(snapshot.scenario, setup) : undefined
}
