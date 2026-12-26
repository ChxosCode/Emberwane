import { Mesh, ShaderMaterial } from 'three'
import { current, withRightCandidate } from './bridge'
import { createWeather } from './render'
import { createStudyWeather } from './phaseC'
import { interactionStudy, isOriginal } from './weather'

// Use one sky, one observer and the two original compositors. They install
// different terrain programs, but borrow the same live landscape uniforms.
export function createArtRenderer(...args: Parameters<typeof createStudyWeather>) {
  const [renderer, camera, scene, terrain, light, sky] = args
  const material = new ShaderMaterial({
    uniforms: { ...terrain.material.uniforms },
    vertexShader: terrain.material.vertexShader,
    fragmentShader: terrain.material.fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const foreground = new Mesh(terrain.geometry, material)
  foreground.frustumCulled = false
  foreground.renderOrder = terrain.renderOrder
  const reference = interactionStudy
    ? null
    : createWeather(renderer, camera, scene, foreground, light)
  const modern = createStudyWeather(...args)

  function draw(...values: Parameters<typeof modern.draw>) {
    if (reference && isOriginal(current!.settings)) {
      terrain.removeFromParent()
      reference.draw(values[0], values[1], values[2])
    } else {
      foreground.removeFromParent()
      modern.draw(...values)
    }
  }

  function wrap<T extends unknown[]>(render: (...values: T) => void) {
    return (...values: T) => {
      const paint = () => {
        if (!isOriginal(current!.settings)) return render(...values)
        // Phase A uses the original sky under its own dome. Park the Phase B
        // response without reallocating its lookup tables when flipping back.
        const { airRange, groundLight } = sky.air.uniforms
        const end = airRange.value.y
        const { x, y, z } = groundLight.value
        try {
          airRange.value.y = 0
          groundLight.value.setScalar(1)
          render(...values)
        } finally {
          airRange.value.y = end
          groundLight.value.set(x, y, z)
        }
      }
      if (current?.settings.artSplit) {
        const copy = document.querySelector<HTMLCanvasElement>('[data-art-frame]')
        const canvas = renderer.domElement
        if (copy) {
          // Capture the completed frame before WebGL discards its drawing
          // buffer. Only the divider's CSS clip changes while it is dragged.
          withRightCandidate(paint)
          if (copy.width !== canvas.width) copy.width = canvas.width
          if (copy.height !== canvas.height) copy.height = canvas.height
          const ctx = copy.getContext('2d', { alpha: false })
          if (!ctx) throw Error('Comparison frame unavailable')
          ctx.drawImage(canvas, 0, 0)
        }
      }
      paint()
    }
  }
  return {
    interact: modern.interact,
    motionUniforms: modern.motionUniforms,
    prepareAir: modern.prepareAir,
    prepareSources: modern.prepareSources,
    draw,
    wrap,
    dispose() {
      foreground.removeFromParent()
      material.dispose()
      reference?.dispose()
      modern.dispose()
    },
  }
}
