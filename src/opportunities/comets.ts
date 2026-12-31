import { cometCatalog, cometPosition, covers, type CometId } from '../astronomy/comets'
import { activityAt } from '../astronomy/comets/activity'
import { assessComet } from '../astronomy/comets/visibility'
import { DEG, enuToHorizontal } from '../astronomy/frames'
import type { ObserverSite } from '../astronomy/earth'
import { suggestCometWindow } from '../observer/cometSuggestion'
import { examples, cometExamples } from '../observer/examples'
import { extinctionMag } from '../simulation/visibility/atmosphere'
import { discoveryLight, sampleAt } from './sample'
import type { Candidate, DiscoveryRequest, Sample } from './types'

const cues: Record<CometId, string> = {
  'hale-bopp': 'Compare the broad dust fan with the narrower blue plasma tail.',
  neowise: 'Look around the head for the pale bands in its dust tail.',
  mcnaught: 'Trace the broad fan of dust sweeping away from the head.',
}

export function cometCandidates(sample: Sample, minimumAltitude = 2): Candidate[] {
  const { sky } = sample
  if (sky.sun.altitudeDeg > -6) return []
  const comet = cometCatalog.find((c) => covers(c, sky.utcMs))
  if (!comet) return []
  const head = cometPosition(comet, sky)
  if (!head || head.altitudeDeg < minimumAltitude) return []
  const a = activityAt(comet.id, sky.utcMs)!
  const { x, y, z } = head.axisEnu
  const anti = head.antiSunEnu
  // Allow negative space for the projected plume, without claiming
  // that the model scale equals the visible length of the dust tail.
  const shift = Math.tan(DEG * Math.min(6, a.dustLengthDeg / 3))
  const aim = anti
    ? enuToHorizontal({ x: x + shift * anti.x, y: y + shift * anti.y, z: z + shift * anti.z })
    : head
  const adjusted =
    a.magnitude +
    extinctionMag(head.altitudeDeg, 0.2) +
    0.6 * Math.max(0, 21.7 - sample.light.clearSample(head).skyMag)
  if (adjusted > 5.5) return []
  return [
    {
      family: 'comets',
      key: comet.id,
      title: comet.name,
      cue: cues[comet.id],
      quality: Math.min(1, 0.92 - 0.08 * adjusted),
      targets: [
        {
          name: comet.name,
          altitudeDeg: head.altitudeDeg,
          azimuthDeg: head.azimuthDeg,
          radiusDeg: a.comaDiameterDeg / 2,
          magnitude: a.magnitude,
        },
      ],
      aim: { azimuthDeg: aim.azimuthDeg, altitudeDeg: Math.max(4, aim.altitudeDeg) },
      fov: 32,
      metrics: { magnitude: a.magnitude, comaDiameterDeg: a.comaDiameterDeg },
    },
  ]
}

export function comaContrast(candidate: Candidate, sample: Sample, req?: DiscoveryRequest) {
  const { site, utcMs } = sample.sky
  return (
    assessComet({
      id: candidate.key as CometId,
      site,
      skyUtcMs: utcMs,
      appearanceUtcMs: utcMs,
      conditions: req?.conditions ?? sample.light.conditions,
      weather: req?.conditions?.weather ?? null,
      terrain: req?.terrain ?? null,
      probe: candidate.targets[0]!,
    })?.contrast ?? 'obscured'
  )
}

/** Preserve the three reviewed historical openings. Local highlights
 * use the existing apparition search instead of transplanting a camera. */
export function cometOpenings(site?: ObserverSite, source?: DiscoveryRequest['conditions']) {
  return cometCatalog.flatMap((comet) => {
    const example = examples[cometExamples[comet.id]]
    const local = site ? suggestCometWindow(comet, site, discoveryLight(source), null) : null
    if (site && !local) return []
    const utcMs = local?.instant ?? example.observation.epochUtcMs
    const observer = site ?? example.observation.site
    const sample = sampleAt(observer, utcMs, source)
    // The reviewed McNaught shot is just under 2° at The Entrance.
    const [c] = cometCandidates(sample, site ? 2 : 0.5)
    if (!c) return []
    if (!site) {
      const { altitude, azimuth, fov } = example.view
      c.aim = { altitudeDeg: altitude, azimuthDeg: azimuth }
      c.fov = fov
    }
    return [{ site: observer, utcMs, candidate: c, brief: local?.shortWindow ?? false }]
  })
}
