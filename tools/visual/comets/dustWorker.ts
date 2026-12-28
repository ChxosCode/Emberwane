import type { DustJob, DustReply } from './dustProtocol'
import { reconstructDust } from './historicalDust'

self.onmessage = ({ data: { request, serial } }: MessageEvent<DustJob>) => {
  try {
    const start = performance.now()
    const frame = reconstructDust(request)
    const reply: DustReply = { serial, frame, ms: performance.now() - start }
    self.postMessage(reply, { transfer: [frame.data.buffer] })
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : 'Dust reconstruction failed.'
    self.postMessage({ serial, error } satisfies DustReply)
  }
}
