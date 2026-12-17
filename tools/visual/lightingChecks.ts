import type { Diagnostics } from './diagnostics'

interface Frame {
  shot: { prairie: boolean; offsetMs: number; key: string }
  sky: { hash: string }
  meta: { opticalW: number | null }
  images: readonly {
    variant: string
    hash: string
    measurements: Pick<Diagnostics, 'patches'>
  }[]
}

function image(frame: Frame | undefined, label: string, variant: string) {
  const found = frame?.images.find((i) => i.variant === variant)
  if (!found?.hash) throw Error(`Missing ${label} ${variant}`)
  return found
}

export function checkLighting(id: string, frames: readonly Frame[]): void {
  if (id !== 'V08' && id !== 'V15') return
  for (const prairie of [false, true]) {
    const scene = id + (prairie ? ' prairie' : ' valley')
    const views = frames.filter((f) => f.shot.prairie === prairie)
    const samples = [-200, 0, 100].map((ms) => {
      const frame = views.find((f) => f.shot.offsetMs === ms)
      const label = `${scene} ${ms} ms`
      const both = image(frame, label, 'glare')
      const sky = image(frame, label, 'currentSky')
      const off = image(frame, label, 'directClassic')
      // Each mean is relative to the same no-flight sky. Subtracting the
      // off treatment isolates the flash while retaining all direct light.
      function lift(area: 'sky' | 'ridge' | 'foreground') {
        function mean(sample: typeof both) {
          const value = sample.measurements.patches?.[area]
          if (value == null || !Number.isFinite(value))
            throw Error(`Missing ${label} ${sample.variant} ${area}`)
          return value
        }
        const lit = mean(both),
          base = mean(off)
        if (Math.abs(mean(sky) - (area === 'sky' ? lit : base)) > 0.01)
          throw Error(`Unexpected ${label} sky-only response in ${area}`)
        return lit - base
      }
      const ridge = id === 'V15' ? lift('ridge') : null
      if (ridge != null && ridge <= lift('foreground'))
        throw Error(`Lost ${label} terrain contrast`)
      return { sky: lift('sky'), ridge }
    })
    for (const area of ['sky', 'ridge'] as const) {
      if (area === 'ridge' && id === 'V08') continue
      const [before, peak, after] = samples.map((s) => s[area])
      if (
        before == null ||
        peak == null ||
        after == null ||
        !(before > 0 && peak > before && peak > after && after > 0)
      )
        throw Error(`Expected ${scene} ${area} lighting to peak at 0 ms`)
    }
    // The direct wake or another meteor can survive in the reference.
    for (const suffix of ['-shutter', '-after']) {
      const frame = views.find((f) => f.shot.key.endsWith(suffix))
      const label = scene + suffix
      const off = image(frame, label, 'directClassic')
      // The prompt wake is still in view at 50 ms. At 180 ms on the
      // prairie a separate faint crossing survives the flight's extinction.
      if (id === 'V08' && (suffix === '-shutter' || prairie) && off.hash === frame!.sky.hash)
        throw Error('Missing direct light at ' + label)
      for (const variant of ['currentSky', 'glare'])
        if (image(frame, label, variant).hash !== off.hash)
          throw Error(`Residual ${label} ${variant} flash`)
    }
  }
}
