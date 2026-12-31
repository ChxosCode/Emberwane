import { Vector3, type Scene, type PerspectiveCamera } from 'three'
import type { Horizontal } from '../astronomy/frames'
import type { Figure, SkyIdentities } from '../astronomy/identities'
import { planetNames } from '../astronomy/planets'
import { projectedDiskRadius } from '../observer/diskProjection'
import type { Catalog } from './catalog'
import type { createSky } from './sky'
import type { Illumination } from './illumination'
import { guideLines } from './guidesLines'
import {
  guideProjection,
  bearing,
  worldDirection,
  type GuidePoint,
  type GuideSegment,
} from './guidesProjection'

type Blocked = (h: Horizontal) => boolean
type Sky = ReturnType<typeof createSky>
export interface GuideSettings {
  readonly identities: SkyIdentities
  readonly guides: {
    mode: 'off' | 'selected' | 'all'
    names: boolean
    starNames: boolean
    planetNames: boolean
    radiant: boolean
    shower: boolean
    opacity: number
  }
  readonly selectedCode: string | null
  readonly selectedId: string | null
  readonly showerCode: string | null
  readonly showerStars: readonly number[]
  readonly objects: readonly { id: string; name: string; position: Horizontal }[]
  readonly blocked: Blocked
  readonly avoid: readonly GuidePoint[]
  readonly trace: { start: Horizontal; end: Horizontal; direction: Horizontal } | null
}

export interface GuideAnchor extends GuidePoint {
  id: string
  name: string
  detail?: string
  kind: 'star' | 'planet' | 'figure' | 'radiant' | 'direction' | 'flight'
  priority: number
  selected: boolean
  radius: number
}
export interface GuideFrame {
  width: number
  height: number
  utcMs: number
  opacity: number
  anchors: GuideAnchor[]
  strokes: readonly GuideSegment[]
  daylight: boolean
  avoid: readonly (GuidePoint & { radius?: number })[]
  clear: (x: number, y: number) => boolean
}
export interface StarHit extends GuidePoint {
  hip: number
  distance: number
}

function paths(identities: SkyIdentities, scene: Scene, light: Illumination) {
  const figures = identities.figures.map((figure) => {
    const vertices = new Map(
      figure.vertices.map((v) => [v.hip, { direction: v.direction, world: new Vector3() }]),
    )
    const segments = figure.lines.flatMap((line) =>
      line.slice(1).map((end, i) => [vertices.get(line[i]!.hip)!, vertices.get(end.hip)!] as const),
    )
    return { figure, vertices: Array.from(vertices.values()), segments }
  })
  const strokes = guideLines(
    scene,
    light,
    figures.reduce((n, f) => n + f.segments.length, 2),
  )
  const named = identities.stars.filter(
    (star) => star.magnitude <= 4.5 && (star.proper || star.designation),
  )
  return { identities, figures, named, strokes }
}

export function createGuides(
  scene: Scene,
  camera: PerspectiveCamera,
  sky: Sky,
  light: Illumination,
  catalog: Catalog,
) {
  const view = guideProjection(camera, light)
  const ray = new Vector3()
  const stars = sky.points.geometry.getAttribute('position')
  const planets = sky.planets.geometry.getAttribute('position')
  const planetFlux = sky.planets.geometry.getAttribute('photometry')
  let prepared: ReturnType<typeof paths> | undefined

  function starRay(i: number) {
    return ray.fromBufferAttribute(stars, i).applyMatrix3(sky.celestialToWorld)
  }

  // Test only on demand, using exactly the same HIP order, current
  // fractional orientation, projection and atmospheric tables as the GPU.
  function pickStars(x: number, y: number, radius: number, blocked: Blocked) {
    const hits: StarHit[] = []
    for (let i = 0; i < catalog.length; i++) {
      const direction = starRay(i)
      const point = view.project(direction)
      if (!point) continue
      const distance = Math.hypot(x - point.x, y - point.y)
      if (distance > radius) continue
      const star = catalog[i]!
      if (view.margin(direction, star.magnitude) < -0.5 || blocked(bearing(direction))) continue
      hits.push({ ...point, hip: star.hip, distance })
    }
    return hits.sort((a, b) => a.distance - b.distance || a.hip - b.hip)
  }

  function frame(
    settings: GuideSettings,
    width: number,
    height: number,
    utcMs: number,
  ): GuideFrame | null {
    const {
      identities,
      guides,
      selectedCode,
      selectedId,
      trace,
      blocked,
      showerStars,
      showerCode,
    } = settings
    if (prepared?.identities !== identities) {
      prepared?.strokes.dispose()
      prepared = paths(identities, scene, light)
    }
    const { figures, named, strokes } = prepared
    const anchors: GuideAnchor[] = []
    const arcs: GuideSegment[] = []
    const center = (p: GuidePoint) => Math.hypot(p.x - width / 2, p.y - height / 2) / height
    const shower = !!(guides.shower || trace) && !!showerCode
    const focused = (f: Figure) =>
      (f.code === selectedCode &&
        (guides.mode !== 'off' || selectedId === 'constellation:' + f.code)) ||
      (shower && f.code === showerCode)
    const project = (d: Vector3, allowOutside = false) => {
      const p = view.project(d, allowOutside)
      if (!p || blocked(bearing(d))) return null
      return p
    }

    for (const { figure, vertices, segments } of figures) {
      const highlight = focused(figure)
      const draw = guides.mode === 'all' || highlight
      const label = guides.names || highlight
      if (!draw && !label) continue
      const selected = selectedId === 'constellation:' + figure.code
      let nearer: GuidePoint | null = null
      let inView = 0
      for (const v of vertices) {
        const world = v.world.copy(v.direction).applyMatrix3(sky.celestialToWorld)
        if (label) {
          const p = project(world)
          if (p) inView++
          if (p && (!nearer || center(p) < center(nearer))) nearer = p
        }
      }
      if (draw)
        for (const [a, b] of segments) {
          const segment = view.segment(a.world, b.world)
          if (!segment) continue
          arcs.push(segment)
          strokes.append(segment, highlight ? 'highlight' : 'figure')
        }
      if (label) {
        // A partial figure can still have a visible name near an in-frame
        // vertex even when its visual center lies beyond the viewport.
        const point =
          project(ray.copy(figure.direction).applyMatrix3(sky.celestialToWorld)) ??
          (inView > 1 || selected ? nearer : null)
        if (point)
          anchors.push({
            ...point,
            kind: 'figure',
            id: 'constellation:' + figure.code,
            name: figure.name,
            priority: highlight ? 2 : 6 + center(point),
            selected,
            radius: 0,
          })
      }
    }
    if (trace) {
      const start = worldDirection(trace.start)
      const end = worldDirection(trace.end)
      const source = worldDirection(trace.direction)
      const extension = view.segment(start, source)
      const flight = view.segment(start, end)
      for (const segment of [extension, flight]) if (segment) arcs.push(segment)
      strokes.append(extension, 'extension')
      strokes.append(flight, 'flight')
      const p = project(start),
        q = project(source)
      if (p)
        anchors.push({
          ...p,
          kind: 'flight',
          name: 'Luminous path',
          id: 'trace',
          priority: 2.1,
          radius: 9,
          selected: false,
        })
      if (q)
        anchors.push({
          ...q,
          kind: 'flight',
          name: 'Flight direction',
          id: 'backtrace',
          priority: 2.2,
          radius: 4,
          selected: false,
        })
    }
    strokes.commit(width, height, guides.opacity)
    const starsToLabel = new Set<number>()
    if (guides.starNames) for (const star of named) starsToLabel.add(star.hip)
    if (shower) for (const hip of showerStars) starsToLabel.add(hip)
    if (selectedId?.startsWith('star:')) starsToLabel.add(Number(selectedId.slice(5)))
    for (const hip of starsToLabel) {
      const star = identities.byHip.get(hip)
      if (!star) continue
      const world = starRay(star.index)
      const point = project(world)
      if (!point || view.margin(world, star.magnitude) < -0.5) continue
      const id = 'star:' + hip
      const priority =
        shower && showerStars.includes(hip) ? 3 : 10 + star.magnitude + 0.5 * center(point)
      anchors.push({
        ...point,
        id,
        name: star.name,
        kind: 'star',
        priority,
        selected: id === selectedId,
        radius: 5,
      })
    }

    const avoid: (GuidePoint & { radius?: number })[] = [...settings.avoid]
    for (const { id, name, position } of settings.objects) {
      const planet = id.startsWith('planet:')
      const selected = id === selectedId
      const radiant = id === 'radiant'
      const disk = id === 'moon' || id === 'sun'
      if (!(selected || radiant || planet || disk)) continue
      let d: Vector3
      let radius = 5
      if (planet) {
        const index = planetNames.findIndex((p) => id === 'planet:' + p)
        if (index < 0) continue
        d = ray.fromBufferAttribute(planets, index).applyMatrix3(sky.celestialToWorld)
        if (view.margin(d, planetFlux.getX(index)) < -0.5) continue
      } else if (disk) d = id === 'moon' ? light.moon.value : light.sun.value
      else d = worldDirection(position).applyQuaternion(sky.change)
      const p = project(d, disk)
      if (!p) continue
      if (disk) {
        const size = id === 'moon' ? light.moonRadius.value : light.sunRadius.value
        if (size <= 0) continue
        const scale = id === 'moon' ? light.diskScale.value.y : light.diskScale.value.x
        const focal = height * 0.5 * camera.projectionMatrix.elements[5]
        // Center off screen: omit its label, but leave its visible limb
        // clear. Use the inward radius, bounded even near the camera plane.
        const dx = Math.min(width, Math.max(0, p.x)) - p.x
        const dy = Math.min(height, Math.max(0, p.y)) - p.y
        if (dx || dy) {
          const inward = projectedDiskRadius(
            size * scale,
            focal,
            p.x - width / 2,
            p.y - height / 2,
            dx,
            dy,
          )
          if (Math.hypot(dx, dy) <= inward) avoid.push({ ...p, radius: inward })
          continue
        }
        radius = Math.max(
          7,
          scale > 1
            ? projectedDiskRadius(size * scale, focal, p.x - width / 2, p.y - height / 2)
            : focal * Math.tan(size),
        )
      }
      // Reserve a clear patch even when the point's own label is off.
      if (!selected && !radiant && !guides.planetNames) {
        avoid.push({ ...p, radius })
        continue
      }
      anchors.push({
        ...p,
        id,
        name,
        kind: radiant ? 'radiant' : planet || disk ? 'planet' : 'direction',
        priority: radiant ? 1 : 5 + center(p),
        selected,
        radius: radiant ? 12 : radius,
      })
    }
    const radiant = anchors.find((a) => a.kind === 'radiant')
    if (radiant) {
      // Castor and the GMN mean are less than five pixels apart at the
      // opening scale. Group only the annotation. Keep both targets exact.
      for (const hip of showerStars) {
        const star = anchors.find((a) => a.id === 'star:' + hip)
        if (!star || Math.hypot(star.x - radiant.x, star.y - radiant.y) > 20) continue
        const object = settings.objects.find((o) => o.id === 'radiant')!
        const separation =
          (starRay(identities.byHip.get(hip)!.index).angleTo(
            worldDirection(object.position).applyQuaternion(sky.change),
          ) *
            180) /
          Math.PI
        radiant.detail = separation.toFixed(2) + '° from ' + star.name
        radiant.selected ||= star.selected
        anchors.splice(anchors.indexOf(star), 1)
        break
      }
      const back = anchors.find((a) => a.id === 'backtrace')
      if (back && Math.hypot(back.x - radiant.x, back.y - radiant.y) < 24)
        anchors.splice(anchors.indexOf(back), 1)
    }
    if (!anchors.length) return null
    return {
      width,
      height,
      utcMs,
      strokes: arcs,
      daylight: light.sun.value.y > -0.05,
      anchors,
      opacity: guides.opacity,
      avoid,
      clear: (x, y) => view.clear(x, y, blocked),
    }
  }
  return {
    update: view.update,
    frame,
    pickStars,
    hide() {
      prepared?.strokes.hide()
    },
    dispose() {
      prepared?.strokes.dispose()
    },
  }
}
