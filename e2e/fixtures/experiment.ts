import type { Page } from '@playwright/test'

// Count only the edited calculation across worker replacements. All other
// requests, including the original solutions and successful retries, run normally.
export async function interceptFlightEdits(
  p: Page,
  target: 'CAMO' | '322 mg',
  replies: ('hold' | 'reject' | 'solve')[],
) {
  await p.addInitScript(
    ({ target, replies }) => {
      let count = 0
      Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
        apply(send, worker: Worker, args) {
          const job = args[0]
          const matches =
            target === 'CAMO'
              ? job?.model === 'thermal' && job.camo
              : job?.model === 'experiment' && job.experiment.massMg === 322
          if (matches) {
            const reply = replies[count++]
            if (reply === 'hold') return
            if (reply !== 'solve') {
              const error = 'Interrupted ' + target + ' request ' + count
              queueMicrotask(() => {
                worker.dispatchEvent(
                  new MessageEvent('message', { data: { serial: job.serial, error } }),
                )
              })
              return
            }
          }
          return Reflect.apply(send, worker, args)
        },
      })
    },
    { target, replies },
  )
}
