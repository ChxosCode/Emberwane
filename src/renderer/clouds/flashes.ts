import type { FlightFrame } from '../flights'
import type { LandscapeLight } from '../landscape'
import { exposurePresets } from '../../simulation/appearance'
import { createCloudOptics } from '../../simulation/clouds/direct'
import { active, type Weather } from '../../simulation/clouds/weather'
import { createCloudFlashField } from '../../simulation/illumination/cloudFlash'
import { clusters, createEventField } from '../../simulation/illumination/field'
import { sampleFlash } from '../../simulation/illumination/source'
import {
  defaultFlash,
  type FlashField,
  type FlashSource,
  type SurfaceBeam,
} from '../../simulation/illumination/types'
import { flashForAir } from '../../simulation/optics/profile'
import { createSurfaceModel, integrateSky } from '../../simulation/surfaces'
import type { Environment } from '../../simulation/visibility/environment'

export interface InteractionFlash {
  field: FlashField | null
  cloud: FlashField | null
  landscape: LandscapeLight
  stats: {
    authored: number
    generated: number
    clearLux: number
    directLux: number
    cloudLux: number
    hidden: boolean
  }
}

const physical = { ...defaultFlash, mode: 'physical' } as const
const shutter = exposurePresets.observation
// A generated whole event must reach about −2.5 mag at 100 km to merit
// an all-sky lighting pass. Its ordinary head is always drawn independently.
const minimumPeakIntensity = 10

export function createInteractionFlash() {
  const grid = createEventField()
  const diffuse = createCloudFlashField()
  const ground = createSurfaceModel()
  return (
    frame: FlightFrame | undefined,
    env: Environment,
    weather: Weather | null,
    baselineLux?: number,
  ): InteractionFlash | null => {
    if (!frame || (!frame.selected && !frame.flights.length)) return null
    const { observer, utcMs, selected, blocked } = frame
    const k = env.conditions.extinction
    const settings = flashForAir(physical, env.air)
    const deck = weather && active(weather, 'low') ? weather : null
    const beam = deck ? createCloudOptics(deck, 32).beam : undefined
    const beams: SurfaceBeam[] = []
    const events: (readonly FlashSource[])[] = []
    let clearLux = 0,
      directLux = 0,
      authored = 0,
      generated = 0
    function accept(b: SurfaceBeam, unattenuated: number) {
      if (!b.blocked) clearLux += unattenuated
      beams.push(b)
    }
    // composeFlights already drops the entry replaced by an applied event.
    // If an inspection is supplied its selected ID owns that interval.
    const flights = selected
      ? [...frame.flights.filter((f) => f.entry.id !== selected.entry.id), selected]
      : frame.flights
    for (const f of flights) {
      if (
        !('model' in f) ||
        (f.model !== 'thermal' && f.model !== 'experiment') ||
        ('branchId' in f && f.branchId) ||
        !f.light.peak ||
        utcMs < f.onsetMs ||
        utcMs >= f.endMs + shutter.shutterMs
      )
        continue
      const applied = !!f.entry.draws
      if (!applied && f.peakIntensity < minimumPeakIntensity) continue
      const emission = f === selected ? frame.selectedEmission : frame.eventEmission?.(f.entry.id)
      const tint =
        emission === undefined
          ? (frame.emissionFor?.(f.entry.populationId) ?? frame.emission)
          : emission
      const sample = sampleFlash(
        f,
        utcMs,
        observer,
        settings,
        k,
        shutter,
        tint,
        blocked,
        accept,
        beam,
      )
      if (!sample.sources.length) continue
      if (applied) authored++
      else generated++
      directLux += sample.normalLux
      events.push(sample.sources)
    }
    if (!events.length) return null
    const field = grid(events, settings, k, env.sky.site.elevationM)
    // Do not multiply the background flash texture by cloud transmission:
    // the sky composite already performs that operation at each pixel.
    const glow = deck ? diffuse(events.flatMap(clusters), deck, utcMs, k, field) : null
    const cloudLux = glow ? integrateSky(glow.emergent, { x: 0, y: 0, z: 1 })[3] : 0
    const base = ground.lighting(beams, glow?.combined ?? field, env.clouds?.base ?? env, blocked)
    const light = glow && baselineLux !== undefined ? { ...base, baselineLux } : base
    return {
      field,
      cloud: glow?.cloud ?? null,
      landscape: { light, mode: 'both', gain: 1, multiple: events.length > 1 },
      stats: {
        authored,
        generated,
        clearLux,
        directLux,
        cloudLux,
        hidden: clearLux > 0 && directLux < 0.05 * clearLux,
      },
    }
  }
}
