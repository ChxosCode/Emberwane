import type { Diagnostics } from './diagnostics'

interface Frame {
  shot: { offsetMs: number; closeUp?: string }
  meta: { opticalW: number | null }
  images: readonly { variant: string; measurements: Pick<Diagnostics, 'fireball' | 'train'> }[]
}

export function checkSequence(id: string, frames: readonly Frame[]): void {
  if (id !== 'V08' && id !== 'V10') return
  const offsets = id === 'V08' ? [-200, 0, 100] : [-30000, 0, 60000]
  const samples = offsets.map((ms) => {
    const frame = frames.find(({ shot }) => !shot.closeUp && shot.offsetMs === ms)
    if (!frame) throw Error(`Missing ${id} frame at ${ms} ms`)
    return frame
  })
  function readings(variant: string) {
    return samples.map(({ images }) => images.find((i) => i.variant === variant)?.measurements)
  }
  function trend(label: string, values: (number | null | undefined)[], increasing = true) {
    let previous = increasing ? -Infinity : Infinity
    for (const value of values) {
      if (value == null || !Number.isFinite(value)) throw Error(`Missing ${id} ${label}`)
      if (increasing ? value <= previous : value >= previous)
        throw Error(`Unexpected ${id} ${label} sequence ${values.join(', ')}`)
      previous = value
    }
  }

  if (id === 'V08') {
    const power = samples.map(({ meta }) => meta.opticalW)
    if (!power.every(Number.isFinite) || !(power[0]! < power[1]! && power[1]! > power[2]!))
      throw Error('Expected V08 optical power to peak at 0 ms')
    for (const variant of ['glare', 'currentSpectral'])
      trend(
        `${variant} +150 center Y`,
        readings(variant).map((m) => m?.fireball?.centerYPx),
      )
    return
  }

  const glare = readings('glare')
  for (const side of ['upper', 'lower'] as const) {
    const strips = glare.map((m) => m?.train?.[side])
    trend(
      `${side} drift`,
      strips.map((s) => s?.centroidXPx),
      side === 'upper',
    )
    trend(
      `${side} width`,
      strips.map((s) => s?.widthPx),
    )
    trend(
      `${side} peak`,
      strips.map((s) => s?.peakDelta),
      false,
    )
  }
}
