import {
  DataTexture,
  Data3DTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RedFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
  type Texture,
} from 'three'
import { bindTarget } from '../../../src/renderer/graphics'
import type { Illumination } from '../../../src/renderer/illumination'
import panorama from '../../../src/renderer/shaders/panorama.vert.glsl?raw'
import illumination from '../../../src/renderer/shaders/illumination.glsl?raw'
import atmosphere from '../../../src/renderer/shaders/atmosphere.glsl?raw'
import air from './air.glsl?raw'
import dome from './dome.frag.glsl?raw'
import cloud from './cloud.frag.glsl?raw'
import combine from './composite.frag.glsl?raw'
import type { clearLight } from '../../../src/renderer/clearSky'
import { airProfile } from '../../../src/simulation/optics/profile'
import { installProbe } from './probe'
import { current } from './bridge'
import { airWidth, airHeight, airColumns, billows, weatherMap, mapSize, noiseSize } from './fields'
import { motion, seedOffset, type Method, type Layer } from './weather'

function repeat(texture: Texture) {
  texture.minFilter = texture.magFilter = LinearFilter
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.needsUpdate = true
}
function textures() {
  const weather = new DataTexture(weatherMap(), mapSize, mapSize)
  const billow = new Data3DTexture(billows(), noiseSize, noiseSize, noiseSize)
  billow.format = RedFormat
  billow.wrapR = RepeatWrapping
  repeat(billow)
  repeat(weather)
  const columns = new DataTexture(
    Uint16Array.from(airColumns(), (v) => DataUtils.toHalfFloat(v)),
    airWidth,
    airHeight,
    RGBAFormat,
    HalfFloatType,
  )
  columns.minFilter = columns.magFilter = LinearFilter
  columns.needsUpdate = true
  return { weather, billow, columns }
}
const target = (w = 1, h = 1) => new WebGLRenderTarget(w, h, { depthBuffer: false })
const limits = { light: 420, standard: 768, fine: 1280 }
const technique = { off: 0, A: 1, B: 2, C: 3 }
function setLayer(deck: Vector4, wind: Vector4, l: Layer, seconds: number) {
  deck.set(l.amount * 0.01, l.depth, l.base, l.extent)
  const { offset, shape } = motion(l, seconds)
  wind.set(offset.x, offset.z, l.scale, shape)
}
export function createWeather(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  sky: Scene,
  terrain: Mesh<PlaneGeometry, ShaderMaterial>,
  light: Illumination,
) {
  const detach = installProbe(renderer, camera)
  const maps = textures()
  const original = target(),
    airTable = target(320, 112),
    left = target(),
    right = target()
  const plane = new PlaneGeometry(2, 2)
  const uniforms = {
    ...light,
    weather: { value: maps.weather },
    billow: { value: maps.billow },
    columns: { value: maps.columns },
    salt: { value: new Vector2() },
    lowDeck: { value: new Vector4() },
    lowWind: { value: new Vector4() },
    highDeck: { value: new Vector4() },
    highWind: { value: new Vector4() },
    clearing: { value: new Vector4() },
    gapSlope: { value: new Vector2() },
    hazeAmount: { value: 1 },
    technique: { value: 1 },
    urban: { value: 0 },
    tableSize: { value: new Vector2(airTable.width, airTable.height) },
    original: { value: original.texture },
    layerLeft: { value: left.texture },
    layerRight: { value: right.texture },
    dome: { value: airTable.texture },
    imageSize: { value: new Vector2() },
    divider: { value: 1 },
    leftOriginal: { value: false },
    rightOriginal: { value: false },
    showAir: { value: true },
    hasCloud: { value: true },
    groundShade: { value: 1 },
  }
  const resources: ShaderMaterial[] = []
  function pass(source: string) {
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: panorama,
      fragmentShader: source,
      depthTest: false,
      depthWrite: false,
    })
    resources.push(material)
    const scene = new Scene()
    const quad = new Mesh(plane, material)
    quad.frustumCulled = false
    scene.add(quad)
    return scene
  }
  const airPass = pass(air + '\n' + dome)
  const weatherPass = pass([illumination, air, cloud].join('\n'))
  const composite = pass([illumination, atmosphere, combine].join('\n'))
  // The ground has no depth map. Use a broad incident-light response,
  // preserving silhouettes and the native direct fireball contribution.
  const base = 'if (terrain.a > 0.0 &&'
  if (!terrain.material.fragmentShader.includes(base)) throw Error('Missing terrain integration')
  Object.assign(terrain.material.uniforms, {
    divider: uniforms.divider,
    leftOriginal: uniforms.leftOriginal,
    rightOriginal: uniforms.rightOriginal,
    imageSize: uniforms.imageSize,
    groundShade: uniforms.groundShade,
  })
  terrain.material.fragmentShader =
    `uniform float divider,groundShade;
    uniform vec2 imageSize;
    uniform bool leftOriginal,rightOriginal;
    ` +
    terrain.material.fragmentShader.replace(
      base,
      `
      if (!(gl_FragCoord.x < divider * imageSize.x ? leftOriginal : rightOriginal))
        base *= groundShade;
      ` + base,
    )
  composite.add(terrain)
  let lastSunY = -1
  let lastHaze = -1
  function deck(method: Method, buffer: WebGLRenderTarget, start: number, end: number) {
    if (method === 'off' || !uniforms.hasCloud.value) return
    uniforms.technique.value = technique[method]
    // A two-texel overlap on each side keeps bilinear filtering independent
    // of the divider. No second copy of the sky, camera or meteor history.
    const x = Math.max(0, Math.floor(start * buffer.width) - 2)
    buffer.scissorTest = true
    buffer.scissor.set(
      x,
      0,
      Math.min(buffer.width, Math.ceil(end * buffer.width) + 2) - x,
      buffer.height,
    )
    bindTarget(renderer, buffer)
    renderer.render(weatherPass, camera)
  }
  // In the clear comparison, Phase B draws in the regular sky material.
  // Only Phase A uses the archived display composite.
  function prepareAir(
    air: ReturnType<typeof clearLight>,
    ...args: Parameters<ReturnType<typeof clearLight>['prepare']>
  ) {
    const s = current?.settings
    if (!s?.airMode) return air.prepare(...args)
    const left = s.method === 'B',
      right = s.split && s.other === 'B'
    const cut = renderer.domElement.width * s.divide * 0.01
    air.prepare(
      renderer,
      camera,
      left || right ? airProfile(0.2, current!.elevationM, s.air) : null,
      args[3],
      args[4],
      left ? 0 : cut,
      left && s.split ? cut : 1e7,
    )
  }
  function draw(utcMs: number, resolution: Vector2, city: number) {
    if (!current) throw Error('Weather unavailable')
    const { settings: s, startUtcMs } = current
    const elapsed = (utcMs - startUtcMs) * 0.001
    const { low, high, quality, gap } = s
    const scale = Math.min(1, limits[quality] / Math.max(resolution.x, resolution.y))
    const w = Math.max(1, Math.round(resolution.x * scale)),
      h = Math.max(1, Math.round(resolution.y * scale))
    // Keep the standalone Off path identical to the original draw, including
    // its frame cost. A split with Off must still share a single sky texture.
    if (!s.split && (s.method === 'off' || (s.airMode && s.method === 'B'))) {
      uniforms.leftOriginal.value = uniforms.rightOriginal.value = true
      if (terrain.parent !== sky) sky.add(terrain)
      renderer.render(sky, camera)
      return
    }
    if (terrain.parent !== composite) composite.add(terrain)
    original.setSize(resolution.x, resolution.y)
    left.setSize(w, h)
    if (s.split) right.setSize(w, h)
    uniforms.imageSize.value.copy(resolution)
    uniforms.urban.value = city
    uniforms.divider.value = s.split ? s.divide * 0.01 : 1
    uniforms.leftOriginal.value = s.method === 'off' || (s.airMode && s.method === 'B')
    uniforms.rightOriginal.value = s.other === 'off' || (s.airMode && s.other === 'B')
    uniforms.showAir.value =
      !uniforms.leftOriginal.value || (s.split && !uniforms.rightOriginal.value)
    uniforms.hasCloud.value = !s.airMode && low.amount * low.depth + high.amount * high.depth > 0
    uniforms.hazeAmount.value = s.airMode ? 1 : s.aerosol
    uniforms.salt.value.set(...seedOffset(s.seed))
    if (gap) {
      uniforms.clearing.value.set(
        gap.center.x,
        gap.center.z,
        gap.radius,
        gap.deck === 'low' ? 1 : 2,
      )
      uniforms.gapSlope.value.set(gap.slope.x, gap.slope.z)
    } else uniforms.clearing.value.set(0, 0, 1, 0)
    setLayer(uniforms.lowDeck.value, uniforms.lowWind.value, low, elapsed)
    setLayer(uniforms.highDeck.value, uniforms.highWind.value, high, elapsed)
    const cover =
      1 -
      (1 - low.amount * 0.01 * (1 - Math.exp(-low.depth))) *
        (1 - high.amount * 0.01 * (1 - Math.exp(-high.depth)))
    const day = Math.max(0, Math.min(1, (light.sun.value.y + 0.12) * 5))
    uniforms.groundShade.value = s.airMode
      ? 1
      : 1 - cover * ((0.18 - 0.38 * city) * (1 - day) + 0.32 * day)
    try {
      bindTarget(renderer, original)
      renderer.render(sky, camera)
      if (
        uniforms.showAir.value &&
        light.sun.value.y > -0.19 &&
        (lastSunY !== light.sun.value.y || lastHaze !== s.aerosol)
      ) {
        bindTarget(renderer, airTable)
        renderer.render(airPass, camera)
        lastSunY = light.sun.value.y
        lastHaze = s.aerosol
      }
      deck(s.method, left, 0, uniforms.divider.value)
      if (s.split) deck(s.other, right, uniforms.divider.value, 1)
    } finally {
      renderer.setRenderTarget(null)
    }
    renderer.render(composite, camera)
  }
  return {
    prepareAir,
    draw,
    dispose() {
      detach()
      for (const t of [
        original,
        left,
        right,
        airTable,
        ...Object.values(maps),
        ...resources,
        plane,
      ])
        t.dispose()
    },
  }
}
