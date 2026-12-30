import { generateOpportunities } from './generate'
import type { DiscoveryRequest, DiscoveryResult } from './types'

export type DiscoveryReply = { result: DiscoveryResult } | { error: string }

self.onmessage = ({ data }: MessageEvent<DiscoveryRequest>) => {
  try {
    self.postMessage({ result: generateOpportunities(data) } satisfies DiscoveryReply)
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : 'Discovery failed.'
    self.postMessage({ error } satisfies DiscoveryReply)
  }
}
