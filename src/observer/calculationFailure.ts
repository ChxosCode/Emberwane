const issues = [
  'unavailable',
  'interrupted',
  'invalid',
  'step-limit',
  'time-limit',
  'resources',
  'canceled',
  'superseded',
] as const
export type CalculationFailure = (typeof issues)[number]
export function isCalculationFailure(value: unknown): value is CalculationFailure {
  return issues.some((issue) => issue === value)
}

/** Only classify known allocation errors as resource exhaustion. A numerical
 * RangeError by itself is insufficient evidence of a memory problem. */
export function calculationFailure(error: unknown): CalculationFailure {
  if (error && typeof error === 'object' && 'issue' in error && isCalculationFailure(error.issue))
    return error.issue
  if (
    error instanceof RangeError &&
    /array buffer allocation failed|out of memory|invalid typed array length/i.test(error.message)
  )
    return 'resources'
  return 'interrupted'
}

export function solverLimit(issue: CalculationFailure | undefined) {
  return issue === 'step-limit' || issue === 'time-limit'
}
