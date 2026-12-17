import type { AppearanceSettings } from '../../src/simulation/appearance'
import { LIGHT_HISTORY_MS } from '../../src/simulation/flights/exposure'
import type { Probe } from './probes'
import { frames, nightUtc, wrapBearings, type Scene } from './scenes'

// Freeze lens properties, not scene lighting or the legacy visibility bug.
// Do not derive these from whatever defaults happen to ship in a later build.
export const referenceOptics: Omit<AppearanceSettings, 'surface' | 'illumination'> = Object.freeze({
  optics: 'refined',
  corePx: 0.72,
  envelope: 0.1,
  glare: 0.035,
  trainGlare: 0.035,
  exposure: Object.freeze({ shutterMs: 50, taper: true, wake: 0.12, decayMs: 32, tracking: false }),
})
export const referenceId = '7A.1-refined-3.5'
export const referenceShutters = {
  observation: referenceOptics.exposure,
  video: Object.freeze({ ...referenceOptics.exposure, shutterMs: 16, taper: false, wake: 0 }),
  instant: Object.freeze({ ...referenceOptics.exposure, shutterMs: 0, taper: false, wake: 0 }),
} as const

// Each row names the control for the question it answers. Diagnostic shutters
// form a chain so adjacent pairs never change wake, taper and duration together.
export const variants = {
  control: ['7A optics · 3.5%', 'control', 'Historical lens with current visibility'],
  glare: [
    'Head glare · 1%',
    'control',
    'Reduce head and wake glare from 3.5% to 1%. Keep the persistent train at 3.5%.',
  ],
  shared: [
    'Shared glare · 1%',
    'glare',
    'Also reduce train glare to 1%, as in the original shared-lens experiment.',
  ],
  currentSpectral: [
    'Spectral · 1%',
    'glare',
    'Classic and Spectral at the same optical power, shutter and gain.',
  ],
  currentSky: [
    'Sky only · 1%',
    'glare',
    'Keep the atmospheric flash and remove only the light falling on the landscape.',
  ],
  softClassic: [
    'Classic · soft highlights · 1%',
    'glare',
    'Compress bright direct light in Classic.',
  ],
  softSpectral: [
    'Spectral · soft highlights · 1%',
    'currentSpectral',
    'Compress bright direct light in Spectral.',
  ],
  directClassic: [
    'Classic · direct only · 1%',
    'glare',
    'Remove sky and terrain flash in Classic.',
  ],
  directSpectral: [
    'Spectral · direct only · 1%',
    'directClassic',
    'Compare color with the sky and terrain flash off in both frames.',
  ],
  clearBox: ['50 ms box · 1%', 'clear', 'Remove taper from the wake-free exposure.'],
  fixed: ['16 ms fixed · 1%', 'clearBox', 'Shorten the exposure to 16 ms.'],
  tracked: [
    '16 ms tracked · 1%',
    'fixed',
    'Align each sample with the leading ray. The camera and integrated light stay fixed.',
  ],
  snapshot: ['Instant · 1%', 'fixed', 'Freeze the source without a shutter or wake.'],
  dry: ['No wake', 'control', 'Same 50 ms tapered shutter with wake turned off'],
  clear: ['Less glare, no wake', 'glare', 'Turn off the wake at 1% glare'],
  box: ['50 ms box', 'dry', 'Remove the taper at 50 ms'],
  video: ['16 ms box', 'box', 'Shorten the rectangular exposure to 16 ms'],
  instant: ['Instant', 'video', 'Sample a single instant without the shutter'],
  shoulder: ['Soft highlights', 'control', 'Compress the high end of the meteor display curve'],
  limited: [
    'Clamped sum',
    'control',
    'Limit accumulated intensity to one before the display curve',
  ],
  bloom: ['Wider glow', 'control', 'Spread the same glare energy over a wider area'],
  spectral: ['Spectral', 'control', 'Use the reference spectrum instead of Classic'],
  color: [
    'Spectral, soft highlights',
    'spectral',
    'Apply the same highlight compression to spectral light',
  ],
  sky: ['Sky flash only', 'control', 'Remove the flash response on terrain'],
  unlit: [
    'No environment flash',
    'sky',
    'Remove atmospheric flash as well, keeping direct meteor light',
  ],
} as const
export type Variant = keyof typeof variants
export type Shot = ReturnType<typeof frames>[number] & { closeUp?: 'split' | 'erosion' }

const currentFireball: Variant[] = [
  'currentSky',
  'currentSpectral',
  'softClassic',
  'softSpectral',
  'directClassic',
  'directSpectral',
]
const closeExposure: Variant[] = ['clearBox', 'fixed', 'tracked', 'snapshot']

export function treatment(base: AppearanceSettings, id: Variant) {
  const lens = { ...base, ...referenceOptics }
  if (
    id === 'glare' ||
    id === 'clear' ||
    id === 'shared' ||
    currentFireball.includes(id) ||
    closeExposure.includes(id)
  )
    lens.glare = 0.01
  if (id === 'shared') lens.trainGlare = 0.01
  if (id === 'dry' || id === 'clear' || id === 'box' || id === 'clearBox')
    lens.exposure = { ...referenceOptics.exposure, wake: 0, taper: id === 'dry' || id === 'clear' }
  if (id === 'video' || id === 'instant') lens.exposure = referenceShutters[id]
  if (id === 'snapshot') lens.exposure = referenceShutters.instant
  if (id === 'fixed' || id === 'tracked')
    lens.exposure = { ...referenceShutters.video, tracking: id === 'tracked' }
  if (id === 'sky' || id === 'unlit' || id === 'currentSky')
    lens.surface = { ...base.surface, mode: 'sky' }
  if (id === 'unlit' || id === 'directClassic' || id === 'directSpectral')
    lens.illumination = { ...base.illumination, mode: 'off' }
  const probe: Probe =
    id === 'color' || id === 'softClassic' || id === 'softSpectral'
      ? 'shoulder'
      : id === 'shoulder' || id === 'limited' || id === 'bloom'
        ? id
        : 'control'
  return {
    lens,
    probe,
    spectral:
      id === 'spectral' ||
      id === 'color' ||
      id === 'currentSpectral' ||
      id === 'softSpectral' ||
      id === 'directSpectral',
  }
}

const optics: Variant[] = ['glare', 'shoulder', 'bloom']
const shutter: Variant[] = ['dry', 'box', 'video', 'instant']
const color: Variant[] = ['spectral', 'color']
const flash: Variant[] = ['sky', 'unlit']

// Avoid an exhaustive product. Revisit peak light for broad comparisons,
// then follow a smaller set throughout onset and extinction.
export function trials(id: string, shot: Shot): Variant[] {
  if (shot.closeUp) return ['control', 'glare', 'clear', ...closeExposure]
  if ((id === 'V08' || id === 'V15') && (shot.prairie || shot.key.endsWith('-shutter')))
    return ['control', 'glare', 'currentSky', 'directClassic', 'currentSpectral', 'directSpectral']
  const primary = shot.offsetMs === 0
  const ids: Variant[] = ['control']
  switch (id) {
    case 'V02':
    case 'V04':
      ids.push('glare', 'dry', 'clear')
      if (primary || id === 'V04' || [76, 98, 138].includes(shot.offsetMs))
        ids.push('box', 'video', 'instant')
      if (primary) ids.push('shoulder', 'limited', 'bloom', ...color)
      break
    case 'V03':
    case 'V05':
      ids.push(...optics, ...shutter)
      break
    case 'V08':
      ids.push(...optics, ...currentFireball)
      if (primary) ids.push('limited', ...color, ...flash)
      break
    case 'V09':
      ids.push(...shutter)
      if (primary) ids.push(...optics)
      else ids.push('glare')
      break
    case 'V10':
      ids.push(...optics, 'shared')
      break
    case 'V15':
      ids.push(
        'glare',
        'shoulder',
        ...flash,
        'currentSky',
        'currentSpectral',
        'directClassic',
        'directSpectral',
      )
      if (primary) ids.push('bloom', 'limited')
      break
    default:
      ids.push(...optics)
  }
  return ids
}

export function studyShots(
  scene: Scene,
  endMs: number | undefined,
  targetMs: number,
  closeUp?: { scene: 'split' | 'erosion'; utcMs: number; view: Scene['view'] },
) {
  const shots: Shot[] = frames(scene)
  if (scene.id === 'V13') {
    for (const azimuth of wrapBearings) {
      shots.push({ ...shots[0]!, key: 'V13-az' + azimuth, view: { ...scene.view, azimuth } })
    }
    const offsetMs = Date.parse(nightUtc) - Date.parse(scene.epoch)
    shots.push(...shots.map((shot) => ({ ...shot, key: shot.key + '-night', offsetMs })))
  }
  if (closeUp)
    shots.push({
      ...shots[0]!,
      key: scene.id + '-' + closeUp.scene,
      closeUp: closeUp.scene,
      offsetMs: closeUp.utcMs - targetMs,
      view: closeUp.view,
    })
  if (scene.id === 'V08' || scene.id === 'V15') {
    if (!endMs || endMs <= targetMs) throw Error('Expected a fireball ending after peak')
    // The atmospheric shutter clears earlier than the prompt wake. Keep
    // background meteors active for both extinction checks.
    for (const [key, delay] of [
      ['shutter', referenceShutters.observation.shutterMs],
      ['after', LIGHT_HISTORY_MS],
    ] as const) {
      shots.push({ ...shots[0]!, key: scene.id + '-' + key, offsetMs: endMs - targetMs + delay })
    }
    shots.push(
      ...shots.map((s) => ({
        ...s,
        key: s.key.replace(scene.id, scene.id + '-prairie'),
        prairie: true,
      })),
    )
  }
  return shots
}

export const flashMovies: Variant[] = ['glare', 'currentSky', 'directClassic']
export function movies(scene: Scene): Variant[] {
  switch (scene.id) {
    case 'V02':
    case 'V04':
      return ['control', 'glare', 'dry', 'clear']
    case 'V03':
    case 'V05':
      return ['control', 'glare']
    case 'V08':
      return [
        'control',
        'shoulder',
        ...flashMovies,
        'bloom',
        'currentSpectral',
        'softClassic',
        'softSpectral',
      ]
    case 'V15':
      return ['control', ...flashMovies]
    case 'V10':
      return ['glare']
    case 'V13':
      return ['control']
    default:
      return []
  }
}
