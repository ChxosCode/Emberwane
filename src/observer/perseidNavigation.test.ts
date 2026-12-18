import { effectScope, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import stars from '../assets/catalog-hyg41.csv?raw'
import { observeAt } from '../astronomy/observation'
import { parseCatalog } from '../renderer/catalog'
import { geminidShower, perseidShower } from '../simulation/showers'
import { environment } from '../simulation/visibility/environment'
import { fitSky, skyProjection } from './celestialGeometry'
import { streamSky } from './entries'
import { provideCelestial } from './useCelestial'
import { initialView } from './view'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  provide: vi.fn(),
}))

const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const catalog = parseCatalog(stars)

it.each([
  [1280, 800],
  [390, 844],
  [844, 390],
])(
  'frames the moving radiant and landmarks at %i × %i without losing the actual region',
  (width, height) => {
    const active = shallowRef(true)
    const at = (hour: number) => {
      const epochUtcMs = Date.UTC(2026, 7, 13, hour)
      const sky = observeAt({ site, epochUtcMs }, 0, perseidShower)
      return environment(active.value ? streamSky(sky) : sky)
    }
    const env = shallowRef(at(2))
    const view = { ...initialView }
    const scope = effectScope()
    const nav = scope.run(() =>
      provideCelestial({
        active,
        env,
        view,
        canvas: shallowRef({ clientWidth: width, clientHeight: height } as HTMLCanvasElement),
        display: { planets: true, milkyWay: true, appearance: 'natural', twinkling: false },
        inspecting: () => false,
        obstruction: shallowRef(() => false),
        move: (next, arrived) => {
          const origin = { ...view }
          Object.assign(view, next)
          arrived?.()
          return origin
        },
        cancelMove() {},
        invalidate: () => {},
        identifyCenter: () => {},
      }),
    )!
    nav.attach(catalog)
    nav.guides.shower = true
    expect(nav.showerLandmarks).toEqual(['Perseus', 'Mirfak', 'Miram'])
    nav.findOpen = true
    expect(nav.results.slice(0, 4).map((t) => t.name)).toEqual([
      'Perseid radiant',
      'Perseus',
      'Mirfak',
      'Miram',
    ])
    nav.query = 'PER'
    expect(nav.results.some((t) => t.id === 'radiant')).toBe(true)
    nav.findOpen = false
    nav.select('radiant')
    expect(nav.selected?.constellation).toBe('Cassiopeia')
    env.value = at(8)
    expect(nav.selected?.constellation).toBe('Camelopardalis')
    expect(nav.selected?.subtitle).toContain('GMN')
    for (const layers of [true, false]) {
      active.value = layers
      env.value = at(8)
      nav.frameShower()
      expect(nav.selected?.name).toBe('Perseus')
      for (const id of ['radiant', 'star:15863', 'star:13268']) {
        nav.select(id)
        const p = skyProjection(view, nav.selected!.position!, width / height)!
        expect(Math.abs(p.x)).toBeLessThan(1)
        expect(Math.abs(p.y)).toBeLessThan(1)
        if (id === 'radiant') expect(nav.selected?.subtitle).toContain(layers ? 'GMN' : 'IMO')
      }
    }
    active.value = true
    env.value = environment(
      streamSky(
        observeAt({ site, epochUtcMs: geminidShower.guide.chicagoUtcMs! }, 0, geminidShower),
      ),
    )
    nav.frameShower()
    const bottom = height <= 600 ? 106 : width <= 760 ? 247 : 195
    expect(view).toEqual(
      fitSky(
        nav.showerPoints,
        width,
        height,
        Math.min(0.43, bottom / height),
        Math.min(0.25, 111 / height),
      )!.view,
    )
    scope.stop()
  },
)
