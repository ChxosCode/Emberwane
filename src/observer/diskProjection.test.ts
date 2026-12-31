import { effectScope, nextTick, shallowRef } from 'vue'
import { expect, it, vi } from 'vitest'
import skyCatalog from '../assets/catalog-hyg41.csv?raw'
import { DEG, enuToHorizontal, rotate } from '../astronomy/frames'
import { createIdentities } from '../astronomy/identities'
import { observeAt } from '../astronomy/observation'
import { parseCatalog } from '../renderer/catalog'
import type { createRenderer } from '../renderer/renderer'
import { environment } from '../simulation/visibility/environment'
import { skyDirection, skyProjection, separation } from './celestialGeometry'
import { projectedDiskRadius } from './diskProjection'
import { noDisks, solarDiameterDeg } from './diskPresentation'
import { provideCelestial } from './useCelestial'
import { describeSky } from './viewSummary'

vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  provide: vi.fn(),
}))

it('traces the off-axis limb in the pointer direction and reserves the longest radius for labels', () => {
  const camera = { azimuth: 300, altitude: 25, fov: 80 }
  const ratio = 1.6
  const focal = 400 / Math.tan((camera.fov * DEG) / 2)
  const center = skyDirection(camera, 0.8, 0.32, ratio)
  const radius = 1.35 * DEG
  const x = 0.8 * 640,
    y = -0.32 * 400
  const extent = projectedDiskRadius(radius, focal, x, y)
  expect(extent).toBeGreaterThan(2 * focal * Math.tan(radius))
  for (let a = 0; a < 360; a += 15) {
    const dx = Math.cos(a * DEG),
      dy = Math.sin(a * DEG)
    const edge = projectedDiskRadius(radius, focal, x, y, dx, dy)
    const onLimb = skyDirection(camera, (x + edge * dx) / 640, -(y + edge * dy) / 400, ratio)
    expect(separation(center, onLimb)).toBeCloseTo(1.35, 8)
    expect(edge).toBeLessThanOrEqual(extent)
  }
})

const catalog = parseCatalog(skyCatalog)
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }

it('distinguishes display masking, revealing a star by selection, and a physical occultation', async () => {
  const sky = observeAt({ site, epochUtcMs: Date.UTC(2026, 11, 14, 8, 1, 20) }, 0)
  const env = environment(sky)
  const star = createIdentities(catalog).byHip.get(36850)!
  const position = enuToHorizontal(rotate(star.direction, sky.eciToEnu))
  // Move only the test disk. Keep the actual catalog star and limiting sky.
  const moon = {
    ...env.moon,
    ...position,
    altitudeDeg: position.altitudeDeg - 0.75,
    diameterDeg: 0.5,
  }
  const current = shallowRef({ ...env, moon })
  const camera = { azimuth: moon.azimuthDeg, altitude: moon.altitudeDeg, fov: 32 }
  const disks = shallowRef({ ...noDisks, moonRadius: 1.25 * DEG, moonFactor: 5 })
  const invalidate = vi.fn()
  const scope = effectScope()
  const nav = scope.run(() =>
    provideCelestial({
      active: shallowRef(false),
      env: current,
      view: camera,
      disks: () => disks.value,
      canvas: shallowRef({
        clientWidth: 1280,
        clientHeight: 800,
        height: 800,
      } as HTMLCanvasElement),
      display: { planets: true, appearance: 'natural', twinkling: false, milkyWay: true },
      inspecting: () => false,
      obstruction: shallowRef(() => false),
      move: () => camera,
      cancelMove() {},
      identifyCenter() {},
      invalidate,
    }),
  )!
  const renderer = {
    setGuides: () => null,
    pickStars: () => [],
    project: (h: typeof position) => {
      const p = skyProjection(camera, h, 1.6)
      if (!p || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null
      return { x: 50 * (1 + p.x), y: 50 * (1 - p.y) }
    },
  } as unknown as Awaited<ReturnType<typeof createRenderer>>
  nav.attach(catalog)
  nav.render(renderer, [], null)
  nav.findOpen = true
  nav.query = 'Castor'
  expect(nav.results[0]?.status).toBe('Covered by enlarged Moon')
  nav.select('star:36850')
  await nextTick()
  expect(invalidate).toHaveBeenCalled()
  expect(nav.selectedDirection()).toEqual({ id: 'star:36850', position })
  const enlarged = disks.value
  disks.value = { ...noDisks, moonRadius: 0.25 * DEG }
  expect(nav.selected?.visible).toBe(true)
  expect(nav.selectedDirection()?.id).toBe('star:36850')
  nav.clear()
  nav.pick(renderer, 665, 400, false)
  expect(nav.selected).toBeNull()
  disks.value = enlarged
  nav.pick(renderer, 665, 400, false)
  expect(nav.selected).toMatchObject({ id: 'moon', enlarged: true })
  expect(nav.selected!.details).toContainEqual(['Angular diameter', '0.500°'])
  const snapshot = describeSky({
    camera,
    sky,
    selected: nav.selected,
    center: '',
    optics: env,
    flights: false,
    entries: false,
  })
  expect(Object.fromEntries(snapshot.rows)['Display scale']).toContain('Enhanced')
  expect(nav.diskMarkers[0]?.r).toBeGreaterThan(30)
  // Push the center 6 px beyond the right edge. Pick the visible limb
  // but do not extend the offscreen target through the touch allowance.
  current.value = { ...env, moon: { ...moon, ...skyDirection(camera, 1.01, 0, 1.6) } }
  nav.clear()
  nav.pick(renderer, 1270, 400, false)
  expect(nav.selected?.id).toBe('moon')
  nav.pick(renderer, 1240, 400, true)
  expect(nav.selected).toBeNull()
  current.value = { ...env, moon }
  nav.select('moon')
  disks.value = { ...noDisks, moonRadius: 0.25 * DEG }
  expect(nav.selected?.enlarged).toBeUndefined()
  nav.select('sun')
  expect(nav.selected!.details).toContainEqual([
    'Angular diameter',
    solarDiameterDeg(sky).toFixed(3) + '°',
  ])
  nav.select('star:36850')
  disks.value = enlarged
  current.value = { ...env, moon: { ...moon, ...position } }
  expect(nav.selected).toMatchObject({ status: 'Behind Moon', visible: false })
  expect(nav.selectedDirection()).toBeNull()
  scope.stop()
})
