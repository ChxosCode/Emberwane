import { token } from '../persistence/identity'
import {
  createMeteor,
  type AuthoredId,
  type MeteorResult,
  type MeteorValues,
  type ResolvedMeteor,
} from '../scenarios/meteors'
import type { ScenarioSky } from '../scenarios'
import { resolveDefaults, showerKey } from '../simulation/showers'
import { experimentEntry } from '../simulation/solutions/experiment'
import type { Calculation } from './flightCalculation'
import type { AppearanceSlot } from './useAppearance'
import type { FlightInspection } from './useFlightInspection'
import { sameSettings } from './workProtection'

/** Allocate once per new authoring action, never during capture or replay. */
export function newMeteorId(): AuthoredId {
  return `authored:${token()}`
}

export interface AuthoringRequest {
  /** Assigned once by the caller, independently of the simulation seed. */
  readonly id: AuthoredId
  readonly role?: MeteorValues['role']
  readonly appearance?: AppearanceSlot | 'sky'
  readonly delaySeconds?: 0 | 5 | 10
  /** Editor text has a separate owner from the last applied inputs. */
  readonly hasDrafts: boolean
}

function blocked(message: string): MeteorResult {
  return { ok: false, issues: [{ code: 'invalid', path: 'experiment', message }] }
}

/** Snapshot a ready, generated Flight. This is deliberately independent of
 * the much broader private workspace capture. It never applies or saves. */
export function captureMeteor(
  ui: FlightInspection,
  sky: ScenarioSky,
  request: AuthoringRequest,
): MeteorResult {
  if (request.hasDrafts !== false)
    return blocked('Finish editing or restore the applied values first.')
  const { selected, active, trial, trialBreakup, applied } = ui
  if (
    !ui.inspecting ||
    ui.trainMode ||
    ui.recoveryMode ||
    !selected ||
    !!selected.draws !== !!applied ||
    ui.experimentReason ||
    ui.trialStatus !== 'ready' ||
    !trial ||
    active?.model !== 'experiment' ||
    ui.activeBlocked ||
    active.branchId !== undefined
  )
    return blocked('Select a completed experiment in Flight.')

  // A failed request may still have a successful predecessor. Require the
  // selected whole solution, its inputs and the last accepted job to agree.
  if (
    !sameSettings(ui.lastSuccessfulTrial, trial) ||
    !sameSettings(ui.lastSuccessfulBreakup, trialBreakup) ||
    !sameSettings(active.experiment, trial) ||
    !sameSettings(active.system?.settings ?? null, trialBreakup)
  )
    return blocked('The requested experiment has not been calculated.')

  const { id, utcMs, showerId, showerVersion, populationId } = selected
  if (
    !applied &&
    (sky.shower.id !== showerId ||
      sky.shower.version !== showerVersion ||
      selected.massMg < sky.minimumMg)
  )
    return blocked('The original entry is absent from this observation.')

  const look =
    request.appearance === 'A' ? ui.appearanceA : request.appearance === 'B' ? ui.appearanceB : null
  const result = createMeteor(
    {
      id: applied?.definition.id ?? request.id,
      ...(applied?.definition.name && { name: applied.definition.name }),
      role: applied?.definition.role ?? request.role ?? 'replacement',
      source: applied?.definition.source ?? {
        id,
        utcMs,
        showerId,
        showerVersion,
        populationId,
        seed: sky.seed,
      },
      ...(applied?.definition.placement && { placement: applied.definition.placement }),
      time: applied?.definition.time ?? {
        kind: 'absolute',
        utcMs: utcMs + (request.role === 'addition' ? (request.delaySeconds ?? 5) * 1000 : 0),
      },
      profile: ui.resolvedProfile,
      experiment: trial,
      breakup: trialBreakup,
      spectrum: !ui.spectral
        ? null
        : ui.useMaterial
          ? {
              kind: 'material',
              settings: {
                lines: ui.emissionSettings.lines,
                evolution: ui.emissionSettings.evolution,
              },
              composition: ui.compositionSettings,
            }
          : { kind: 'lines', settings: ui.emissionSettings },
      appearance:
        applied && request.appearance === undefined
          ? applied.definition.appearance
          : look && {
              optics: look.optics,
              corePx: look.corePx,
              envelope: look.envelope,
              glare: look.glare,
            },
    },
    sky.epochUtcMs,
  )
  if (!result.ok) return result
  const { original, shower } = result.value
  const profile =
    applied?.definition.profile ??
    resolveDefaults(shower, populationId, sky.profile, sky.structure).profile
  const expected = applied?.incident ?? original
  if (
    profile !== ui.resolvedProfile ||
    !ui.matchesSource(expected, profile) ||
    showerKey(shower) !== showerKey(ui.shower) ||
    !sameSettings(expected, selected) ||
    !sameSettings(experimentEntry(expected, trial), active.entry)
  )
    return blocked('The selected flight no longer matches this observation.')
  return result
}

/** Use the same worker and reply validation as the private experiment.
 * Inspector-only Thermal comparison options never change an applied trial. */
export function meteorCalculation(
  { definition, shower, incident }: ResolvedMeteor,
  serial: number,
): Calculation {
  return Object.freeze({
    serial,
    showerKey: showerKey(shower),
    model: 'experiment',
    entry: incident,
    profile: definition.profile,
    experiment: definition.experiment,
    ...(definition.breakup ? { breakup: definition.breakup } : {}),
    camo: false,
    shell: false,
  })
}
