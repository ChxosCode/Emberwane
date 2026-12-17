import { calculationFailure } from './calculationFailure'
import { solveTrace, traceTransfers } from '../simulation/solutions/trace'
import type { Calculation, CalculationResult } from './flightCalculation'

self.onmessage = ({ data }: MessageEvent<Calculation>) => {
  const { serial, entry, model, experiment, camo, shell, profile } = data
  try {
    const trace = solveTrace(entry, model, experiment, {
      profile,
      ...(data.breakup ? { breakup: data.breakup } : {}),
      camo,
      surfaceMassFraction: shell ? 0.25 : 1,
    })
    postMessage({ serial, trace, profile, showerKey: data.showerKey } satisfies CalculationResult, {
      transfer: traceTransfers(trace),
    })
  } catch (error) {
    postMessage({
      serial,
      issue: calculationFailure(error),
      error: error instanceof Error ? error.message : 'Calculation failed',
    } satisfies CalculationResult)
  }
}
