import { examples, type ExampleId, type ObservationBookmark } from './examples'
import { cometName } from '../astronomy/comets/catalog'
import { elapsedTime } from './playback'
import type { Confirmation } from './workProtection'
import type { FlightInspection } from './useFlightInspection'
import type { WorkspaceRequest } from './useWorkspaceModules'

export interface VisitOrigin {
  readonly demo: boolean
  readonly name: string
  readonly time: string
  readonly playing: boolean
  readonly rate: number
  readonly hasExperiment: boolean
  readonly summary: string
}

const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

// The outer observation stays parked across any number of example switches.
// Give navigation just its description, without handing UI controls the bookmark.
export function describeOrigin(
  saved: ObservationBookmark | null,
  title?: string | null,
): VisitOrigin | null {
  if (!saved) return null
  const { playing, rate } = saved
  const name = !saved.observation
    ? 'Fictional demo'
    : (title ??
      cometName(saved.openingComet) ??
      saved.observation.exploration?.name ??
      (saved.flights || saved.entries ? saved.shower.name : 'Sky map'))
  const time = saved.observation
    ? date.format(saved.utcMs) + ' · ' + new Date(saved.utcMs).toISOString().slice(11, 19) + ' UTC'
    : elapsedTime(saved.elapsedSeconds)
  const hasExperiment = !!saved.experiment
  const summary = [name, time, playing ? 'Resumes at ' + rate + '×' : 'Paused']
  if (hasExperiment) summary.push('Saved experiment')
  return {
    demo: !saved.observation,
    name,
    time,
    playing,
    rate,
    hasExperiment,
    summary: summary.join(' · '),
  }
}

export type Exit = 'leave' | 'return' | 'continue' | 'flight'

export function restoreRoute(
  ui: Pick<
    FlightInspection,
    'inspecting' | 'trainMode' | 'recoveryMode' | 'shower' | 'flightsEnabled'
  >,
  entriesEnabled: boolean,
  hasAuthoredMeteors = false,
) {
  if (ui.inspecting) {
    return [
      (ui.trainMode || ui.recoveryMode) && 'Back to flight',
      'Experiment',
      'Physical',
      'Restore last experiment',
    ]
      .filter(Boolean)
      .join(' → ')
  }
  // Activity remains available with entry markers alone. A mixed sky uses
  // the generic "Meteor flights" label in Sky → Meteors.
  const layer = hasAuthoredMeteors ? 'Meteor' : ui.shower.singular
  return [
    'Sky',
    'Meteors',
    !ui.flightsEnabled && !entriesEnabled && 'Turn on ' + layer + ' flights',
    'Meteor activity',
    'Restore last experiment',
  ]
    .filter(Boolean)
    .join(' → ')
}

// Recovery includes a pre-entry interval. Compare with the actual Flight
// span, including its short light history, on both sides of the transition.
export function returnsAtStudyCursor(
  ui: Pick<FlightInspection, 'utcMs' | 'selected' | 'flightStop'>,
) {
  return ui.utcMs >= (ui.selected?.utcMs ?? 0) && ui.utcMs <= ui.flightStop
}

export interface Destination {
  readonly hint?: string
  readonly label: string
  readonly detail: string
}
export type Destinations = Readonly<Record<Exit, Destination>>

export function destinations(origin: VisitOrigin | null, here?: boolean): Destinations {
  return {
    leave: { label: 'Leave example', detail: origin?.summary ?? '' },
    return: {
      label: origin ? 'View example sky' : 'Back to observation',
      detail: origin
        ? 'Restore the example’s time, view and playback from before inspection. Stay in the example.'
        : 'Restore the time, view and playback from before inspection.',
    },
    continue: {
      label: 'Continue from here',
      detail:
        'Keep this time, direction, landscape and conditions. Open paused at the previous zoom with the original sky model.',
    },
    flight: {
      label: 'Back to flight',
      ...(here === undefined ? {} : { hint: here ? 'This time' : 'Prior time' }),
      detail:
        (origin
          ? 'Keep this study and return to the paused flight in this example.'
          : 'Keep this study and return to the paused flight.') +
        (here === undefined
          ? ''
          : here
            ? ' This time is on the Flight timeline, so the cursor stays here.'
            : ' This time is outside the Flight timeline, so the previous Flight cursor is restored.'),
    },
  }
}

export function exitsFor(inspecting: boolean, study: boolean, visiting: boolean, compact: boolean) {
  const primary: Exit | null = study
    ? 'flight'
    : inspecting
      ? 'return'
      : visiting && !compact
        ? 'leave'
        : null
  const other: Exit[] = []
  if (visiting && primary !== 'leave') other.push('leave')
  if (study) other.push('return')
  if (inspecting) other.push('continue')
  return { primary, other, grouped: compact || other.length > 1 }
}

export function interruptedDestination(from: WorkspaceRequest['from'], origin: VisitOrigin | null) {
  // An unsuccessful guided entry never presented the example workspace.
  if (from === 'guided') return origin?.demo ? 'Back to demo' : destinations(null).return.label
  return destinations(origin)[from === 'flight' ? 'flight' : 'return'].label
}

export function exampleConfirmation(
  current: ExampleId,
  target: ExampleId | null,
  origin: VisitOrigin,
  saved = '',
): Confirmation {
  const loss =
    'Your edits in “' +
    examples[current].label +
    '” will be discarded' +
    (saved ? ', including your saved ' + saved : '') +
    '. '
  if (!target)
    return {
      title: 'Leave this example?',
      detail: loss + 'Restore ' + origin.summary + '.',
      action: 'Discard edits and leave',
    }
  const restart = current === target
  const preserved =
    'Use Leave example to return to ' +
    (origin.demo ? 'the fictional demo' : 'your original sky (' + origin.name + ')') +
    (origin.hasExperiment ? ' and recover your saved experiment.' : '.')
  return {
    title: (restart ? 'Restart “' : 'Switch to “') + examples[target].label + '”?',
    detail: loss + (restart ? 'The example will start over. ' : '') + preserved,
    action: restart ? 'Discard edits and restart' : 'Discard edits and switch',
  }
}
