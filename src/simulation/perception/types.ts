import type { Horizontal } from '../../astronomy/frames'

export interface PerceptionSettings {
  readonly mode: 'reference' | 'adaptation' | 'diagnostic'
  readonly gaze: Horizontal
  readonly initialMag: number
  readonly strength: number
  readonly fastS: number
  readonly slowS: number
  readonly slowShare: number
  readonly glare: boolean
}

/** Illustrative sensitivity parameters. The preview mode never changes the history. */
export const defaultPerception: PerceptionSettings = Object.freeze({
  mode: 'adaptation',
  gaze: Object.freeze({ azimuthDeg: 0, altitudeDeg: 50 }),
  initialMag: 0,
  strength: 1,
  fastS: 1,
  slowS: 15,
  slowShare: 0.15,
  glare: true,
})

export interface StarTarget {
  readonly hip: number | null
  readonly magnitude: number
}

export interface PerceptionState {
  readonly utcMs: number
  readonly directLux: number
  readonly scatteredLux: number
  readonly ambientLux: number
  readonly exposureLuxS: number
  readonly accumulatedDirectLuxS: number
  readonly accumulatedSkyLuxS: number
  readonly glareCdM2: number
  readonly scatterCdM2: number
  readonly baselineLimitMag: number
  readonly contrastLimitMag: number
  readonly effectiveLimitMag: number
  readonly fastMag: number
  readonly slowMag: number
  readonly deficitMag: number
  readonly separationDeg: number | null
}

export interface PerceptionHistory {
  readonly startMs: number
  readonly endMs: number
  readonly peakExposureMs: number
  readonly peakDeficitMs: number
  readonly peakDeficitMag: number
  readonly recoveredMs: number | null
  readonly times: readonly number[]
  sample(utcMs: number): PerceptionState
}
