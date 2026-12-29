import type { CometId } from './catalog'
import type { ObserverSite } from '../earth'

export const dustSize = 512
export const dustFrameBytes = dustSize * dustSize * 4
export const historyDays: Record<CometId, number> = { neowise: 60, 'hale-bopp': 120, mcnaught: 60 }

export interface DustRequest {
  readonly id: CometId
  readonly utcMs: number
  readonly site: ObserverSite
}

export interface DustFrame extends DustRequest {
  readonly data: Uint8Array
  readonly coverageDeg: number
  readonly clippedFraction: number
  readonly particles: number
}

export interface DustJob {
  readonly serial: number
  readonly request: DustRequest
}

export type DustReply =
  { serial: number; frame: DustFrame; ms: number } | { serial: number; error: string }
