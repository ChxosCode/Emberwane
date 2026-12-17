import type { Entry } from '../simulation/arrivals'
import type { FragmentSettings } from '../simulation/fragmentation/types'
import type { MaterialProfileId } from '../simulation/materials'
import {
  numericalSolution,
  traceBytes,
  type Trace,
  type Model,
  type Experiment,
} from '../simulation/solutions'
import { resolveTraceInputs } from '../simulation/solutions/trace'
import { validateDiagnosticTrace, validateTimeline } from '../simulation/solutions/validation'
import { solverLimit, type CalculationFailure } from './calculationFailure'
import { sameSettings } from './workProtection'

export type Numerical = Exclude<Model, 'empirical'>
export type Calculation = Readonly<{
  serial: number
  showerKey: string
  entry: Entry
  model: Numerical
  profile: MaterialProfileId
  experiment?: Experiment
  breakup?: FragmentSettings
  camo: boolean
  shell: boolean
}>
export type CalculationResult = { serial: number } & (
  | { trace: Trace; showerKey: string; profile: MaterialProfileId }
  | { error: string; issue?: CalculationFailure }
)

export function decodeFlight(job: Calculation, reply: CalculationResult) {
  if (
    job.serial !== reply.serial ||
    !('trace' in reply) ||
    'error' in reply ||
    reply.showerKey !== job.showerKey ||
    reply.profile !== job.profile
  )
    throw new Error('Unexpected calculation response')
  const { trace } = reply
  const { assigned, entry, stride, material, photometry } = resolveTraceInputs(
    job.entry,
    job.model,
    job.experiment,
    {
      profile: job.profile,
      ...(job.breakup ? { breakup: job.breakup } : {}),
      camo: job.camo,
      surfaceMassFraction: job.shell ? 0.25 : 1,
    },
  )
  // The serial identifies the owner. The physical trace must independently
  // agree with the resolved inputs, including trial-adjusted velocity.
  const density =
    job.model === 'classical' ? assigned.classical.bulkDensityKgM3 : material.bulkDensityKgM3
  if (
    trace.model !== job.model ||
    !sameSettings(entry, trace.entry) ||
    !sameSettings(job.experiment ?? null, trace.experiment) ||
    !sameSettings(photometry, trace.photometry) ||
    !sameSettings(job.breakup, trace.layout?.settings) ||
    trace.stride !== stride ||
    trace.densityKgM3 !== density ||
    trace.layout?.branches.some(
      (b) => b.densityKgM3 !== (b.kind === 'grain' ? assigned.grainDensityKgM3 : density),
    )
  )
    throw new Error('Unexpected trajectory')
  validateDiagnosticTrace(trace)
  const solution = numericalSolution(trace)
  validateTimeline(solution)
  return { solution, bytes: traceBytes(trace) }
}

export function describeFailure(job: Calculation, issue: CalculationFailure, detail?: string) {
  if (solverLimit(issue)) {
    const limit = issue === 'step-limit' ? 'step' : 'time'
    const reason = 'The solver reached its ' + limit + ' limit.'
    if (job.model !== 'experiment') return reason + ' Try a different model.'
    if (job.breakup && issue === 'step-limit' && job.breakup.mode !== 'split')
      return (
        reason +
        (job.breakup.mode === 'dust'
          ? ' Try fewer mass bins.'
          : ' Try fewer mass bins or release batches.')
      )
    return reason + ' Adjust the physical settings or restore the previous trial.'
  }
  if (issue === 'resources') return 'Insufficient memory. Close other applications and retry.'
  if (issue === 'invalid') return 'Could not read the calculated flight.'
  return detail || 'Could not run the physics worker.'
}
