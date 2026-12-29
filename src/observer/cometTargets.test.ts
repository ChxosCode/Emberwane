import { effectScope, ref, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import stars from '../assets/catalog-hyg41.csv?raw'
import { createIdentities } from '../astronomy/identities'
import { observeAt } from '../astronomy/observation'
import type { ObserverSite } from '../astronomy/earth'
import { dustInterval } from '../astronomy/comets/dustGrid'
import { reconstructDust } from '../astronomy/comets/historicalDust'
import type { CometMaps } from '../astronomy/comets/tail'
import { parseCatalog } from '../renderer/catalog'
import type { createRenderer } from '../renderer/renderer'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import { references } from '../../tools/visual/comets/reference'
import { skyTargets } from './celestialTargets'
import { skyDirection, skyProjection } from './celestialGeometry'
import { provideCelestial } from './useCelestial'
import { describeSky } from './viewSummary'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  provide: vi.fn(),
}))
const catalog = parseCatalog(stars)
const ids = createIdentities(catalog)
const display = { planets: true, milkyWay: true, appearance: 'natural' as const, twinkling: false }
const view = { azimuth: 333, altitude: 12.5, fov: 32 }
const clear = () => false
function at(site: ObserverSite = references.N4.site, epochUtcMs = Date.parse(references.N4.utc)) {
  return environment(observeAt({ site, epochUtcMs }, 0), { ...defaultConditions, atmosphere: 2 })
}
function targets(t: string) {
  return skyTargets({
    ids,
    env: at(references.N4.site, Date.parse(t)),
    display,
    blocked: clear,
    view,
    aspect: 1.6,
    active: false,
  })
}

it('searches all historical objects with punctuation-independent aliases, without inventing an unavailable position', () => {
  const finder = targets('2026-12-14T08:00Z')
  for (const term of ['Comet NEOWISE', 'neowise', 'C/2020 F3', '2020f3'])
    expect(finder.results(term)[0]?.id).toBe('comet:neowise')
  expect(finder.results('Bopp')[0]?.id).toBe('comet:hale-bopp')
  expect(finder.results('Hale Bopp')[0]?.id).toBe('comet:hale-bopp')
  expect(finder.results('C/2006 P1')[0]?.id).toBe('comet:mcnaught')
  expect(finder.results('comets').map((t) => t.name)).toEqual(['Hale-Bopp', 'McNaught', 'NEOWISE'])
  expect(finder.results('').some((t) => t.comet)).toBe(false)
  expect(finder.resolve('comet:fictional')).toBeNull()
  expect(finder.resolve('comet:neowise')).toMatchObject({
    name: 'NEOWISE',
    canCenter: false,
    canFrame: false,
    position: null,
    status: expect.stringContaining('30 Sept 2020'),
  })
})

it('keeps the selection valid when the clock crosses a coverage edge and reports only in-range estimates', () => {
  const id = 'comet:neowise'
  const available = targets(references.N4.utc)
  const t = available.resolve(id)!
  expect(available.results('').find((r) => r.comet)?.id).toBe(id)
  expect(t).toMatchObject({ visible: true, canCenter: true, kind: 'comet', constellation: 'Lynx' })
  expect(Object.fromEntries(t.details)).toMatchObject({
    'Estimated coma': '+2.35 mag',
    'Received coma': '+3.40 mag',
    'Coma contrast': 'Prominent',
  })
  const current = describeSky({
    camera: view,
    center: 'Lynx',
    selected: t,
    sky: at().sky,
    optics: at(),
    flights: false,
    entries: false,
  })
  expect(Object.fromEntries(current.rows)).toMatchObject({
    'Selected object': 'NEOWISE · In view',
    'Coma contrast': 'Prominent',
  })
  expect(targets(references.N3.utc).resolve(id)?.visible).toBe(true)
  expect(targets('2020-07-15T17:00Z').resolve(id)).toMatchObject({
    visible: false,
    canCenter: true,
  })
  expect(targets('2020-09-30T23:59:59.999Z').resolve(id)?.position).not.toBeNull()
  expect(targets('2020-10-01T00:00:00Z').resolve(id)).toMatchObject({
    position: null,
    canCenter: false,
    visible: false,
  })
})

it.each([view, { azimuth: 359.9, altitude: 3, fov: 2 }, { azimuth: 180, altitude: 90, fov: 80 }])(
  'round trips a tail tap across tilted observation cameras',
  (camera) => {
    for (const aspect of [390 / 844, 1.6]) {
      const p = skyProjection(camera, skyDirection(camera, 0.72, -0.43, aspect), aspect)!
      expect(p.x).toBeCloseTo(0.72, 8)
      expect(p.y).toBeCloseTo(-0.43, 8)
    }
  },
)

function navigation(
  sky: ReturnType<typeof at>,
  camera: typeof view,
  maps: CometMaps | null = null,
) {
  const surface = { clientWidth: 1280, clientHeight: 800, height: 800 } as HTMLCanvasElement
  const pickStars = vi.fn(() => [] as { hip: number; distance: number }[])
  const renderer = {
    cometMaps: () => maps,
    cometStatus: () => (maps ? 'ready' : 'failed'),
    setGuides: () => null,
    project: (target: Parameters<typeof skyProjection>[1]) => {
      const q = skyProjection(camera, target, 1.6)
      return q ? { x: (q.x + 1) * 50, y: (1 - q.y) * 50 } : null
    },
    pickStars,
  } as unknown as Awaited<ReturnType<typeof createRenderer>>
  const scope = effectScope()
  const pickCenter = () => nav.pick(renderer, 640, 400, false)
  const nav = scope.run(() =>
    provideCelestial({
      active: ref(false),
      canvas: shallowRef(surface),
      view: camera,
      display,
      env: shallowRef(sky),
      obstruction: shallowRef(clear),
      inspecting: () => false,
      move(next, arrived) {
        const old = { ...camera }
        Object.assign(camera, next)
        arrived?.()
        return old
      },
      cancelMove() {},
      invalidate() {},
      identifyCenter: pickCenter,
    }),
  )!
  nav.attach(catalog)
  nav.render(renderer, [], null)
  return { nav, pickStars, renderer, surface, scope }
}

it('ignores the twilight head at Duluth without preventing deliberate selection or centering', () => {
  const sky = at(references.N4.site, Date.parse('2020-07-15T02:22Z'))
  const camera = { azimuth: 321.9, altitude: 16.9, fov: 32 }
  const { nav, scope } = navigation(sky, camera)
  nav.identifyCenter()
  expect(nav.selected).toBeNull()
  nav.select('comet:neowise')
  expect(nav.selected).toMatchObject({
    visible: false,
    canCenter: true,
    status: 'Bright sky · Difficult to see',
  })
  nav.center('comet:neowise')
  expect(nav.canBack).toBe(true)
  expect(camera.fov).toBe(32)
  scope.stop()
})

it('updates the pick threshold when only drawing resolution changes and keeps the same photometry', () => {
  const sky = at(references.N4.site, Date.parse('2020-07-15T02:32Z'))
  const { nav, scope, renderer, surface } = navigation(sky, { ...view })
  nav.center('comet:neowise')
  expect(nav.selected?.visible).toBe(false)
  const details = nav.selected?.details
  surface.height = 1600
  nav.render(renderer, [], null)
  expect(nav.selected?.visible).toBe(true)
  expect(nav.selected?.details).toEqual(details)
  nav.clear()
  nav.identifyCenter()
  expect(nav.selected?.id).toBe('comet:neowise')
  scope.stop()
})

it('picks, projects and frames the rendered plasma even without a dust worker', () => {
  const { site, utc } = references.H1
  const camera = { azimuth: 317, altitude: 17, fov: 32 }
  const { nav, scope, renderer } = navigation(at(site, Date.parse(utc)), camera)
  expect(nav.cometTailPixels()).toEqual([])
  // Four rays on the visible filament in the 1280 × 800 guided opening.
  for (const [x, y] of [
    [630, 320],
    [608, 345],
    [646, 298],
    [680, 259],
  ] as const) {
    nav.pick(renderer, x, y, false)
    expect(nav.selected?.id).toBe('comet:hale-bopp')
    nav.clear()
  }
  nav.select('comet:hale-bopp')
  expect(nav.selected?.canFrame).toBe(false)
  const pixels = nav.cometTailPixels()
  expect(pixels.length).toBeGreaterThan(1)
  expect(pixels.every((p) => p.x >= 0 && p.x <= 1280 && p.y >= 0 && p.y <= 800)).toBe(true)
  expect(pixels.some((p) => p.y < 200)).toBe(true)
  const cropped = navigation(at(site, Date.parse(utc)), { azimuth: 317, altitude: 24, fov: 5 })
  cropped.nav.select('comet:hale-bopp')
  expect(cropped.nav.selected).toMatchObject({
    canFrame: true,
    status: 'Head outside view · Tail in view',
  })
  cropped.nav.frame('comet:hale-bopp')
  expect(cropped.nav.canBack).toBe(true)
  cropped.scope.stop()
  scope.stop()
})

it('gives an overlapping star priority over the M4 tail and lets keyboard users frame and return', () => {
  const { site, utc } = references.M4
  const sky = at(site, Date.parse(utc))
  const id = 'mcnaught'
  const { before, after, mix } = dustInterval(id, sky.sky.utcMs)!
  const maps = {
    before: reconstructDust({ id, site, utcMs: before }),
    after: reconstructDust({ id, site, utcMs: after }),
    mix,
  }
  const camera = { azimuth: 242.8, altitude: 4.66, fov: 32 },
    initial = { ...camera }
  const { nav, pickStars, renderer, scope } = navigation(sky, camera, maps)
  pickStars.mockReturnValueOnce([{ hip: 36850, distance: 3 }])
  nav.pick(renderer, 640, 400, true)
  expect(nav.selected?.id).toBe('star:36850')
  nav.identifying = true
  nav.identifyCenter()
  expect(nav.selected).toMatchObject({
    id: 'comet:mcnaught',
    canCenter: false,
    canFrame: true,
    status: expect.stringContaining('Tail in view'),
  })
  expect(nav.cometTailPixels().length).toBeGreaterThan(1)
  expect(camera).toEqual(initial)
  nav.frame(nav.selected!.id)
  expect(camera).not.toEqual(initial)
  const saved = nav.save()
  nav.restore()
  nav.restore(saved)
  expect(nav.selected?.id).toBe('comet:mcnaught')
  nav.back()
  expect(camera).toEqual(initial)
  expect(nav.selected).toBeNull()
  scope.stop()
})
