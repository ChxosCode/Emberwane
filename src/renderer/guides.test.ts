import { InstancedBufferGeometry, Mesh, PerspectiveCamera, Scene, Vector4 } from 'three'
import { expect, it } from 'vitest'
import { observeAt } from '../astronomy/observation'
import { DEG, enuToHorizontal, rotate } from '../astronomy/frames'
import { createIdentities } from '../astronomy/identities'
import { streamSky } from '../observer/entries'
import { defaultConditions, environment } from '../simulation/visibility/environment'
import catalogText from '../assets/catalog-hyg41.csv?raw'
import { parseCatalog } from './catalog'
import { createIllumination } from './illumination'
import { createSky } from './sky'
import { createGuides, type GuideFrame, type GuideSettings } from './guides'
import { labelLayout } from './guidesLayout'
import { clipArc, worldDirection } from './guidesProjection'

const catalog = parseCatalog(catalogText)
const ids = createIdentities(catalog)
const chicago = {
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  epochUtcMs: Date.UTC(2026, 11, 14, 8, 1, 20),
}
const instant = streamSky(observeAt(chicago, 0))
const blocked = () => false
const castor = ids.byHip.get(36850)!
const radiant = instant.geminids!
function fixture() {
  const scene = new Scene()
  const light = createIllumination()
  light.setEnvironment(environment(instant))
  const sky = createSky(catalog, light.uniforms)
  sky.setOrientation(instant)
  const camera = new PerspectiveCamera(72, 1.6)
  camera.rotation.set(radiant.altitudeDeg * DEG, -radiant.azimuthDeg * DEG, 0, 'YXZ')
  const layer = createGuides(scene, camera, sky, light.uniforms, catalog)
  const settings: GuideSettings = {
    identities: ids,
    guides: {
      mode: 'off',
      names: false,
      starNames: false,
      planetNames: false,
      radiant: false,
      shower: false,
      opacity: 0.35,
    },
    showerCode: 'Gem',
    showerStars: [36850, 37826],
    selectedCode: null,
    selectedId: null,
    objects: [],
    blocked,
    avoid: [],
    trace: null,
  }
  function sample(fov: number, offsetMs = 0) {
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sky.sample(
      instant.utcMs + offsetMs,
      1,
      false,
      true,
      (800 * camera.projectionMatrix.elements[5]) / 2,
      true,
      true,
    )
    layer.update(1280, 800, false)
  }
  sample(72)
  function frame(custom: Partial<GuideSettings> = {}) {
    return layer.frame({ ...settings, ...custom }, 1280, 800, instant.utcMs)
  }
  function close() {
    layer.dispose()
    expect(scene.children).toHaveLength(0)
    sky.dispose()
    light.dispose()
  }
  return { scene, light, layer, camera, sample, settings, frame, close }
}

it('clips chords with two offscreen endpoints, including an endpoint behind the eye', () => {
  const a = new Vector4(-2, 0, 0, 1)
  const b = new Vector4(3, 0, 0, 1)
  const across = clipArc(a, b, 400, 200)!
  expect(across).toMatchObject({
    a: { x: 0, y: 100 },
    b: { x: 400, y: 100 },
    trimA: false,
    trimB: false,
  })
  expect(clipArc(a, new Vector4(-3, -2, 0, 1), 400, 200)).toBeNull()
  const behind = new Vector4(3, 0, 0, -1)
  const ray = clipArc(new Vector4(0, 0, 0, 1), behind, 400, 200)!
  expect(ray.a.x).toBe(200)
  expect(ray.b.x).toBeCloseTo(400)
  expect(ray.trimA).toBe(true)
  expect(ray.trimB).toBe(false)
  expect(clipArc(behind, behind, 400, 200)).toBeNull()
})

it('projects an exact fractional target for a pick before enabling guides and rejects concealed light', () => {
  const { layer, camera, scene, light, sample, close } = fixture()
  sample(2, 875)
  const direction = enuToHorizontal(rotate(castor.direction, observeAt(chicago, 0.875).eciToEnu))
  const p = worldDirection(direction).project(camera)
  const x = (1 + p.x) * 640,
    y = (1 - p.y) * 400
  expect(layer.pickStars(x, y, 0.02, blocked)[0]?.hip).toBe(36850)
  layer.update(1280, 800, false, () => -Infinity)
  expect(layer.pickStars(x, y, 0.02, blocked)).toEqual([])
  layer.update(1280, 800, false)
  expect(layer.pickStars(x, y, 0.02, blocked)[0]?.hip).toBe(36850)
  expect(scene.children).toHaveLength(0)
  expect(layer.pickStars(x, y, 12, () => true)).toEqual([])
  light.setEnvironment(environment(instant, { ...defaultConditions, limit: -5, sensitivity: -3 }))
  expect(layer.pickStars(x, y, 12, blocked)[0]?.hip).toBe(36850)
  light.uniforms.moon.value.copy(worldDirection(direction))
  light.uniforms.moonRadius.value = 0.005
  expect(layer.pickStars(x, y, 12, blocked)).toEqual([])
  light.setEnvironment(environment(observeAt(chicago, 8 * 3600)))
  expect(layer.pickStars(x, y, 12, blocked)).toEqual([])
  close()
})

it.each(['moon', 'sun'] as const)(
  'keeps star picks and guide labels clear of the enlarged %s',
  (id) => {
    const { layer, frame, light, camera, settings, close } = fixture()
    const star = enuToHorizontal(rotate(castor.direction, instant.eciToEnu))
    const point = worldDirection(star).project(camera)
    const x = (1 + point.x) * 640,
      y = (1 - point.y) * 400
    const position = { ...star, altitudeDeg: star.altitudeDeg - 0.75 }
    light.uniforms[id].value.copy(worldDirection(position))
    light.uniforms[id === 'moon' ? 'moonRadius' : 'sunRadius'].value = 0.25 * DEG
    const labels = () =>
      frame({
        guides: { ...settings.guides, starNames: true },
        selectedId: id,
        objects: [{ id, name: id, position }],
      })!
    const castorPresent = () => labels().anchors.some((a) => a.name === 'Castor')
    const canPick = () => layer.pickStars(x, y, 1, blocked).some((hit) => hit.hip === castor.hip)
    expect(canPick()).toBe(true)
    expect(castorPresent()).toBe(true)
    light.uniforms.diskScale.value[id === 'moon' ? 'y' : 'x'] = 5
    expect(canPick()).toBe(false)
    const enlarged = labels()
    expect(castorPresent()).toBe(false)
    const disk = enlarged.anchors.find((a) => a.id === id)!
    expect(disk.radius).toBeGreaterThan(11)
    const placement = labelLayout()(enlarged, [], () => 50)
    expect(placement.labels.some((item) => item.anchor.id === id)).toBe(true)
    for (const { box } of placement.labels) {
      const dx = Math.max(box.left - disk.x, 0, disk.x - box.right)
      const dy = Math.max(box.top - disk.y, 0, disk.y - box.bottom)
      expect(Math.hypot(dx, dy)).toBeGreaterThan(disk.radius)
    }
    light.uniforms.diskScale.value.set(1, 1)
    expect(canPick()).toBe(true)
    light.uniforms.diskScale.value[id === 'moon' ? 'y' : 'x'] = 5
    light.uniforms[id].value.set(1.01, 0, 0).unproject(camera).normalize()
    const cropped = labels()
    expect(cropped.anchors.some((a) => a.id === id)).toBe(false)
    expect(cropped.avoid.some((a) => a.x > 1280 && a.x - a.radius! < 1280)).toBe(true)
    close()
  },
)

it('batches all figures, preserves explicit focus when off, and disables all draws on hide', () => {
  const { scene, settings, layer, frame, close } = fixture()
  frame({ guides: { ...settings.guides, mode: 'all' } })
  const mesh = scene.children[0] as Mesh<InstancedBufferGeometry>
  expect(scene.children.length).toBe(1)
  expect(mesh.geometry).toBeInstanceOf(InstancedBufferGeometry)
  expect(mesh.geometry.instanceCount).toBeGreaterThan(20)
  expect(mesh.geometry.getAttribute('bounds').count).toBe(698)
  expect(frame()).toBeNull()
  expect(mesh.visible).toBe(false)
  const focused = frame({ selectedCode: 'Gem', selectedId: 'constellation:Gem' })
  expect(focused?.anchors.map((a) => a.name)).toEqual(['Gemini'])
  expect(mesh.geometry.instanceCount).toBe(16)
  expect(mesh.visible).toBe(true)
  layer.hide()
  expect(mesh.visible).toBe(false)
  close()
})

it('combines nearby Castor and radiant labels without snapping the catalog or back-projection', () => {
  const { sample, scene, frame, settings, close } = fixture()
  const shower = {
    guides: { ...settings.guides, shower: true },
    objects: [{ name: 'Geminid radiant · GMN', id: 'radiant', position: radiant }],
  }
  const wide = frame(shower)!
  expect(wide.anchors.find((a) => a.id === 'radiant')?.detail).toBe('0.47° from Castor')
  expect(wide.anchors.find((a) => a.id === 'star:37826')?.name).toBe('Pollux')
  expect(wide.anchors.find((a) => a.id === 'star:36850')).toBeUndefined()
  sample(2)
  const direction = { azimuthDeg: radiant.azimuthDeg + 2.4, altitudeDeg: radiant.altitudeDeg + 0.5 }
  const start = { azimuthDeg: radiant.azimuthDeg + 0.2, altitudeDeg: radiant.altitudeDeg - 0.25 }
  const narrow = frame({ ...shower, trace: { start, end: radiant, direction } })!
  const marker = narrow.anchors.find((a) => a.id === 'radiant')!
  const other = narrow.anchors.find((a) => a.id === 'star:36850')!
  expect(marker.detail).toBeUndefined()
  expect(Math.hypot(marker.x - other.x, marker.y - other.y)).toBeCloseTo(189, 0)
  const mesh = scene.children[0] as Mesh<InstancedBufferGeometry>
  const i = mesh.geometry.instanceCount - 2
  expect(mesh.geometry.getAttribute('style').getX(i)).toBe(2)
  expect(mesh.geometry.getAttribute('style').getX(i + 1)).toBe(3)
  expect(mesh.geometry.getAttribute('bounds').getZ(i)).toBeCloseTo(
    narrow.anchors.find((a) => a.id === 'backtrace')!.x,
    3,
  )
  close()
})

it('keeps selected markers legible while suppressing competing labels, panels, terrain and meteors', () => {
  const frame: GuideFrame = {
    width: 390,
    strokes: [],
    daylight: false,
    height: 844,
    utcMs: 0,
    opacity: 0.35,
    anchors: Array.from({ length: 120 }, (_, i) => ({
      x: 20 + (i % 8) * 50,
      y: 40 + Math.floor(i / 8) * 50,
      name: 'Star ' + i,
      id: 'star:' + i,
      priority: i,
      selected: i === 60,
      radius: 5,
      kind: 'star',
    })),
    avoid: [{ x: 20, y: 40 }],
    clear: (_x, y) => y < 700,
  }
  const layout = labelLayout()
  const draw = () => layout(frame, [{ left: 0, right: 390, top: 0, bottom: 120 }], () => 50)
  const { labels, markers } = draw()
  expect(markers.map((a) => a.id)).toEqual(['star:60'])
  expect(labels[0]?.anchor.id).toBe('star:60')
  expect(labels.length).toBeLessThanOrEqual(6)
  expect(labels.every((l) => l.box.top >= 120 && l.box.bottom < 700)).toBe(true)
  expect(draw().labels).toEqual(labels)
  for (const a of labels)
    for (const b of labels)
      if (a !== b)
        expect(
          a.box.right <= b.box.left ||
            a.box.left >= b.box.right ||
            a.box.top >= b.box.bottom ||
            a.box.bottom <= b.box.top,
        ).toBe(true)
  const none = layout({ ...frame, anchors: [frame.anchors[0]!] }, [], () => 50)
  expect(none.labels).toHaveLength(0)
})
