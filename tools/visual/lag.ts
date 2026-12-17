import { ENTRY_SEED, REGION_KM } from '../../src/observer/entries'
import {
  erosionExampleOffsetMs,
  exampleEntry,
  exampleObservation,
  splitExampleBreakup,
} from '../../src/observer/examples'
import { initialExperiment } from '../../src/observer/useSolutions'
import { minInspectionFov } from '../../src/observer/view'
import type { ExposureSettings } from '../../src/simulation/appearance'
import { appearanceReading } from '../../src/simulation/appearance/diagnostics'
import { createArrivals, entryRegion } from '../../src/simulation/arrivals'
import { flightObserver } from '../../src/simulation/flights/observer'
import { breakupDefaults } from '../../src/simulation/fragmentation/settings'
import { numericalSolution, solveTrace, type FlightSolution } from '../../src/simulation/solutions'
import { defaultConditions } from '../../src/simulation/visibility/environment'
import { referenceShutters } from './variants'

/** Central 90% angular spans in arcminutes, before blur or display gain.
 * Hold each solution and its playhead fixed while changing the shutter. */
export function lagStudy() {
  const { site, epochUtcMs } = exampleObservation('inspect')
  const region = entryRegion(site, REGION_KM)
  const entry = exampleEntry(
    createArrivals(ENTRY_SEED).between(epochUtcMs, epochUtcMs + 1000, region),
  )
  if (!entry) throw Error('Missing V09 Geminid')
  const observer = flightObserver(site)
  const { extinction } = defaultConditions
  const { instant, video, observation } = referenceShutters
  const split = numericalSolution(
    solveTrace(entry, 'experiment', initialExperiment(entry), {
      breakup: splitExampleBreakup,
    }),
  )
  const erosion = numericalSolution(
    solveTrace(entry, 'thermal', undefined, { breakup: breakupDefaults('erosion') }),
  )

  function row(scene: 'split' | 'erosion', flight: FlightSolution, utcMs: number) {
    // A fixed camera points at the physical leader. Tracking only changes
    // the alignment of historical rays within the 16 ms exposure.
    const sample = flight.sample(utcMs)
    if (!sample?.components?.length) throw Error('Missing active groups for ' + scene)
    const { azimuthDeg, altitudeDeg, angularDegS } = observer.measureSample(sample, utcMs)
    function read(settings: ExposureSettings) {
      const { exposureDeg, flux } = appearanceReading(flight, observer, utcMs, extinction, settings)
      if (exposureDeg === null) throw Error('No light in the ' + scene + ' diagnostic')
      return { arcmin: 60 * exposureDeg, flux }
    }
    const point = read(instant)
    const fixed = read(video)
    const tracked = read({ ...video, tracking: true })
    if (fixed.flux !== tracked.flux) throw Error('Tracking changed received light in ' + scene)
    return {
      scene,
      utcMs,
      view: { azimuth: azimuthDeg, altitude: altitudeDeg, fov: minInspectionFov },
      opticalW: sample.opticalW,
      angularDegS,
      speedKmS: sample.speedKmS,
      activeGroups: sample.components.length,
      separationM: sample.separationM,
      flux: { instant: point.flux, video: fixed.flux, tracked: tracked.flux },
      instant: point.arcmin,
      video: fixed.arcmin,
      tracked: tracked.arcmin,
      noWake: read({ ...observation, wake: 0 }).arcmin,
      observation: read(observation).arcmin,
    }
  }
  const fragments = split.system?.branches.find((b) => b.kind === 'fragment')
  if (!fragments) throw Error('V09 did not split')
  return {
    entryId: entry.id,
    entryUtcMs: entry.utcMs,
    transferMs: fragments.startMs,
    fragmentCount: fragments.multiplicity,
    extinction,
    rows: [
      row('split', split, split.peakMs),
      row('erosion', erosion, entry.utcMs + erosionExampleOffsetMs),
    ],
  }
}
