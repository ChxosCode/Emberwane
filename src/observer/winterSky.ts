import { createMeteor, type MeteorValues } from '../scenarios/meteors'
import { createScenario } from '../scenarios'
import { referenceAurora } from '../simulation/aurora/config'
import { defaultConditions } from '../simulation/visibility/environment'
import { examples } from './examples'

// The guide is made of ordinary applied trials. A replacement and two
// independent copies share a calibrated crossing, never a scripted camera.
export function winterSky(lunarEclipses?: 1) {
  const { shower, seed, view, landscapeId, observation } = examples.winter
  const { site, epochUtcMs } = observation
  // Store geographic placements at authoring time just as a portable file
  // does. Recalculating compass offsets can differ by one ULP across engines.
  function meteor(
    id: MeteorValues['id'],
    name: string,
    offsetMs: number,
    latitudeDeg: number,
    longitudeDeg: number,
    massMg: number,
  ) {
    const first = id === 'authored:winter-first'
    const result = createMeteor(
      {
        id,
        name,
        role: first ? 'replacement' : 'addition',
        source: {
          ...examples.watch.target,
          seed,
          showerId: shower.id,
          showerVersion: shower.version,
          populationId: 'stream',
        },
        time: first
          ? { kind: 'absolute', utcMs: epochUtcMs + offsetMs }
          : { kind: 'relative', offsetMs },
        placement: { latitudeDeg, longitudeDeg },
        profile: 'reference',
        experiment: {
          massMg,
          speedKmS: 35.218985908998185,
          densityKgM3: 2000,
          heatMJkg: 6,
          efficiencyPercent: 0.7,
        },
        breakup: null,
        spectrum: null,
        appearance: null,
      },
      epochUtcMs,
    )
    if (!result.ok) throw Error('Cannot reconstruct ' + name + '.')
    return result.value.definition
  }
  const result = createScenario({
    sky: {
      ...observation,
      atmosphere: 2,
      ...(lunarEclipses && { lunarEclipses }),
      landscapeId,
      shower: { id: shower.id, version: shower.version },
      seed,
      model: 'empirical',
      profile: 'reference',
      structure: 'intact',
      minimumMg: shower.defaults.minimumMg,
      conditions: defaultConditions,
    },
    presentation: {
      entries: false,
      flights: true,
      paths: false,
      enhanced: false,
      spectral: false,
      optics: 'refined',
      appearance: 'natural',
      milkyWay: true,
      planets: true,
      twinkling: null,
      grassMotion: null,
    },
    opening: { time: { kind: 'relative', offsetMs: 0 }, view, rate: 1, autoplay: true },
    meteors: [
      meteor(
        'authored:winter-first',
        'First glint',
        5100,
        42.5585054106789,
        -87.86018331301472,
        100,
      ),
      meteor(
        'authored:winter-veil',
        'Through the veil',
        10800,
        42.613938847725976,
        -87.39889516962654,
        15000,
      ),
      meteor(
        'authored:winter-light',
        'Last light',
        17800,
        42.73192798582062,
        -87.67039086548482,
        1000000,
      ),
    ],
    aurora: {
      ...referenceAurora('active'),
      enabled: true,
      placement: { kind: 'creative', anchor: site, bearingDeg: 0, distanceKm: 145 },
    },
  })
  if (!result.ok) throw Error('This example needs a compatible sky.')
  return result.scenario
}
