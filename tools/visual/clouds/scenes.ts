import {
  weather,
  type Pattern,
  type Weather,
  placeRegion,
  editRegion,
} from '../../../src/simulation/clouds/weather'
import { airProfile, normalAir } from '../../../src/simulation/optics/profile'
import { guideScenario } from '../../../e2e/fixtures/guideScenario'
import type { LandscapeId } from '../../../src/landscapes/registry'
import { exampleObservation } from '../../../src/observer/examples'
import { createScenario, openingAt } from '../../../src/scenarios'
import { scenes as auroras, siteOf, studyScenario } from '../aurora/scenes'
import {
  decks,
  diagnostics,
  morphologyStudy,
  phaseC,
  skyRay,
  type Preset,
  type Settings,
} from './weather'
import { comparisonSettings, passingWindow } from './morphology'
import { withRegions } from './lab'

const reference = (id: 'AU08' | 'AU09' | 'AF02') => auroras.find((s) => s.id === id)!
const shot = (hour: number, minute: number, azimuth: number, altitude: number, fov = 70) => ({
  startUtcMs: Date.UTC(2026, 11, 14, hour, minute),
  view: { azimuth, altitude, fov },
  peakMs: 8000,
})
const dark = shot(8, 0, 180, 23)
const beforeSunset = shot(22, 0, 232, 21)
const skyList: Array<{
  name: string
  startUtcMs: number
  view: ReturnType<typeof shot>['view']
  peakMs: number
  detail: string
  landscape: LandscapeId
  seed: number
  preset: Preset
  pattern?: Pattern
  placed?: boolean
  arrange?: (w: Weather, utc: number) => Weather
  skyMag?: number
  source?: 'AU08' | 'AU09' | 'AF02'
}> = [
  {
    name: 'Golden hour',
    ...beforeSunset,
    landscape: 'open-prairie',
    seed: 38,
    preset: 'broken',
    detail:
      'Follow the illuminated edges toward sunset. Try 60× to watch the light leave the lower deck.',
  },
  {
    name: 'Daylight',
    ...shot(17, 0, 99, 27),
    landscape: 'open-prairie',
    seed: 153,
    preset: 'cells',
    detail: 'Turn toward the Sun and back. Compare the shaded undersides and bright edges.',
  },
  {
    name: 'Wind shear',
    ...shot(18, 50, 120, 29, 74),
    landscape: 'mountain-valley',
    seed: 12,
    preset: 'layered',
    detail: 'Watch the high wisps and low cells cross in different directions at 10×.',
  },
  {
    name: 'Last light',
    ...shot(22, 27, 239, 16, 55),
    landscape: 'mountain-valley',
    seed: 38,
    preset: 'layered',
    detail: 'Look for sunlight on the high layer after the low clouds enter Earth’s shadow.',
  },
  {
    name: 'Blue hour',
    ...shot(12, 42, 117, 16),
    landscape: 'open-prairie',
    seed: 123,
    preset: 'veil',
    detail: 'Compare clear twilight with high ice streaks as the Sun approaches the horizon.',
  },
  {
    name: 'Moonlit Geminids',
    ...referenceFrame('AU09'),
    landscape: 'open-prairie',
    seed: 2,
    preset: 'broken',
    source: 'AU09',
    detail:
      'Jump to the crossing at +7.991 s. Look below and left of the Moon. Try opening a gap over the streak.',
  },
  {
    name: 'Northern curtains',
    ...referenceFrame('AF02'),
    landscape: 'open-prairie',
    seed: 91,
    preset: 'cells',
    source: 'AF02',
    detail:
      'Alaska at 61° N. Compare the dark clouds and the moving curtain through clear patches.',
  },
  {
    name: 'Twin fireballs',
    ...referenceFrame('AU08'),
    landscape: 'open-prairie',
    seed: 426,
    preset: 'broken',
    source: 'AU08',
    detail:
      'Jump to the flash at +4.264 s. Replay at 1× and look for light on the cloud bases and meadow.',
  },
  {
    name: 'Rural night',
    ...dark,
    landscape: 'open-prairie',
    seed: 88,
    preset: 'broken',
    skyMag: 22,
    detail: 'Compare with City glow. Only artificial light changes between these two skies.',
  },
  {
    name: 'City glow',
    ...dark,
    landscape: 'open-prairie',
    seed: 88,
    preset: 'broken',
    skyMag: 17,
    detail: 'The same banks as Rural night. Look for artificial light on the underside.',
  },
  {
    name: 'Overcast',
    ...shot(16, 20, 140, 22),
    landscape: 'mountain-valley',
    seed: 148,
    preset: 'grey',
    detail: 'Try a clearing over the ridge, then increase wind speed and follow the opening.',
  },
  {
    name: 'Clear atmosphere',
    ...beforeSunset,
    landscape: 'open-prairie',
    seed: 38,
    preset: 'clear',
    detail:
      'Compare Original with the study’s clear-air scattering. Adjust haze and follow the sunset at 60×.',
  },
]
function referenceFrame(id: Parameters<typeof reference>[0]) {
  const { startUtcMs, peakMs, view } = reference(id)
  return { startUtcMs, peakMs, view }
}
if (diagnostics) {
  const daylight = skyList[1]!
  skyList.push(
    { ...daylight, name: 'Rolling banks', pattern: 'banks' },
    { ...daylight, name: 'Thin veil', pattern: 'veil' },
    { ...daylight, name: 'Placed formation', pattern: 'clear', placed: true },
  )
}
if (morphologyStudy) {
  const day = skyList[1]!
  skyList.push(
    {
      ...day,
      name: 'Developing cumulus',
      seed: 6,
      view: { azimuth: 70, altitude: 24, fov: 54 },
      detail: 'The wind is stopped. At 60× watch individual crowns grow and fade.',
      arrange: (w) => ({
        ...w,
        low: { ...w.low, coverage: 48, thickness: 2.15, speed: 0, evolution: 2.5 },
      }),
    },
    {
      ...day,
      name: 'Overhead cells',
      pattern: 'banks',
      seed: 15,
      view: { azimuth: 70, altitude: 80, fov: 92 },
      detail: 'Follow the broken cells across the zenith. Try a change in clustering.',
      arrange: (w) => ({ ...w, low: { ...w.low, coverage: 56, scale: 1.45, thickness: 0.6 } }),
    },
    {
      ...skyList[2]!,
      name: 'Distant banks',
      pattern: 'fair',
      seed: 153,
      view: { azimuth: 102, altitude: 9, fov: 27 },
      detail: 'Inspect the crowns just above the ridge. Compare shape at the same quality.',
    },
    {
      ...day,
      name: 'High ice',
      pattern: 'wisps',
      seed: 38,
      view: { azimuth: 70, altitude: 44, fov: 75 },
      detail:
        'Check the taper of the strands with low clouds absent. Try curvature and definition.',
    },
    {
      ...skyList[2]!,
      name: 'Wind shear study',
      seed: 52,
      detail:
        'Compare the fast high layer with the lower cells at 10×. Isolate each layer to follow its drift.',
      arrange: (w) => ({
        ...w,
        low: { ...w.low, thickness: 1.8, speed: 18, heading: 60 },
        high: { ...w.high, speed: 48, heading: 295 },
      }),
    },
    {
      ...day,
      name: 'Authored group',
      pattern: 'clear',
      view: { azimuth: 112, altitude: 24, fov: 51 },
      detail:
        'Three equal radii at zero generated cover. Move one and check its identity after a reseed.',
      arrange(w, at) {
        for (const [azimuth, altitude] of [
          [86, 19],
          [112, 28],
          [139, 21],
        ] as const) {
          w = placeRegion(w, 'low', 'cloud', skyRay({ azimuth, altitude, fov: 51 }), at)
          w = editRegion(w, w.nextId - 1, { radius: 0.9 }, at)
        }
        return w
      },
    },
    {
      ...skyList[5]!,
      name: 'Passing window',
      pattern: 'overcast',
      seed: 126,
      detail:
        'A controlled clearing crosses the same Geminid. Wind moves the opening with evolution stopped.',
      arrange: passingWindow,
    },
  )
}
export const scenes = skyList.map((s, i) => ({ ...s, id: 'CL' + String(i + 1).padStart(2, '0') }))
export type CloudScene = (typeof scenes)[number]

export function site(s: CloudScene) {
  return s.source ? siteOf(reference(s.source)) : exampleObservation('watch').site
}
export function scenario(s: CloudScene) {
  if (s.source) return studyScenario(reference(s.source), s.landscape)
  const basis = guideScenario()
  const result = createScenario({
    sky: {
      ...basis.sky,
      site: site(s),
      epochUtcMs: s.startUtcMs,
      landscapeId: s.landscape,
      conditions: { ...basis.sky.conditions, skyMag: s.skyMag ?? 21.7 },
    },
    presentation: {
      ...basis.presentation,
      entries: false,
      flights: false,
      grassMotion: false,
      twinkling: false,
      paths: false,
    },
    opening: openingAt(s.startUtcMs, s.view),
  })
  if (!result.ok) throw Error(result.issues.map((i) => i.message).join(' '))
  return result.scenario
}
const defaults: Record<Preset, Pattern> = {
  clear: 'clear',
  veil: 'wisps',
  cells: 'fair',
  broken: 'broken',
  layered: 'layered',
  grey: 'overcast',
  storm: 'storm',
}
export const scenePattern = (s: CloudScene) => s.pattern ?? defaults[s.preset]
export function initialSettings(s: CloudScene, previous?: Settings): Settings {
  // Frame the sunset between banks. Use an edge across the Moonlit
  // meteor. The archive keeps its own seeds and original distribution.
  const field = phaseC
    ? weather(
        scenePattern(s),
        s.id === 'CL06' ? 126 : s.id === 'CL01' || s.id === 'CL12' ? 25 : s.seed,
        s.startUtcMs,
        airProfile(0.2, site(s).elevationM),
      )
    : null
  return {
    ...comparisonSettings(morphologyStudy, previous),
    sceneVisit: (previous?.sceneVisit ?? 0) + 1,
    trial: previous?.trial ?? 'reference',
    field:
      field && s.placed
        ? withRegions(field, s.view, s.startUtcMs + s.peakMs, 1)
        : field && s.arrange
          ? s.arrange(field, s.startUtcMs + s.peakMs)
          : field,
    airMode:
      !phaseC &&
      (previous?.airMode ??
        (typeof location !== 'undefined' && new URLSearchParams(location.search).has('air'))),
    air: { ...normalAir },
    method: previous?.method ?? 'B',
    other: previous?.other ?? (phaseC ? 'off' : 'A'),
    split: previous?.split ?? false,
    divide: previous?.divide ?? 50,
    quality: previous?.quality ?? 'standard',
    seed: s.seed,
    aerosol: 1,
    ...decks(s.preset),
  }
}
