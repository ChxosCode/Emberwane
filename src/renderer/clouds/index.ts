import {
  DataTexture,
  Data3DTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
  type PerspectiveCamera,
  type Texture,
} from 'three'
import { bindTarget, validateUpload } from '../graphics'
import { GraphicsError } from '../skyAssets'
import { CloudBufferError } from './production'
import type { Illumination } from '../illumination'
import type { clearLight } from '../clearSky'
import type { AirProfile } from '../../simulation/optics/profile'
import {
  cloudFrame,
  cloudTransmission,
  fieldBytes,
  type CloudFrame,
} from '../../simulation/clouds/field'
import { mapSize, noiseSize } from '../../simulation/clouds/noise'
import { regionLimit, shell, type Weather } from '../../simulation/clouds/weather'
import vertexShader from '../shaders/panorama.vert.glsl?raw'
import atmosphere from '../shaders/atmosphere.glsl?raw'
import illumination from '../shaders/illumination.glsl?raw'
import airPath from '../shaders/airPath.glsl?raw'
import field from './field.glsl?raw'
import lighting from './light.frag.glsl?raw'
import { compositeStages, type Integration } from './profiles'
import prefilterFragment from './prefilter.frag.glsl?raw'
import composite from './composite.frag.glsl?raw'
import reconstruct from './reconstruct.glsl?raw'
import spatialFilter from './spatial.glsl?raw'
import { bindSpatial, spatialRadius, type SpatialStudy } from './spatial'
import {
  temporalUniforms,
  temporalProfile,
  historyDecision,
  bindHistory,
  temporalMaps,
  type TemporalStudy,
  type Sample,
} from './temporal'
import temporalShader from './temporal.glsl?raw'
import { filterMode, type Reconstruction } from './reconstruction'
import { sampling, type CloudPass, type Sampling } from './sampling'
import clearSky from '../shaders/clearSky.glsl?raw'
import segment from './segment.glsl?raw'
import shadowPath from './shadow.glsl?raw'
import shadowPass from './shadow.frag.glsl?raw'
import advanced from './advanced.glsl?raw'
import { shadowGrid, diagnosticIds, lightIds, airIds, type LightingStudy } from './shadow'
import { bindMorphology } from './morphology'
import { bindBounds } from './bounds'
import { bindTraversal, type Traversal } from './adaptive'
import boundsShader from './bounds.glsl?raw'
import traverseShader from './traverse.glsl?raw'
import transferShader from './transfer.glsl?raw'
import optimizeShader from './optimized.glsl?raw'
import highlightShader from './highlights.glsl?raw'
import lunar from '../shaders/lunar.glsl?raw'
import {
  airTrials,
  lightingTrials,
  highlightTrials,
  baseline,
  optViews,
  treatment,
  traversalFor,
  type OptimizationStudy,
  type OptimizationChoice,
} from './optimization'

export type CloudMode = 'clear' | 'clouds' | 'reference' | 'transmission'
const index = { clear: 0, clouds: 1, reference: 2, transmission: 3 }
export interface CloudView {
  weather: Weather
  rightWeather?: Weather
  study?: LightingStudy
  reconstruction?: Reconstruction
  traversal?: Traversal
  optimization?: OptimizationStudy
  spatial?: SpatialStudy
  temporal?: TemporalStudy
  integration?: Integration
  sourcePass?: { separated: boolean; solar: number | undefined }
  quality: Exclude<keyof typeof sampling, 'reference'>
  comparison?: Sampling
  measure?: (pass: CloudPass, draw: () => void) => void
  left: CloudMode
  right: CloudMode | null
  divide: number
}
type Tables = ReturnType<typeof clearLight>['tables']
type Surface = Mesh<PlaneGeometry, ShaderMaterial>
function bindField() {
  const shape = bindMorphology()
  const uniforms = {
    ...shape.uniforms,
    siteRadius: { value: 6371 },
    weatherMap: { value: null as Texture | null },
    billows: { value: null as Texture | null },
    decks: { value: [new Vector4(), new Vector4()] },
    form: { value: [new Vector4(), new Vector4()] },
    offsets: { value: Array.from({ length: 10 }, () => new Vector3()) },
    aim: { value: Array.from({ length: regionLimit }, () => new Vector4()) },
    mods: { value: Array.from({ length: regionLimit }, () => new Vector4()) },
    ranges: { value: new Vector2() },
  }
  function load(frame: CloudFrame) {
    shape.load(frame)
    if (!uniforms.weatherMap.value) {
      const { map, volume } = fieldBytes()
      const half = (n: number) => DataUtils.toHalfFloat(n / 256)
      const a = new DataTexture(
        Uint16Array.from(map, half),
        mapSize,
        mapSize,
        RGBAFormat,
        HalfFloatType,
      )
      const b = new Data3DTexture(Uint16Array.from(volume, half), noiseSize, noiseSize, noiseSize)
      b.format = RedFormat
      b.type = HalfFloatType
      b.wrapR = RepeatWrapping
      for (const t of [a, b]) {
        t.minFilter = t.magFilter = LinearFilter
        t.wrapS = t.wrapT = RepeatWrapping
        t.needsUpdate = true
      }
      uniforms.weatherMap.value = a
      uniforms.billows.value = b
    }
    uniforms.siteRadius.value = frame.low.radius
    let cursor = 0
    for (const [i, k] of [frame.low, frame.high].entries()) {
      const l = k.layer
      uniforms.decks.value[i]!.set(0.01 * l.coverage, k.enabled ? l.depth : 0, l.base, l.thickness)
      uniforms.form.value[i]!.set(k.family, 1 / l.scale, +l.front, k.front)
      for (const [n, o] of k.offsets.entries()) uniforms.offsets.value[i * 5 + n]!.fromArray(o)
      for (const region of k.regions) {
        const { ray, radius, shift, strength, softness, clearing } = region
        uniforms.aim.value[cursor]!.set(ray.x, ray.y, ray.z, radius)
        uniforms.mods.value[cursor++]!.set(
          shift.x,
          shift.z,
          clearing ? -strength : strength,
          softness,
        )
      }
    }
    uniforms.ranges.value.set(frame.low.regions.length, cursor)
  }
  function release() {
    uniforms.weatherMap.value?.dispose()
    uniforms.billows.value?.dispose()
    uniforms.weatherMap.value = uniforms.billows.value = null
  }
  return { uniforms, load, release }
}
export function cloudRenderer(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  sky: Scene,
  terrain: Surface,
  light: Illumination,
  studyMode:
    | 'clouds'
    | 'lighting'
    | 'reconstruction'
    | 'sampling'
    | 'optimization'
    | 'spatial'
    | 'integrated'
    | 'artistic'
    | 'production'
    | 'temporal' = 'clouds',
  interaction?: {
    uniforms: Record<string, { value: unknown }> & { weatherLit: { value: boolean } }
    shader: string
    cometShader?: string
  },
) {
  const temporalStudy = studyMode === 'temporal'
  const artistic = studyMode === 'artistic' || studyMode === 'production'
  const integrated = studyMode === 'integrated' || artistic
  const spatialStudy = integrated || temporalStudy || studyMode === 'spatial'
  const optimizationStudy = spatialStudy || studyMode === 'optimization'
  const adaptiveStudy = optimizationStudy || studyMode === 'sampling'
  const reconstructionStudy = adaptiveStudy || studyMode === 'reconstruction'
  const lightingStudy = reconstructionStudy || studyMode === 'lighting'
  const floatSupported =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  let floating = floatSupported
  const data = bindField()
  const bounds = bindBounds()
  const traversal = bindTraversal()
  const spatial = bindSpatial()
  const history = temporalUniforms()
  const grid = shadowGrid(renderer)
  const plane = new PlaneGeometry(2, 2)
  const original = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  const uniforms = {
    ...interaction?.uniforms,
    ...data.uniforms,
    ...bounds.uniforms,
    ...traversal.uniforms,
    ...spatial.uniforms,
    ...history,
    ...grid.uniforms,
    gridActive: { value: false },
    lightModel: { value: 0 },
    airModel: { value: 0 },
    diagnostic: { value: 0 },
    tuning: { value: new Vector4(1, 1, 1, 1) },
    treatments: { value: new Vector2() },
    highlights: { value: new Vector2() },
    solarVisibility: { value: 1 },
    separateDirect: { value: false },
    solarView: { value: null as Texture | null },
    lunarView: { value: null as Texture | null },
    groundRadius: { value: 0 },
    asymmetry: { value: 0 },
    scaleHeight: { value: 0 },
    singleAlbedo: { value: 0 },
    ...light,
    original: { value: original.texture },
    unfiltered: { value: null as Texture | null },
    layerLeft: { value: null as Texture | null },
    layerRight: { value: null as Texture | null },
    imageSize: { value: new Vector2() },
    divider: { value: 1 },
    modes: { value: new Vector2() },
    samples: { value: 20 },
    shadows: { value: 2 },
    lightGroup: { value: 6 },
    filterRadius: { value: new Vector2() },
    filterModes: { value: new Vector2() },
    storeLinear: { value: false },
    transmissionOnly: { value: false },
    urban: { value: 0 },
    airColumns: { value: null as Texture | null },
    indirect: { value: null as Texture | null },
    airLit: { value: false },
    molecular: { value: new Vector3() },
    aerosol: { value: new Vector3() },
    ozone: { value: new Vector3() },
    nearAir: { value: new Vector3() },
    groundShade: { value: 1 },
  }
  function pass(source: string) {
    // Keep the new field and its lighting out of the archived programs.
    // In D.1.5 switching candidates changes uniforms within each variant.
    if (artistic) source = '#define ARTISTIC_STUDY 1\n' + source
    const mat = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: source,
      depthTest: false,
      depthWrite: false,
    })
    const scene = new Scene(),
      quad = new Mesh(plane, mat)
    quad.frustumCulled = false
    scene.add(quad)
    // Keep the original programs available during comparisons. Swapping
    // the same material's defines on every draw would churn shader programs.
    // Two weather bits plus at most 25 light/air permutations per program.
    const kernelStride = 128
    const variants = new Map<number, ShaderMaterial>([[0, mat]])
    function select(w: Weather, choice?: OptimizationChoice, kernel = 0) {
      // Specialize the two inner loops, so an inexpensive candidate does
      // not carry the grid or both atmospheric integrators in its hot path.
      const trial = choice ? 1 + lightingTrials[choice.light] + 5 * airTrials[choice.air] : 0
      const key =
        (w.regions.length ? 0 : 1) + (w.morphology ? 2 : 0) + 4 * trial + kernelStride * kernel
      let variant = variants.get(key)
      if (!variant) {
        variant = new ShaderMaterial({
          uniforms,
          vertexShader,
          fragmentShader: source,
          depthTest: false,
          depthWrite: false,
          defines: {
            // The solo program has a single output path. Keep debug and
            // split draws on their respective general programs.
            ...(kernel && choice
              ? { PROFILE_VOLUME: 1 }
              : kernel
                ? { PROFILE_SOLO: kernel, ...(kernel === 6 && { PROFILE_PREFILTER: 1 }) }
                : {}),
            ...(!w.regions.length && { GENERATED_ONLY: 1 }),
            ...(w.morphology && { MORPHOLOGY: 1 }),
            ...(choice && {
              LIGHT_TRIAL: lightingTrials[choice.light],
              AIR_TRIAL: airTrials[choice.air],
            }),
          },
        })
        variants.set(key, variant)
      }
      quad.material = variant
    }
    return {
      scene,
      select,
      dispose() {
        for (const v of variants.values()) v.dispose()
      },
    }
  }
  const materials =
    (integrated ? '#define INTEGRATED_STUDY 1\n' : '') +
    (temporalStudy ? '#define TEMPORAL_STUDY 1\n' : '') +
    (spatialStudy ? '#define SPATIAL_STUDY 1\n' : '') +
    (optimizationStudy ? '#define OPTIMIZATION_STUDY 1\n' : '') +
    (adaptiveStudy ? '#define ADAPTIVE_STUDY 1\n' : '') +
    (lightingStudy ? '#define LIGHT_STUDY 1\n' : '') +
    (reconstructionStudy ? '#define RECONSTRUCTION_STUDY 1\n' : '')
  const studyShader = lightingStudy
    ? [
        atmosphere,
        clearSky,
        shadowPath,
        `#ifdef PROFILE_VOLUME
        const int lightModel=1,airModel=2,diagnostic=0;
        #else
        uniform int lightModel,airModel,diagnostic;
        #endif
        vec3 studyGroup(vec3 d,float s,int k,float level);`,
      ].join('\n')
    : ''
  const march = pass(
    [
      materials,
      field,
      illumination,
      interaction?.shader ?? '',
      airPath,
      segment,
      studyShader,
      ...(optimizationStudy ? [transferShader, optimizeShader] : []),
      ...(adaptiveStudy ? [boundsShader, traverseShader] : []),
      ...(temporalStudy ? ['vec4 resolveCloud(vec3 d,float lowBeam,vec4 fresh);'] : []),
      lighting,
      ...(temporalStudy ? [temporalShader] : []),
      lightingStudy ? advanced : '',
    ].join('\n'),
  )
  const shadow =
    lightingStudy && !integrated
      ? pass([field, illumination, shadowPath, shadowPass].join('\n'))
      : null
  const combine = pass(
    [
      materials,
      field,
      illumination,
      interaction?.shader ?? '',
      atmosphere,
      reconstruct,
      spatialStudy ? spatialFilter : '',
      ...(optimizationStudy ? [clearSky, lunar, highlightShader] : []),
      interaction?.cometShader ?? '',
      composite,
    ].join('\n'),
  )
  const prefilter =
    integrated && studyMode !== 'production'
      ? pass(
          [
            '#define RECONSTRUCTION_STUDY 1\n#define PROFILE_FILTER 1',
            reconstruct,
            spatialFilter,
            prefilterFragment,
          ].join('\n'),
        )
      : null
  let filtered: WebGLRenderTarget | undefined
  function releaseFilter() {
    filtered?.dispose()
    filtered = undefined
    uniforms.unfiltered.value = null
  }
  if (studyMode !== 'production') {
    terrain.material.defines.CLOUD_COMPARISON = 1
    Object.assign(terrain.material.uniforms, {
      groundShade: uniforms.groundShade,
      modes: uniforms.modes,
      divider: uniforms.divider,
      imageSize: uniforms.imageSize,
    })
  }
  const targets: (WebGLRenderTarget | undefined)[] = []
  const spares: (WebGLRenderTarget | undefined)[] = []
  const maps: (WebGLRenderTarget | undefined)[] = []
  const previous: (Sample | undefined)[] = []
  const historyStatus: string[] = [],
    historyUsed: boolean[] = []
  function forget(i: number, keepOverlay = false) {
    previous[i] = undefined
    spares[i]?.dispose()
    spares[i] = undefined
    if (!keepOverlay) {
      maps[i]?.dispose()
      maps[i] = undefined
    }
    history.previousCloud.value = null
    historyStatus[i] = 'Clear'
    historyUsed[i] = false
  }
  let allocated = false
  function free(i: number) {
    if (temporalStudy) forget(i)
    if (i === 0 && filtered) releaseFilter()
    targets[i]?.dispose()
    targets[i] = undefined
    ;(i === 0 ? uniforms.layerLeft : uniforms.layerRight).value = null
  }
  function release() {
    if (!allocated) return
    bounds.release()
    spatial.release()
    grid.release()
    data.release()
    free(0)
    free(1)
    original.dispose()
    allocated = false
  }
  function render(
    view: CloudView,
    utcMs: number,
    size: Vector2,
    city: number,
    air: AirProfile,
    tables: Tables,
  ) {
    const { left, right, quality, weather, reconstruction, optimization } = view
    const temporal = left === 'clouds' ? view.temporal : undefined
    const map = temporal ? temporalMaps[temporal.view] : 0
    history.showHistory.value = map !== 0
    // The dense comparison in this edition needs Configuration B light
    // and air, with an independent fixed 80-step, full-size traversal.
    const pair =
      optimization &&
      (left === 'clouds' || spatialStudy ? optimization.pair : ([baseline, baseline] as const))
    const experiment = left === 'clouds' ? view.spatial : undefined
    if (spatialStudy && !view.spatial) throw Error('Missing spatial settings')
    const study = view.study
    const treatments = pair ? [treatment(pair[0]), treatment(pair[1])] : study?.pair
    if (optimizationStudy && (!pair || !study || !view.traversal))
      throw Error('Missing optimization settings')
    const frame = cloudFrame(weather, utcMs)
    const other = right && view.rightWeather ? cloudFrame(view.rightWeather, utcMs) : undefined
    // With both decks empty, ordinary views can go directly to the sky.
    // Maps still need to show zero sampling or full transmission.
    const mapActive =
      integrated &&
      left === 'clouds' &&
      (view.integration?.sources ||
        experiment?.view !== 'final' ||
        view.traversal?.samplingDiagnostic === 'count')
    const mode = (m: CloudMode, f: CloudFrame) =>
      !mapActive && !f.low.enabled && !f.high.enabled && m !== 'transmission' ? 0 : index[m]
    const u = uniforms
    if (reconstruction) {
      const next = floatSupported && reconstruction.precision === 'auto'
      if (floating !== next) {
        // Keep the celestial frame, density data and shadow grid identical
        // while switching only the two diffuse cloud targets.
        free(0)
        free(1)
        floating = next
      }
      u.filterModes.value.set(
        filterMode(reconstruction.filters[0], floating),
        filterMode(reconstruction.filters[1], floating),
      )
    }
    u.modes.value.set(mode(left, frame), right ? mode(right, other ?? frame) : 0)
    u.groundShade.value = 1
    if (!u.modes.value.x && !u.modes.value.y) {
      release()
      if (terrain.parent !== sky) sky.add(terrain)
      renderer.render(sky, camera)
      return
    }
    if (terrain.parent !== combine.scene) combine.scene.add(terrain)
    allocated = true
    const cut = Math.round((size.x * view.divide) / 100)
    const key = temporal
      ? JSON.stringify([
          temporal.revision,
          temporal.pair,
          temporal.view,
          size.x,
          size.y,
          cut,
          right,
          quality,
          floating,
          weather,
          air,
          city,
          study?.tuning,
          view.traversal?.maxSamples,
          view.traversal?.spacingM,
          light.sunRadius.value > 0,
          light.moonRadius.value > 0,
        ])
      : ''
    if (spatialStudy) spatial.prepare(experiment, !!right)
    // The shared dense comparison retains the approved solar response
    // without changing its independent fixed traversal.
    if ((integrated || temporalStudy) && left === 'reference') u.solarProfiles.value.set(1, 1)
    data.load(frame)
    const trial = view.traversal
    const canSkip = (m: string) => m === 'skip' || m === 'combined'
    if (
      (pair
        ? pair[0].sampler === 'combined' || (right && pair[1].sampler === 'combined')
        : trial?.hierarchy && (canSkip(trial.marchLeft) || (right && canSkip(trial.marchRight)))) &&
      left === 'clouds' &&
      frame.low.enabled &&
      weather.low.coverage > 0 &&
      weather.low.coverage < 90
    )
      bounds.load()
    else bounds.release()
    const fast =
      integrated &&
      view.integration &&
      view.integration.variant !== 'baseline' &&
      left === 'clouds' &&
      experiment?.view === 'final' &&
      trial?.samplingDiagnostic === 'final' &&
      !view.integration.sources
    const solo = fast && right === null
    const lowFilter =
      solo && view.integration?.variant === 'prefilter' && experiment?.pair[0].filter === 'adaptive'
    if (!lowFilter && filtered) releaseFilter()
    if (!pair) march.select(weather)
    combine.select(
      weather,
      undefined,
      solo ? (lowFilter ? 6 : compositeStages[view.integration?.stage ?? 'complete']) : 0,
    )
    u.imageSize.value.copy(size)
    u.divider.value = right ? (other || study ? cut / size.x : view.divide / 100) : 1
    u.urban.value = city
    u.airLit.value =
      !!tables &&
      (light.sun.value.y > -0.21 || (light.moonRadius.value > 0 && light.moon.value.y > 0))
    u.solarView.value = tables?.solar.texture ?? null
    u.lunarView.value = tables?.lunar.texture ?? null
    u.groundRadius.value = air.radius
    u.scaleHeight.value = air.aerosolHeight
    u.singleAlbedo.value = air.albedo
    u.asymmetry.value = air.directionality
    if (study && treatments) {
      u.diagnostic.value = spatialStudy
        ? experiment?.view === 'saturation'
          ? 10
          : 0
        : optimization
          ? left === 'clouds'
            ? optViews[optimization.view]
            : 0
          : diagnosticIds[study.diagnostic]
      if (view.integration?.sources) u.diagnostic.value = 16
      if (pair)
        u.highlights.value.set(
          highlightTrials[pair[0].highlight],
          highlightTrials[pair[1].highlight],
        )
      const t = study.tuning
      u.tuning.value.set(t.direction, t.fill, t.softness, t.penetration)
      u.treatments.value.set(airIds[treatments[0]!.air], airIds[treatments[1]!.air])
    }
    u.airColumns.value = tables?.columns ?? null
    u.indirect.value = tables?.indirect ?? null
    u.molecular.value.fromArray(air.molecularRGB)
    u.aerosol.value.fromArray(air.aerosolRGB)
    u.ozone.value.fromArray(air.ozoneRGB)
    u.nearAir.value.set(air.molecularDepth, air.aerosolDepth, air.aerosolHeight)
    const solar = light.sun.value
    const source = solar.y > 0 ? solar : light.moonRadius.value ? light.moon.value : null
    function shade(frame: CloudFrame) {
      const direct = source && source.y > 0 ? cloudTransmission(frame, source, Infinity, 32) : 1
      u.solarVisibility.value = solar.y > 0 ? direct : 1
      const opacity = (['low', 'high'] as const).map((d) => {
        const { layer: l, regions, radius } = frame[d]
        const height = l.base + 0.5 * l.thickness
        // A broad angular estimate for a panorama with no per-pixel depth.
        // Direct shadow above is sampled from the actual intervening field.
        let added = 0,
          open = 1
        for (const region of regions) {
          const t = shell(radius, height, region.ray.y)
          const distance = Math.hypot(
            t * region.ray.x + region.shift.x,
            t * region.ray.z + region.shift.z,
            height,
          )
          const amount = region.strength * (1 - distance / Math.hypot(distance, region.radius))
          if (region.clearing) open *= 1 - amount
          else added += amount
        }
        return open * Math.min(1, 0.01 * l.coverage + added) * (1 - Math.exp(-0.65 * l.depth))
      })
      const amount = 1 - (1 - opacity[0]!) * (1 - opacity[1]!)
      return 1 - 0.28 * (1 - direct) - amount * (solar.y > 0 ? 0.22 : 0.19 - 0.28 * city)
    }
    const leftShade = interaction?.uniforms.weatherLit.value ? 1 : shade(frame)
    // Disk-averaged glare only. Leave the existing environmental light
    // estimate alone until the scattering and receiver study.
    u.separateDirect.value = !!view.sourcePass?.separated
    if (view.sourcePass?.solar !== undefined) u.solarVisibility.value = view.sourcePass.solar
    u.groundShade.value = leftShade
    original.setSize(size.x, size.y)
    function side(i: 0 | 1, method: CloudMode, from: number, to: number) {
      if (!u.modes.value.getComponent(i)) {
        free(i)
        return
      }
      if (treatments) {
        const model = treatments[i]!
        u.lightModel.value = lightIds[model.light]
        u.airModel.value = airIds[model.air]
      }
      if (pair) march.select(weather, pair[i], fast ? 1 : 0)
      const choice = experiment?.pair[i]
      if (spatialStudy) spatial.select(choice)
      if (trial)
        traversal.load(pair ? traversalFor(trial, pair[i]) : trial, i === 1, method !== 'clouds')
      if (view.integration && method === 'clouds' && trial?.samplingDiagnostic === 'count')
        u.sampleView.value = 1
      const config =
        method === 'reference' ? (view.comparison ?? sampling.reference) : sampling[quality]
      const cap = method === 'transmission' ? 768 : (choice?.width ?? config.cap)
      const scale = Math.min(1, cap / Math.max(size.x, size.y))
      const w = Math.max(1, Math.round(size.x * scale)),
        h = Math.max(1, Math.round(size.y * scale))
      const allocate = () =>
        new WebGLRenderTarget(w, h, {
          depthBuffer: false,
          type: floating ? HalfFloatType : UnsignedByteType,
        })
      let buffer = (targets[i] ??= allocate())
      buffer.setSize(w, h)
      // Include the outer adaptive taps and their bilinear neighbors.
      const guard = spatialStudy ? 3 : 2
      const x = Math.max(0, Math.floor(from * w) - guard)
      const end = Math.min(w, Math.ceil(to * w) + guard)
      const output = i === 0 ? u.layerLeft : u.layerRight
      if (temporalStudy) {
        history.temporalWeight.value = 0
        history.temporalOffset.value.set(0, 0)
        history.previousCloud.value = null
        if (temporal && temporalProfile(temporal.pair[i])) {
          const spare = (spares[i] ??= allocate())
          spare.setSize(w, h)
          const stamp: Sample = {
            key,
            step: temporal.step,
            mode: temporal.mode,
            profile: temporal.pair[i],
            strength: temporal.strength,
            utc: utcMs,
            // A display-only curtain can move without an emitted light field.
            transient:
              temporal.aurora ||
              light.flashScale.value > 0 ||
              light.auroraWeights.value.lengthSq() > 0,
            fov: camera.fov,
            rotation: camera.quaternion.clone(),
            projection: new Matrix4().multiplyMatrices(
              camera.projectionMatrix,
              camera.matrixWorldInverse,
            ),
          }
          const prev = renderer.properties.has(buffer) ? previous[i] : undefined
          const decision = historyDecision(prev, stamp)
          if (decision.duplicate) {
            output.value = maps[i]?.texture ?? buffer.texture
            return
          }
          bindHistory(history, prev, stamp, decision, buffer.texture, weather, x, end)
          historyStatus[i] = decision.reason
          historyUsed[i] = decision.weight > 0
          // Never sample an attached texture. Retain exactly one previous
          // result and write the new resolved pixel during the volume pass.
          if (decision.weight > 0) {
            spares[i] = buffer
            buffer = targets[i] = spare
          }
          previous[i] = stamp
        } else {
          forget(i, map !== 0)
          historyStatus[i] = temporal
            ? 'Independent'
            : method === 'reference'
              ? 'Dense'
              : 'Transmission'
        }
        if (!map && maps[i]) {
          maps[i]?.dispose()
          maps[i] = undefined
        }
      }
      buffer.scissorTest = true
      buffer.scissor.set(x, 0, end - x, h)
      u.transmissionOnly.value = method === 'transmission'
      u.storeLinear.value = u.filterModes.value.getComponent(i) === 1
      u.samples.value = config.steps
      u.shadows.value = config.shadows
      u.lightGroup.value = config.group
      u.filterRadius.value.setComponent(
        i,
        choice ? spatialRadius(choice, Math.max(w, h), config.radius) : config.radius,
      )
      try {
        bindTarget(renderer, buffer)
      } catch (error) {
        if (
          studyMode !== 'production' ||
          !(error instanceof GraphicsError) ||
          error.issue !== 'allocation'
        )
          throw error
        renderer.setRenderTarget(null)
        free(i)
        // Drain allocation errors before staging a fallback draw. A lost
        // context or unrelated WebGL error still belongs to the sky owner.
        try {
          validateUpload(renderer.getContext())
        } catch (cause) {
          if (!(cause instanceof GraphicsError) || cause.issue !== 'allocation') throw cause
        }
        throw new CloudBufferError(error)
      }
      renderer.render(march.scene, camera)
      output.value = buffer.texture
      if (lowFilter && prefilter) {
        filtered ??= allocate()
        filtered.setSize(w, h)
        uniforms.unfiltered.value = buffer.texture
        bindTarget(renderer, filtered)
        renderer.render(prefilter.scene, camera)
        output.value = filtered.texture
      }
      if (map) {
        // A diagnostic is a second draw with identical input. Never write
        // false colors to either frame used for reprojection.
        const overlay = (maps[i] ??= new WebGLRenderTarget(w, h, {
          depthBuffer: false,
          format: RedFormat,
          type: UnsignedByteType,
        }))
        overlay.setSize(w, h)
        overlay.scissorTest = true
        overlay.scissor.copy(buffer.scissor)
        u.temporalMap.value = map
        try {
          bindTarget(renderer, overlay)
          renderer.render(march.scene, camera)
          output.value = overlay.texture
        } finally {
          u.temporalMap.value = 0
        }
      }
    }
    const needsGrid =
      study &&
      shadow &&
      frame.low.enabled &&
      (solar.y > -0.06 || (light.moonRadius.value > 0 && light.moon.value.y > 0)) &&
      treatments?.some(
        (t, i) => lightIds[t.light] >= 2 && [1, 2].includes(u.modes.value.getComponent(i)),
      )
    if (!needsGrid) grid.release()
    // Repeated timing draws must include the complete rebuild. The field
    // depends only on the sky, never on the divider, zoom or camera.
    function prepareGrid() {
      if (!needsGrid || !shadow) return
      const key = JSON.stringify([utcMs, weather, solar, light.moon.value, light.moonRadius.value])
      grid.prepare(key, !!study?.forceRebuild, () => {
        shadow.select(weather)
        renderer.render(shadow.scene, camera)
      })
    }
    const run = view.measure ?? ((_pass: CloudPass, draw: () => void) => draw())
    try {
      run('sky', () => {
        bindTarget(renderer, original)
        renderer.render(sky, camera)
      })
      if (needsGrid && view.measure && study.forceRebuild) run('field', prepareGrid)
      run('volume', () => {
        prepareGrid()
        u.gridActive.value = !!grid.uniforms.shadowGrid.value
        side(0, left, 0, u.divider.value)
        if (other && view.rightWeather) {
          data.load(other)
          march.select(view.rightWeather)
        }
        side(1, right ?? 'clear', u.divider.value, 1)
      })
    } finally {
      renderer.setRenderTarget(null)
    }
    // A model comparison also changes sharp-beam attenuation, foreground
    // air and ground lighting. Rebind the full field on both sides of the
    // cut. The scissor is in logical pixels, the shader uses buffer pixels.
    if (!other || !view.rightWeather) {
      run('composite', () => renderer.render(combine.scene, camera))
      return
    }
    const old = renderer.getScissor(new Vector4())
    const wasEnabled = renderer.getScissorTest()
    const dpr = renderer.getPixelRatio()
    try {
      renderer.setScissorTest(true)
      renderer.setScissor(0, 0, cut / dpr, size.y / dpr)
      data.load(frame)
      renderer.render(combine.scene, camera)
      renderer.setScissor(cut / dpr, 0, (size.x - cut) / dpr, size.y / dpr)
      data.load(other)
      combine.select(view.rightWeather)
      u.groundShade.value = shade(other)
      renderer.render(combine.scene, camera)
    } finally {
      renderer.setScissor(old)
      renderer.setScissorTest(wasEnabled)
    }
  }
  return {
    render,
    fieldUniforms: data.uniforms,
    prepareMovingSources(w: Weather, utc: number) {
      data.load(cloudFrame(w, utc))
    },
    routeSources(sources: Scene, separate: boolean) {
      const target = separate ? combine.scene : sky
      if (sources.parent !== target) target.add(sources)
    },
    get stats() {
      const atlas = grid.stats
      const active = targets.filter((t) => t !== undefined)
      const diffuseBytes = active.reduce(
        (sum, t) => sum + t.width * t.height * (t.texture.type === HalfFloatType ? 8 : 4),
        0,
      )
      const prefilterBytes = filtered ? filtered.width * filtered.height * (floating ? 8 : 4) : 0
      const skyBytes = allocated ? original.width * original.height * 4 : 0
      const historyBytes = spares.reduce(
        (n, b) => n + (b ? b.width * b.height * (b.texture.type === HalfFloatType ? 8 : 4) : 0),
        0,
      )
      const mapBytes = maps.reduce((n, b) => n + (b ? b.width * b.height : 0), 0)
      const densityBytes = allocated ? 2 * (mapSize ** 2 * 4 + noiseSize ** 3) : 0
      return {
        ...atlas,
        dimensions: active.map((t) => [t.width, t.height] as const),
        prefilterBytes,
        historyBytes,
        mapBytes,
        historyStatus: historyStatus.slice(0, active.length),
        historyUsed: historyUsed.slice(0, active.length),
        boundsBytes: bounds.bytes,
        noiseBytes: spatial.bytes,
        widths: active.map((t) => Math.max(t.width, t.height)),
        floatSupported,
        floating,
        diffuseFormat: !active.length
          ? 'Off'
          : active[0]!.texture.type === HalfFloatType
            ? 'RGBA16F'
            : 'RGBA8',
        diffuseBytes,
        skyBytes,
        densityBytes,
        targets: active.length,
        bytes:
          prefilterBytes +
          historyBytes +
          mapBytes +
          spatial.bytes +
          bounds.bytes +
          atlas.atlasBytes +
          diffuseBytes +
          skyBytes +
          densityBytes,
      }
    },
    dispose() {
      release()
      prefilter?.dispose()
      shadow?.dispose()
      march.dispose()
      combine.dispose()
      plane.dispose()
    },
  }
}
export { bindField, field as cloudShader }
