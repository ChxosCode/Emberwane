import {
  computed,
  inject,
  provide,
  reactive,
  ref,
  shallowRef,
  watch,
  type InjectionKey,
  type Ref,
} from 'vue'
import { createIdentities, type SkyIdentities } from '../astronomy/identities'
import type { Catalog } from '../renderer/catalog'
import type { GuideFrame, GuideSettings } from '../renderer/guides'
import type { createRenderer } from '../renderer/renderer'
import type { Environment } from '../simulation/visibility/environment'
import { type Horizontal } from '../astronomy/frames'
import type { CometMaps } from '../astronomy/comets/tail'
import type { Terrain } from '../landscapes/obstruction'
import type { StarPreferences } from './useStars'
import type { View } from './view'
import { centerView, fitSky, skyDirection, skyProjection } from './celestialGeometry'
import { cometDirectory } from './cometTargets'
import { fieldSubjects, finderChart, type FieldPage, type FieldOrder } from './fieldGuide'
import type { Obstacle } from '../renderer/guidesLayout'
import { cometPreview } from './cometPreview'
import {
  displayedTargets,
  regionAt,
  skyTargets,
  type Target,
  type SkyChoice,
} from './celestialTargets'
import type { DiskPresentation } from './diskPresentation'
import { solarDiameterDeg } from './diskScale'
import { projectedDiskRadius } from './diskProjection'

export type { SkyChoice }
type Renderer = Awaited<ReturnType<typeof createRenderer>>
type Bridge = {
  canvas: Ref<HTMLCanvasElement | null>
  view: View
  display: StarPreferences
  active: Ref<boolean>
  inspecting: () => boolean
  prepareNextTick?: () => boolean
  env: Ref<Environment | null>
  obstruction: Ref<(point: Horizontal) => boolean>
  terrain?: () => Terrain | null
  disks?: () => DiskPresentation | null
  move: (to: View, arrived?: () => void) => View
  cancelMove: () => void
  invalidate: () => void
  identifyCenter: () => void
}
export interface SavedNavigation {
  selected: string | null
  previous: View | null
  marker: boolean
  framed: boolean
}
const key: InjectionKey<ReturnType<typeof navigation>> = Symbol('celestial')
export function useCelestial() {
  return inject(key)!
}

export function provideCelestial(bridge: Bridge) {
  const control = navigation(bridge)
  provide(key, control)
  return control
}

function navigation(bridge: Bridge) {
  const { view, display, canvas, active, obstruction, env, move } = bridge
  const blocked = (p: Horizontal) => obstruction.value(p)
  const guides = reactive<GuideSettings['guides']>({
    mode: 'off',
    names: false,
    starNames: false,
    planetNames: false,
    radiant: false,
    shower: false,
    opacity: 0.35,
  })
  const hidden = ref(false),
    findOpen = ref(false),
    query = ref(''),
    identifying = ref(false),
    note = ref('')
  const framed = ref(false)
  const previous = shallowRef<View | null>(null),
    selectedId = ref<string | null>(null)
  const choiceIds = shallowRef<string[]>([])
  const ids = shallowRef<SkyIdentities | null>(null)
  const guide = computed(() => env.value?.sky.shower.guide)
  const showerLandmarks = computed(() => {
    const g = guide.value
    const catalog = ids.value
    if (!g || !catalog) return []
    return [
      catalog.byCode.get(g.constellation)?.name,
      ...g.stars.map((hip) => catalog.byHip.get(hip)?.name),
    ].filter((name): name is string => !!name)
  })
  const overlay = shallowRef<GuideFrame | null>(null)
  const centeredRadiant = ref(false)
  const viewport = shallowRef({ w: 1, h: 1, drawingHeight: 1 })
  const maps = shallowRef<CometMaps | null>(null)
  const cometStatus = ref<'off' | 'preparing' | 'ready' | 'failed'>('off')
  let lastEnvironment: Environment | null = null
  let retry: (() => void) | undefined
  // Cache expensive historical readings across camera changes. A loaded
  // map pair or a new sky tick can change the visible portion of the tail.
  const preview = cometPreview()
  function directory(at: Environment) {
    const terrain = bridge.terrain?.() ?? null
    return cometDirectory(at, obstruction.value, terrain, maps.value, preview.ready(at, terrain))
  }
  const comets = computed(() => (env.value ? directory(env.value) : null))
  function targetsFor(at: Environment | null) {
    const box = viewport.value
    return ids.value && at
      ? skyTargets({
          ids: ids.value,
          env: at,
          view: { ...view },
          aspect: box.w / box.h,
          drawingHeight: box.drawingHeight,
          comets: at === env.value ? comets.value! : directory(at),
          active: active.value,
          display: { ...display },
          blocked: obstruction.value,
        })
      : null
  }
  const physical = computed(() => targetsFor(env.value))
  const targets = computed(() => displayedTargets(physical.value, env.value, bridge.disks?.()))
  // This direction drives the enlargement guard. Reading it from the
  // displayed directory would make selection feed back into visibility.
  function selectedDirection() {
    const id = selectedId.value
    if (!id || !(id.startsWith('star:') || id.startsWith('comet:'))) return null
    const t = physical.value?.resolve(id)
    return t?.visible && t.position ? { id, position: t.position } : null
  }
  // Field markers can appear without a WebGL guide frame. Reserve the
  // same enlarged limb there, including its extension off the optical axis.
  const diskMarkers = computed(() => {
    const disks = bridge.disks?.()
    if (!disks || !env.value) return []
    const { w, h } = viewport.value
    const focal = h / (2 * Math.tan((view.fov * Math.PI) / 360))
    return (['sun', 'moon'] as const).flatMap((id) => {
      const angular = id === 'moon' ? disks.moonRadius : disks.sunRadius
      const factor = id === 'moon' ? disks.moonFactor : disks.sunFactor
      if (factor <= 1 || angular <= 0) return []
      const t = targets.value?.resolve(id)
      if (!t?.visible || !t.position) return []
      const p = skyProjection(view, t.position, w / h)
      if (!p || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return []
      const x = (w * p.x) / 2,
        y = (-h * p.y) / 2
      const r = Math.ceil(projectedDiskRadius(angular, focal, x, y) + 3)
      const cx = x + w / 2,
        cy = y + h / 2
      return [{ id, r, left: cx - r, right: cx + r, top: cy - r, bottom: cy + r }]
    })
  })
  const selected = computed(() =>
    selectedId.value ? (targets.value?.resolve(selectedId.value) ?? null) : null,
  )
  // Keep the guide transient, independently of selection, camera history and
  // persisted navigation. A label never turns on constellation aids.
  const fieldGuide = ref<FieldPage | null>(null)
  const guideOrigin = ref<FieldPage | null>(null)
  const fieldPick = ref('')
  const order = ref<FieldOrder>('view')
  const exclusions = shallowRef<readonly Obstacle[]>([])
  const named = computed(() => ids.value?.stars.filter((s) => s.proper) ?? [])
  const subjects = computed(() =>
    fieldGuide.value && targets.value && env.value && !hidden.value
      ? fieldSubjects(
          targets.value,
          named.value,
          env.value,
          view,
          viewport.value,
          exclusions.value,
          fieldGuide.value === 'list' ? order.value : 'view',
        )
      : [],
  )
  const highlight = computed(
    () => subjects.value.find((s) => s.target.id === fieldPick.value) ?? subjects.value[0],
  )
  const finder = computed(() =>
    selected.value?.kind === 'star' && targets.value && ids.value
      ? finderChart(targets.value, selected.value, view, viewport.value, ids.value)
      : null,
  )
  let suspend: (() => void) | undefined
  function setFieldGuide(page: FieldPage | null, close?: () => void) {
    fieldGuide.value = page
    suspend = close
    if (!page) exclusions.value = []
    if (page) guideOrigin.value = null
  }
  function identifySubject(id: string) {
    const origin = fieldGuide.value
    if (!origin || !targets.value?.resolve(id)) return
    fieldPick.value = id
    select(id)
    guideOrigin.value = origin
    suspend?.()
  }
  function selectNeighbor(id: string) {
    if (!finder.value?.points.some((t) => t.id === id)) return
    const origin = guideOrigin.value
    select(id)
    guideOrigin.value = origin
    fieldPick.value = id
  }

  // Called on demand when positioning the card. Reuse the same directions
  // as Frame tail, even if the head is already completely in view.
  function cometTailPixels() {
    const comet = comets.value
    if (!comet?.id || selectedId.value !== comet.id) return []
    const { w, h } = viewport.value
    return comet.tailDirections().flatMap((p) => {
      const q = skyProjection(view, p, w / h)
      if (!q || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) return []
      return [{ x: ((q.x + 1) * w) / 2, y: ((1 - q.y) * h) / 2 }]
    })
  }
  // Current view samples moving weather between ordinary catalog ticks.
  // Resolve only the requested object, leaving Find and the live selection alone.
  function selectedAt(at: Environment | null) {
    if (!selectedId.value || at === env.value) return selected.value
    return displayedTargets(targetsFor(at), at, bridge.disks?.())?.resolve(selectedId.value) ?? null
  }
  const choices = computed(() => choiceIds.value.flatMap((id) => targets.value?.resolve(id) ?? []))
  const centerRegion = computed(() =>
    env.value
      ? regionAt(env.value, { azimuthDeg: view.azimuth, altitudeDeg: view.altitude }).name
      : '',
  )
  const results = computed(() =>
    findOpen.value ? (targets.value?.results(query.value) ?? []) : [],
  )
  const canBack = computed(() => !!previous.value)
  function attach(catalog: Catalog) {
    ids.value = createIdentities(catalog)
  }
  function dismissChoices() {
    choiceIds.value = []
    identifying.value = false
    note.value = ''
  }
  function clear() {
    guideOrigin.value = null
    framed.value = false
    dismissChoices()
    selectedId.value = null
    centeredRadiant.value = false
  }
  function select(id: string) {
    if (!targets.value?.resolve(id)) return
    clear()
    selectedId.value = id
  }
  function frameShower() {
    if (guide.value) frame('constellation:' + guide.value.constellation, showerMarkers.value)
  }
  function jump(t: Target, to: View) {
    const origin = selectedId.value === t.id ? guideOrigin.value : null
    select(t.id)
    guideOrigin.value = origin
    previous.value = move(to)
  }
  function centerDirection(direction: Horizontal) {
    clear()
    previous.value = move(centerView(view, direction))
  }
  function center(id: string) {
    const t = targets.value?.resolve(id)
    if (t?.canCenter && t.position) jump(t, centerView(view, t.position))
  }
  function frame(id: string, markers: readonly Horizontal[] = []) {
    const target = targets.value?.resolve(id)
    if (!target || (!target.canFrame && !markers.length) || !canvas.value) return
    const { clientWidth: w, clientHeight: h } = canvas.value
    const bottom =
      h <= 600 && w >= 560 ? (h <= 360 ? 120 : 106) : w <= 760 ? 247 : w <= 1060 ? 216 : 195
    const fitPoints = (points: readonly Horizontal[]) =>
      fitSky(points, w, h, Math.min(0.43, bottom / h), Math.min(0.25, 111 / h))
    // Preserve the normal constellation framing if the shower is already
    // comfortably in view. A moving radiant can lie outside its namesake.
    const coversMarkers = (camera: View) =>
      markers.every((point) => {
        const p = skyProjection(camera, point, w / h)
        return p && Math.abs(p.x) <= 0.9 && Math.abs(p.y) <= 0.9
      })
    let fit = fitPoints(target.vertices)
    if (markers.length && (!fit || !coversMarkers(fit.view))) {
      fit = fitPoints([...target.vertices, ...markers])
      if (fit?.partial && !coversMarkers(fit.view)) {
        const focus = fitPoints(markers)
        if (focus) fit = { view: focus.view, partial: true }
      }
    }
    if (fit) {
      jump(target, fit.view)
      framed.value = true
      if (fit.partial)
        note.value =
          target.kind === 'comet'
            ? 'Only part of the tail fits in this view.'
            : 'Only part of the figure fits above the horizon and inside this view.'
    }
  }
  function forgetBack() {
    bridge.cancelMove()
    previous.value = null
  }
  function back() {
    if (!previous.value) return
    clear()
    // A deliberate pan cancels this arrival callback. The single Back
    // destination stays available until the return succeeds or is dismissed.
    move(previous.value, () => {
      previous.value = null
    })
  }
  function save(): SavedNavigation {
    return {
      selected: selectedId.value,
      previous: previous.value,
      marker: centeredRadiant.value,
      framed: framed.value,
    }
  }
  function restore(saved?: SavedNavigation) {
    clear()
    findOpen.value = false
    selectedId.value = saved?.selected ?? null
    previous.value = saved?.previous ?? null
    centeredRadiant.value = saved?.marker ?? false
    framed.value = saved?.framed ?? false
  }
  const showerMarkers = computed(() => {
    const g = guide.value
    if (!g || !env.value?.sky.radiant) return []
    return ['radiant', ...g.stars.map((hip) => 'star:' + hip)].flatMap((id) => {
      const point = targets.value?.resolve(id)?.position
      return point && point.altitudeDeg >= 0 ? [point] : []
    })
  })
  const showerPoints = computed(() => {
    const figure = targets.value?.resolve('constellation:' + guide.value?.constellation)
    return figure?.canFrame ? figure.vertices : showerMarkers.value
  })
  const showGuides = computed(
    () =>
      guides.mode === 'all' ||
      guides.names ||
      guides.starNames ||
      guides.planetNames ||
      guides.radiant ||
      guides.shower ||
      !!selectedId.value,
  )
  const showRadiant = computed(
    () =>
      !!env.value?.sky.radiant &&
      (guides.radiant || guides.shower || selectedId.value === 'radiant' || centeredRadiant.value),
  )
  const classicMarker = computed(() => showRadiant.value && !showGuides.value)
  watch([guides, selectedId, hidden, centeredRadiant], bridge.invalidate)
  watch(
    () => guides.radiant,
    () => {
      centeredRadiant.value = false
    },
  )
  // Project only while the astronomical layer or the dedicated relationship
  // view is active. Keep catalog identifiers outside the Vue dependency graph.
  function render(
    renderer: Renderer,
    avoid: readonly { x: number; y: number }[],
    trace: (NonNullable<GuideSettings['trace']> & { radiant: Horizontal }) | null,
  ) {
    if (canvas.value) {
      // CSS dimensions drive layout and touch radii. Use the actual capped
      // WebGL buffer for optical footprint, including DPR-only resizes.
      const { clientWidth: w, clientHeight: h, height } = canvas.value
      const drawingHeight = height || h
      const box = viewport.value
      if (w !== box.w || h !== box.h || drawingHeight !== box.drawingHeight)
        viewport.value = { w, h, drawingHeight }
    }
    const pair = renderer.cometMaps?.() ?? null
    cometStatus.value = renderer.cometStatus?.() ?? 'off'
    retry = renderer.retryComet
    if (
      lastEnvironment !== env.value ||
      pair?.before !== maps.value?.before ||
      pair?.after !== maps.value?.after
    ) {
      lastEnvironment = env.value
      maps.value = pair
    }
    const data = ids.value
    if (
      !env.value ||
      hidden.value ||
      !data ||
      (!trace && (bridge.inspecting() || !showGuides.value))
    ) {
      preview.clear()
      overlay.value = renderer.setGuides?.(null) ?? null
      return
    }
    const state = targets.value!
    const { shower, radiant } = env.value.sky
    const { streamLabel, calendarLabel, constellation, stars } = shower.guide
    const picked = trace ? null : selected.value
    if (picked?.comet && picked.position && env.value.clouds && bridge.prepareNextTick?.())
      preview.advance(picked.comet, env.value, bridge.terrain?.() ?? null)
    else preview.clear()
    const others = state.bodyIds()
    if (showRadiant.value || trace) others.push('radiant')
    if (picked?.kind === 'galactic' || picked?.kind === 'comet') others.push(picked.id)
    const objects = others.flatMap((id) => {
      const t = state.resolve(id)
      if (!t) return []
      // A study uses the selected population at the exact cursor, even
      // when the chart's location differs from the primary shower guide.
      const study = id === 'radiant' && trace ? trace.radiant : null
      if (t.kind === 'comet' && t.canFrame) {
        const tail = t.vertices.find((p) => {
          const point = renderer.project(p, true)
          return point && point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100
        })
        return tail ? [{ id, name: t.name + ' tail', position: tail }] : []
      }
      const position = study ?? t.position
      if (!position || (study ? study.altitudeDeg < 0 || blocked(study) : !t.visible)) return []
      return [
        {
          id,
          name:
            id === 'radiant'
              ? t.name + ' · ' + (active.value || trace ? streamLabel : calendarLabel)
              : t.name,
          position,
        },
      ]
    })
    overlay.value = renderer.setGuides({
      identities: data,
      guides: trace
        ? {
            mode: 'selected',
            names: false,
            starNames: false,
            planetNames: false,
            radiant: true,
            shower: true,
            opacity: 0.54,
          }
        : guides,
      selectedCode: picked?.code ?? null,
      selectedId: picked?.id ?? null,
      objects,
      blocked,
      avoid,
      trace,
      showerCode: radiant || trace ? constellation : null,
      showerStars: stars,
    })
  }
  function pick(renderer: Renderer, x: number, y: number, touch: boolean) {
    const state = targets.value
    if (!canvas.value || !state || bridge.inspecting()) return
    const { w, h, drawingHeight } = viewport.value
    const radius = touch ? 19 : 10
    const hits = renderer
      .pickStars(x, y, radius, blocked)
      .map((h) => ({ id: 'star:' + h.hip, d: h.distance }))
    const ids = state.bodyIds()
    const comet = state.comets
    if (comet.id && comet.head) {
      // Avoid evaluating a full coma and its cloud paths on unrelated taps.
      const point = renderer.project(comet.head, true)
      if (point) {
        const d = Math.hypot(x - (point.x * w) / 100, y - (point.y * h) / 100)
        if (d <= radius && state.resolve(comet.id)?.visible) hits.push({ id: comet.id, d })
      }
    }
    if (showRadiant.value) ids.push('radiant')
    if (selected.value?.kind === 'galactic') ids.push(selected.value.id)
    for (const id of ids) {
      const t = state.resolve(id)
      if (!t?.position || !t.visible) continue
      const disk = id === 'sun' || id === 'moon'
      const point = renderer.project(t.position, true)
      // An enlarged limb can still be visible after its center leaves
      // the frame. Test only the actual disk there, without hit padding.
      const rim = disk && !point ? skyProjection(view, t.position, w / h) : null
      if (!point && !rim) continue
      const px = point ? (point.x * w) / 100 : ((1 + rim!.x) * w) / 2,
        py = point ? (point.y * h) / 100 : ((1 - rim!.y) * h) / 2
      const distance = Math.hypot(x - px, y - py)
      let edge = distance
      if (disk) {
        const focal = h / (2 * Math.tan((view.fov * Math.PI) / 360))
        const disks = bridge.disks?.()
        const size =
          (id === 'moon' ? disks?.moonRadius : disks?.sunRadius) ??
          ((id === 'moon' ? env.value!.moon.diameterDeg : solarDiameterDeg(env.value!.sky)) *
            Math.PI) /
            360
        edge = Math.max(
          0,
          distance - projectedDiskRadius(size, focal, px - w / 2, py - h / 2, x - px, y - py),
        )
      }
      if (edge <= (point ? radius : 0)) hits.push({ id, d: edge })
    }
    hits.sort((a, b) => a.d - b.d)
    const closest = hits[0]
    if (!closest) {
      // An extended plume is a fallback only. A star inside it, or any
      // other ordinary point hit, retains the existing crowded-field flow.
      if (
        comet.id &&
        comet.hitTail(
          skyDirection(view, (2 * x) / w - 1, 1 - (2 * y) / h, w / h),
          view,
          w / h,
          drawingHeight,
        )
      ) {
        select(comet.id)
        return
      }
      if (identifying.value) {
        note.value = 'No visible object here. Try a brighter point or Find in sky.'
        choiceIds.value = []
      } else clear()
      return
    }
    const showerPair = (id: string) =>
      id === 'radiant' || guide.value?.stars.some((n) => id === 'star:' + n)
    const nearby = hits
      .filter(
        (h) => h.d <= closest.d + (touch ? 8 : 5) || (showerPair(h.id) && showerPair(closest.id)),
      )
      .slice(0, 6)
    if (nearby.length === 1) select(closest.id)
    else {
      clear()
      choiceIds.value = nearby.map((h) => h.id)
    }
  }
  return reactive({
    framed,
    fieldGuide,
    guideOrigin,
    highlight,
    subjects,
    order,
    fieldPick,
    finder,
    setFieldGuide,
    identifySubject,
    selectNeighbor,
    setGuideObstacles(areas: readonly Obstacle[]) {
      if (fieldGuide.value) exclusions.value = areas
    },
    guides,
    hidden,
    findOpen,
    query,
    results,
    selected,
    selectedDirection,
    diskMarkers,
    selectedAt,
    choices,
    identifying,
    note,
    canBack,
    centerRegion,
    classicMarker,
    centeredRadiant,
    cometStatus,
    cometTailPixels,
    retryComet: () => retry?.(),
    select,
    center,
    centerDirection,
    frame,
    frameShower,
    showFigure: (code: string) => select('constellation:' + code),
    clear,
    back,
    forgetBack,
    identifyCenter: bridge.identifyCenter,
    dismissChoices,
    attach,
    knowsTarget(id: string) {
      return !!targets.value?.resolve(id)
    },
    render,
    pick,
    save,
    restore,
    overlay,
    showerPoints,
    showerLandmarks,
  })
}
