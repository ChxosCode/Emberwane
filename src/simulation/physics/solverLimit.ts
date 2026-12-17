/** Step and duration limits are deterministic for the requested inputs. */
export class SolverLimitError extends RangeError {
  readonly issue: 'step-limit' | 'time-limit'
  constructor(issue: 'step-limit' | 'time-limit', message: string) {
    super(message)
    this.issue = issue
  }
}
