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
  artStudy,
  interactionStudy,
  integratedStudy,
  directStudy,
  qualificationStudy,
  adaptiveStudy,
  decks,
  diagnostics,
  lightingStudy,
  reconstructionStudy,
  morphologyStudy,
  phaseC,
  skyRay,
  type Preset,
  type Settings,
} from './weather'
import { comparisonSettings, passingWindow } from './morphology'
import { lightingSettings } from './lighting'
import { adaptiveSettings } from './adaptive'
import { spatialSettings } from './spatial'
import { temporalSettings } from './temporal'
import { optimizationSettings } from './optimization'
import { reconstructionSettings } from './reconstruction'
import { withRegions } from './lab'
import { artDefaults } from './art'
import { initializeArtWeather } from './artWeather'
import { directScenes } from './directFixtures'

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
// Place a formation at the key instant, so a rewind follows its actual wind.
function lowCloud(w: Weather, at: number, azimuth: number, altitude: number, radius: number) {
  const aim = skyRay({ azimuth, altitude, fov: 40 })
  return editRegion(placeRegion(w, 'low', 'cloud', aim, at), w.nextId, { radius }, at)
}

if (lightingStudy) {
  const day = skyList[1]!
  const gap = shot(17, 0, 115, 29, 50)
  skyList.push(
    {
      ...day,
      ...shot(17, 0, 175, 20, 48),
      name: 'Backlit cumulus',
      seed: 115,
      detail:
        'Watch the left edge of the drifting cumulus cover the Sun. Compare the rim to the shaded core.',
      arrange(w, at) {
        const low = {
          ...w.low,
          coverage: 22,
          speed: 17,
          heading: 79,
          depth: 7.5,
          thickness: 1.8,
          evolution: 0.5,
        }
        return lowCloud({ ...w, low }, at, 181, 24.5, 1.4)
      },
    },
    {
      ...day,
      ...shot(21, 0, 132, 23, 56),
      name: 'Side-lit towers',
      seed: 33,
      detail:
        'The Sun is off to the right. Compare the sunward flanks of the two towers with their shared base.',
      arrange(w, at) {
        const low = {
          ...w.low,
          coverage: 11,
          base: 0.9,
          thickness: 2.8,
          scale: 4.2,
          depth: 9.6,
          speed: 14,
          heading: 100,
        }
        const first = lowCloud({ ...w, low }, at, 123, 31, 1.2)
        return lowCloud(first, at, 141, 27, 1.25)
      },
    },
    {
      ...skyList[2]!,
      name: 'Cloud interior',
      view: { azimuth: 120, altitude: 48, fov: 72 },
      pattern: 'fair',
      seed: 39,
      detail:
        'Trace soft shadow across the underside above the opening. Compare Specialized with Sculpted.',
      arrange: (w) => ({ ...w, low: { ...w.low, coverage: 64, scale: 4.3, thickness: 1.8 } }),
    },
    {
      ...day,
      ...gap,
      name: 'Layered distance',
      pattern: 'layered',
      seed: 13,
      detail:
        'Look through the fixed clearing at the high ice. Pause and switch between Both layers and High only to check haze at center.',
      arrange(w, at) {
        const low = {
          ...w.low,
          family: 'Stratocumulus' as const,
          coverage: 92,
          speed: 0,
          evolution: 0,
        }
        const opened = placeRegion({ ...w, low }, 'low', 'clearing', skyRay(gap.view), at)
        return editRegion(opened, w.nextId, { radius: 2.1, softness: 0.5, drift: false }, at)
      },
    },
    {
      ...day,
      name: 'Lunar passage',
      startUtcMs: Date.UTC(2024, 11, 14, 8, 6),
      view: { azimuth: 262, altitude: 45, fov: 23 },
      pattern: 'clear',
      seed: 3,
      detail:
        'At 1× the cloud reaches the Moon at about +8 s. Follow the disk until it emerges at +18 s.',
      arrange(w, at) {
        const low = {
          ...w.low,
          base: 0.9,
          thickness: 0.35,
          speed: 30,
          heading: 356,
          depth: 6,
          evolution: 0,
        }
        return lowCloud({ ...w, low }, at, 259, 45, 0.2)
      },
    },
    {
      ...day,
      ...shot(22, 10, 240, 16, 54),
      peakMs: 900_000,
      name: 'Vanishing sunlight',
      pattern: 'layered',
      seed: 38,
      detail:
        'At 60× watch Earth’s shadow climb from the lower bank to the high ice. Both layers are stationary.',
      arrange: (w) => ({
        ...w,
        low: { ...w.low, speed: 0, evolution: 0 },
        high: { ...w.high, speed: 0, evolution: 0 },
      }),
    },
    {
      ...skyList[8]!,
      name: 'Moonless overcast',
      pattern: 'overcast',
      detail:
        'Both Sun and Moon are below the horizon. Compare with Clear to see the missing stars over the prairie.',
    },
    {
      ...day,
      ...shot(21, 0, 137, 23, 46),
      name: 'Neighboring shadows',
      pattern: 'clear',
      seed: 66,
      detail:
        'At the key moment, remove Low cloud 2 on the right. Check how much more direct light reaches the left cloud.',
      arrange(w, at) {
        const low = { ...w.low, base: 1.1, thickness: 2, speed: 12, heading: 50, evolution: 0.45 }
        const first = lowCloud({ ...w, low }, at, 123, 26, 0.85)
        return lowCloud(first, at, 150, 26, 1.1)
      },
    },
  )
}
if (adaptiveStudy) {
  const day = skyList[1]!
  const narrow = shot(17, 0, 128, 17, 23)
  skyList.push(
    {
      ...day,
      ...shot(17, 0, 95, 2, 9),
      name: 'Grazing horizon',
      detail:
        'The center ray spans 18 km inside a layer just 700 m thick. Pan across the lower bank.',
      arrange: (w) => ({
        ...w,
        low: { ...w.low, base: 0.5, thickness: 0.7, depth: 1.8, coverage: 11, scale: 1.6 },
      }),
    },
    {
      ...day,
      ...shot(17, 0, 100, 24, 52),
      name: 'Fragmented fair weather',
      detail:
        'Follow the small scattered crowns as they drift. Check the spaces between them for false joins.',
      seed: 189,
      arrange: (w) => ({
        ...w,
        low: { ...w.low, base: 1.8, thickness: 0.65, depth: 3.6, coverage: 23, scale: 0.75 },
      }),
    },
    {
      ...day,
      ...shot(17, 0, 107, 10, 12),
      name: 'Isolated wisp',
      detail:
        'One placed cloud, 150 m in radius, at zero generated coverage. Press M to freeze its drift at the initial camera center.',
      pattern: 'clear',
      seed: 189,
      arrange(w, at) {
        const low = { ...w.low, base: 1.7, thickness: 0.55, depth: 11, scale: 2 }
        return lowCloud({ ...w, low }, at, 107, 10, 0.15)
      },
    },
    {
      ...day,
      ...narrow,
      name: 'Narrow opening',
      detail:
        'A clearing 100 m in radius passes through the center at +8 s. Watch its rim as it moves across the overcast.',
      pattern: 'overcast',
      arrange(w, at) {
        const low = { ...w.low, base: 1.5, depth: 20, speed: 16, heading: 40, evolution: 0 }
        const placed = placeRegion({ ...w, low }, 'low', 'clearing', skyRay(narrow.view), at)
        return editRegion(placed, w.nextId, { radius: 0.1 }, at)
      },
    },
    {
      ...day,
      ...shot(17, 0, 130, 30, 70),
      name: 'Layer extremes',
      detail:
        'Compare a dense, 3 km thick low layer with a thin upper sheet 200 m thick. Isolate each under Shape.',
      pattern: 'layered',
      seed: 99,
      arrange: (w) => ({
        ...w,
        low: { ...w.low, base: 0.3, thickness: 3, depth: 24, coverage: 26, scale: 3.5 },
        high: { ...w.high, base: 12, thickness: 0.2, depth: 0.2 },
      }),
    },
  )
}
if (directStudy) {
  skyList.push(
    {
      ...dark,
      name: 'Veiled stars',
      landscape: 'open-prairie',
      view: { azimuth: 180, altitude: 78, fov: 22 },
      seed: 1,
      preset: 'veil',
      pattern: 'veil',
      detail:
        'Compare Castor and Pollux at +8 and +32 seconds. A moving high cloud passes over the pair.',
      arrange(w, at) {
        const high = { ...w.high, coverage: 33, depth: 1.4, heading: 135 }
        const aim = skyRay({ azimuth: 186.46, altitude: 79.895, fov: 22 })
        const placed = placeRegion({ ...w, high }, 'high', 'cloud', aim, at)
        return editRegion(placed, w.nextId, { radius: 0.52, softness: 0.7 }, at)
      },
    },
    ...directScenes,
  )
}
if (artStudy) {
  const day = skyList[1]!
  skyList.push(
    {
      ...day,
      name: 'Drifting canopy',
      view: { azimuth: 88, altitude: 75, fov: 94 },
      seed: 153,
      detail: 'Look up into the rolling underside. Try 10× to follow the bank overhead.',
    },
    {
      ...day,
      name: 'Heavy broken sky',
      pattern: 'banks',
      preset: 'broken',
      seed: 56,
      view: { azimuth: 125, altitude: 40, fov: 83 },
      detail: 'Scan for sustained openings in the heaviest generated weather.',
    },
    {
      ...dark,
      name: 'Moonless passage',
      landscape: 'open-prairie',
      seed: 170,
      preset: 'broken',
      view: { azimuth: 180, altitude: 53, fov: 78 },
      detail: 'Watch stars disappear behind the advancing bank.',
    },
    {
      ...beforeSunset,
      name: 'Approaching sunset',
      landscape: 'mountain-valley',
      seed: 38,
      preset: 'broken',
      startUtcMs: beforeSunset.startUtcMs - 12 * 60000,
      view: { azimuth: 234, altitude: 16, fov: 68 },
      detail: 'Try 60× for the long transition from warm rims to cooler shadow.',
    },
    {
      ...skyList[5]!,
      name: 'Moonlit bank',
      detail:
        'Phase A seed 2. Compare the original Moon with the same low bank in modern light. CL06 keeps the D.1 seed.',
    },
  )
  // Keep the original scene numbers so reports and earlier viewers remain comparable.
  skyList[2] = {
    ...skyList[2]!,
    name: 'Valley banks',
    detail: 'Compare the underside of the connected mass over the ridge.',
  }
  skyList[3] = {
    ...skyList[3]!,
    detail: 'Compare the low bank at dusk. Only Original B includes the high streaks.',
  }
  skyList[16] = {
    ...skyList[16]!,
    detail: 'Follow the gaps and shadows as the cloud base passes overhead.',
  }
  skyList[35] = { ...skyList[35]!, detail: 'Sample Castor and Pollux through a moving low cloud.' }
  skyList[36] = {
    ...skyList[36]!,
    detail: 'Check grain groups as they cross a break in the low cloud.',
  }
}
if (interactionStudy) {
  const moon = skyList[26]!,
    sun = skyList[22]!,
    twins = skyList[7]!
  skyList.push(
    {
      ...moon,
      name: 'Passing moonlight',
      seed: 775,
      pattern: 'broken',
      preset: 'broken',
      arrange: (w) => w,
      view: { azimuth: 260, altitude: 24, fov: 67 },
      detail: 'Watch the Moon, the silver rim and the meadow as the same bank crosses the disk.',
    },
    {
      ...sun,
      name: 'Broken sunlight',
      seed: 678,
      arrange: (w) => w,
      view: { azimuth: 176, altitude: 18, fov: 58 },
      detail: 'Compare the solar rim and illumination on the prairie under partial cover.',
    },
    {
      ...twins,
      name: 'Hidden fireball',
      pattern: 'overcast',
      detail: 'Dense cloud hides the head. Watch the cloud base and prairie during the flash.',
      arrange: (w) => ({ ...w, low: { ...w.low, base: 1.6, thickness: 0.85, depth: 8, speed: 6 } }),
    },
    {
      ...skyList[9]!,
      name: 'City beneath clouds',
      detail: 'Compare skyglow with CL48 under identical low weather.',
    },
    {
      ...skyList[8]!,
      name: 'Rural darkness',
      detail: 'Compare with CL47. Only the artificial sky brightness changes.',
    },
    {
      ...skyList[6]!,
      name: 'Aurora through gaps',
      detail: 'Compare the sky and the colored light reaching the foreground.',
    },
    {
      ...skyList[21]!,
      name: 'Moving detection window',
      detail: 'Measure the Geminid through the moving gap. Compare best and fixed field contrast.',
    },
    {
      ...twins,
      name: 'Recovery under clouds',
      view: { azimuth: 358, altitude: 25, fov: 62 },
      pattern: 'clear',
      detail:
        'A bank crosses HIP 98583 after the flash. Compare recovery and weather at +20 s and +60 s.',
      arrange(w, at) {
        const low = {
          ...w.low,
          base: 1.5,
          thickness: 0.35,
          depth: 8,
          speed: 25,
          heading: 90,
          evolution: 0,
        }
        return lowCloud({ ...w, low }, at + 20000, 357.924, 16.837, 0.28)
      },
    },
    {
      ...skyList[8]!,
      name: 'Generated Thermal flash',
      startUtcMs: 1797235560000,
      peakMs: 8100.276611328125,
      view: { azimuth: 324, altitude: 26, fov: 62 },
      seed: 153,
      preset: 'cells',
      pattern: 'fair',
      detail:
        'An intact generated Geminid on a Thermal sky. Compare its light on the bank and prairie.',
    },
  )
  // Same fields and UTC origins as CL44 and CL45. Advance the existing
  // weather to each low disk, with the valley mask covering its limbs.
  skyList.push(
    {
      ...skyList[43]!,
      name: 'Moon behind the trees',
      landscape: 'mountain-valley',
      peakMs: 230 * 60000,
      view: { azimuth: 300, altitude: 10, fov: 44 },
      detail: 'The skyline already blocks direct moonlight. Watch the diffuse light on the valley.',
    },
    {
      ...skyList[44]!,
      name: 'Sheltered sunlight',
      landscape: 'mountain-valley',
      peakMs: 290 * 60000,
      view: { azimuth: 234, altitude: 9, fov: 44 },
      detail:
        'Clouds still catch sunlight above the shaded valley. The Moon remains above the ridge.',
    },
  )
}
const archivedOnly = new Set([5, 14, 19, 20, 26, 28, 35])
export const scenes = skyList
  .map((s, i) => ({ ...s, id: 'CL' + String(i + 1).padStart(2, '0') }))
  .filter((_, i) => !artStudy || !archivedOnly.has(i + 1))
// Show the comparison route together above the D.1 regression cases.
if (interactionStudy) scenes.sort((a, b) => Number(b.id >= 'CL44') - Number(a.id >= 'CL44'))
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
      ...(s.id === 'CL52' && { model: 'thermal' as const }),
      epochUtcMs: s.startUtcMs,
      landscapeId: s.landscape,
      conditions: { ...basis.sky.conditions, skyMag: s.skyMag ?? 21.7 },
    },
    presentation: {
      ...basis.presentation,
      entries: false,
      flights: s.id === 'CL52',
      ...(s.id === 'CL52' && { enhanced: false }),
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
  const settings: Settings = {
    ...artDefaults(previous),
    treatment: previous?.treatment ?? 'integrated',
    treatmentOther: previous?.treatmentOther ?? 'direct',
    ...lightingSettings(previous),
    ...reconstructionSettings(previous),
    ...adaptiveSettings(previous),
    ...optimizationSettings(previous),
    ...spatialSettings(previous),
    ...temporalSettings(previous),
    directMode: previous?.directMode ?? 'direct',
    profileLeft: previous?.profileLeft ?? (qualificationStudy ? 'balanced' : 'detail'),
    profileRight: previous?.profileRight ?? (qualificationStudy ? 'linear' : 'smooth'),
    profileView: previous?.profileView ?? 'final',
    profileVariant: previous?.profileVariant ?? 'integrated',
    ...(adaptiveStudy && { filterLeft: 'linear' as const, filterRight: 'linear' as const }),
    ...(reconstructionStudy &&
      !previous && {
        lightingLeft: { light: 'analytical', air: 'transport' } as const,
      }),
    ...comparisonSettings(morphologyStudy, integratedStudy ? undefined : previous),
    ...(integratedStudy && s.id === 'CL03' && { left: 'sculpted' as const }),
    ...(lightingStudy && { axis: 'sampling' as const }),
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
    split: previous?.split ?? (lightingStudy && !integratedStudy),
    divide: previous?.divide ?? 50,
    quality: previous?.quality ?? 'standard',
    seed: s.seed,
    aerosol: 1,
    ...decks(s.preset),
  }
  if (artStudy) {
    initializeArtWeather(settings, s.id)
    settings.split = false
    settings.method = 'B'
    settings.profileView = 'final'
  }
  return settings
}
