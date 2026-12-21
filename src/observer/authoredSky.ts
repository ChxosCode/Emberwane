import { resolveMeteorSet, type AuthoredMeteor, type ResolvedMeteor } from '../scenarios/meteors'
import { withName } from '../scenarios/meteors/names'
import { meteorLimit } from '../scenarios/validation'
import { compileComposition } from '../simulation/composition'
import { compileEmission } from '../simulation/emission'
import { compileMaterialEmission, type EmissionSource } from '../simulation/emission/composition'
import { LIGHT_HISTORY_MS, type SkyFlight } from '../simulation/flights/exposure'
import type { FlightSolution } from '../simulation/solutions'
import { meteorCalculation } from './authoredMeteor'
import { decodeFlight, type CalculationResult } from './flightCalculation'
import { sameSettings } from './workProtection'

export interface AppliedMeteor extends ResolvedMeteor {
  readonly solution: FlightSolution
  readonly emission: EmissionSource | null
  readonly bytes: number
}

export interface AuthoredSky {
  readonly definitions: readonly AuthoredMeteor[]
  readonly events: readonly AppliedMeteor[]
  readonly excluded: readonly string[]
  find(id: string): AppliedMeteor | undefined
}

/** Include the source stream even if another shower is running. A stable
 * ordinal within a simultaneous group disambiguates otherwise identical picks. */
export function authoredLabel(sky: AuthoredSky, id: string) {
  const event = sky.find(id)
  if (!event) return ''
  const simultaneous = sky.events.filter((e) => e.entry.utcMs === event.entry.utcMs)
  const suffix =
    simultaneous.length > 1
      ? ' ' + (simultaneous.indexOf(event) + 1) + ' of ' + simultaneous.length
      : ''
  const source = 'Authored ' + event.shower.singular + suffix
  return event.definition.name ? event.definition.name + ' · ' + source : source
}

export const emptyAuthored: AuthoredSky = Object.freeze({
  definitions: Object.freeze([]),
  events: Object.freeze([]),
  excluded: Object.freeze([]),
  find: () => undefined,
})

// One worker at a time, with no reference to the live Flight queue. The
// observer can keep presenting its previous sky until the entire set is ready.
function calculate(event: ResolvedMeteor, signal: AbortSignal): Promise<AppliedMeteor> {
  return new Promise((resolve, reject) => {
    const job = meteorCalculation(event, 1)
    const worker = new Worker(new URL('./physics.worker.ts', import.meta.url), { type: 'module' })
    const abort = () => fail(signal.reason)
    const timer = setTimeout(
      () => fail(new Error('The authored flight stopped responding.')),
      30000,
    )
    function done() {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      worker.terminate()
    }
    function fail(reason: unknown) {
      done()
      reject(reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onerror = worker.onmessageerror = () =>
      fail(new Error('The meteor worker was interrupted.'))
    worker.onmessage = ({ data }: MessageEvent<CalculationResult>) => {
      done()
      try {
        if ('error' in data)
          throw Error('The authored flight could not be calculated. Check the experiment or retry.')
        const { solution, bytes } = decodeFlight(job, data)
        const spectrum = event.definition.spectrum
        const emission = !spectrum
          ? null
          : spectrum.kind === 'lines'
            ? compileEmission(spectrum.settings)
            : compileMaterialEmission(
                solution,
                compileComposition(solution, spectrum.composition),
                spectrum.settings,
              )
        resolve(Object.freeze({ ...event, solution, emission, bytes }))
      } catch (error) {
        reject(error)
      }
    }
    try {
      worker.postMessage(job)
    } catch (error) {
      fail(error)
    }
  })
}

export async function prepareAuthored(
  definitions: readonly AuthoredMeteor[] | undefined,
  epoch: number,
  signal: AbortSignal,
  previous = emptyAuthored,
  progress?: (completed: number, total: number) => void,
): Promise<AuthoredSky> {
  signal.throwIfAborted()
  if (!definitions?.length) return emptyAuthored
  if (definitions.length > meteorLimit)
    throw Error(
      'This sky already has ' +
        meteorLimit +
        ' authored meteors. Remove one before adding another.',
    )
  const set = resolveMeteorSet(definitions, epoch)
  if (!set.ok) throw Error(set.issues[0]!.message)
  const events: AppliedMeteor[] = []
  const byId = new Map<string, AppliedMeteor>()
  let total = 0
  for (const meteor of set.value.events) {
    const old = previous.find(meteor.entry.id)
    let event: AppliedMeteor
    if (
      old &&
      old.entry.utcMs === meteor.entry.utcMs &&
      sameSettings(old.definition, meteor.definition)
    ) {
      event = old
    } else if (
      old &&
      old.entry.utcMs === meteor.entry.utcMs &&
      sameSettings(withName(old.definition, meteor.definition.name ?? ''), meteor.definition)
    ) {
      // A rename or its undo keeps both the solved flight and compiled light.
      event = Object.freeze({ ...old, definition: meteor.definition })
    } else {
      try {
        event = await calculate(meteor, signal)
      } catch (error) {
        signal.throwIfAborted()
        throw new Error(
          'Meteor ' +
            (events.length + 1) +
            ' of ' +
            set.value.events.length +
            ' · ' +
            (error instanceof Error ? error.message : 'Could not prepare the flight.'),
        )
      }
    }
    signal.throwIfAborted()
    total += event.bytes
    if (total > 32 * 1024 * 1024)
      throw Error(
        'These flights exceed the 32 MiB trajectory budget. Simplify the breakup or remove an event.',
      )
    events.push(event)
    byId.set(event.entry.id, event)
    progress?.(events.length, set.value.events.length)
  }
  return Object.freeze({
    events: Object.freeze(events),
    definitions: Object.freeze(events.map((e) => e.definition)),
    excluded: Object.freeze(
      events.filter((e) => e.definition.role === 'replacement').map((e) => e.original.id),
    ),
    find: (id: string) => byId.get(id),
  })
}

// Filter the full source history, including the shutter and immediate wake.
// The selected entry, if any, is rendered separately with its private preview.
export function composeFlights(
  sky: AuthoredSky,
  generated: readonly SkyFlight[],
  utcMs: number,
  suspended = false,
): readonly SkyFlight[] {
  if (!sky.events.length) return generated
  const flights = generated.filter((f) => !sky.excluded.includes(f.entry.id))
  if (!suspended)
    for (const { solution } of sky.events) {
      if (
        solution.onsetMs <= utcMs &&
        solution.endMs + LIGHT_HISTORY_MS >= utcMs &&
        solution.light.peak
      )
        flights.push(solution)
    }
  return flights
}
