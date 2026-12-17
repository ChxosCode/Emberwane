// Loaded only by the Playwright fixture through Vite. The same physical
// instant supplies both the luminous head and the developing train.
import {
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector2,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { observeAt } from '../src/astronomy/observation'
import { useAppearance } from '../src/observer/useAppearance'
import { flightLayer } from '../src/renderer/flights'
import { createIllumination } from '../src/renderer/illumination'
import { createArrivals, entryRegion } from '../src/simulation/arrivals'
import { compileComposition, compositionProfiles } from '../src/simulation/composition'
import { flightObserver } from '../src/simulation/flights/observer'
import {
  motionSolution,
  numericalSolution,
  solveMotion,
  solveTrace,
} from '../src/simulation/solutions'
import { compileTrain, defaultTrain, sampleTrain } from '../src/simulation/trains'
import { environment } from '../src/simulation/visibility/environment'

export function mixedOptics(enhanced: boolean) {
  const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
  const start = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
  const entry = createArrivals(837294).between(start, start + 1, entryRegion(site, 150))[0]!
  const observer = flightObserver(site)
  const flight = numericalSolution(solveTrace(entry, 'thermal'))
  const backgroundMotion = motionSolution(solveMotion(entry, 'thermal', 'reference', 0))
  const utcMs = flight.peakMs
  const record = compileTrain(compileComposition(flight, compositionProfiles.ci))
  const train = sampleTrain(record, utcMs, defaultTrain, observer, 0.2)
  const camera = new PerspectiveCamera(15, 1)
  const { x, y, z } = observer.direction(flight.sampleMotion(utcMs)!.position).enu
  camera.lookAt(x, z, -y)
  const scene = new Scene()
  const pixels = new Vector2(256, 256)
  const renderer = new WebGLRenderer()
  renderer.setSize(pixels.x, pixels.y)
  const gl = renderer.getContext()
  const light = createIllumination()
  light.setEnvironment(environment(observeAt({ site, epochUtcMs: utcMs }, 0)))
  const plane = new PlaneGeometry(2, 2)
  const layer = flightLayer(renderer, scene, plane, pixels, { value: 1 }, light.uniforms)
  const ui = useAppearance()

  // Capture the linear sums before the nonlinear compositor combines them.
  // Identify targets by isolated draws, independent of their order in a mix.
  const draws = new Map<WebGLRenderTarget, Uint8Array>()
  const render = renderer.render.bind(renderer)
  renderer.render = (objects, view) => {
    render(objects, view)
    const target = renderer.getRenderTarget()
    if (!target) return
    const data = new Float32Array(4 * target.width * target.height)
    gl.readPixels(0, 0, target.width, target.height, gl.RGBA, gl.FLOAT, data)
    if (gl.getError() !== gl.NO_ERROR || !data.some((n) => n > 0))
      throw Error('Missing linear light in the test frame')
    draws.set(target, new Uint8Array(data.buffer))
  }
  function draw(mode: 'train' | 'head' | 'mixed' | 'background') {
    draws.clear()
    const selected = mode === 'train' || mode === 'background' ? null : flight
    const flights = mode === 'background' ? [backgroundMotion] : []
    const frame = { observer, utcMs, selected, flights, enhanced, appearance: ui.appearance.value }
    layer.update(camera, frame, 0.2, mode === 'head' ? null : train)
    renderer.render(scene, camera)
    if (draws.size !== (mode === 'mixed' || mode === 'background' ? 2 : 1))
      throw Error('Unexpected light target count')
    return new Map(draws)
  }
  try {
    const [head] = draw('head').entries()
    const [trainOnly] = draw('train').entries()
    function compare(mode: 'mixed' | 'background' = 'mixed') {
      const mixed = draw(mode)
      function matches([target, isolated]: [WebGLRenderTarget, Uint8Array]) {
        const result = mixed.get(target)
        return isolated.length === result?.length && isolated.every((v, i) => v === result[i])
      }
      return { headMatches: matches(head!), trainMatches: matches(trainOnly!) }
    }
    const selected = compare()
    const background = compare('background')
    ui.editAppearance({ glare: 0.035 })
    const historical = compare()
    ui.editAppearance({ glare: 0.01 })
    const explicit = compare()
    ui.editAppearance({ optics: 'reference' })
    const reference = compare()
    ui.editAppearance({ optics: 'refined' })
    const resumed = compare()
    ui.resetAppearance()
    const reset = compare()
    return { selected, background, historical, explicit, reference, resumed, reset }
  } finally {
    layer.dispose()
    plane.dispose()
    light.dispose()
    renderer.dispose()
  }
}
