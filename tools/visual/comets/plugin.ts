import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// Production owns the sky and cloud integration. The study supplies the
// alternative light sources, comparison clocks and measurement counters.
export function cometStudy(): Plugin {
  const bound = new Set<string>()
  return {
    name: 'emberwane-comet-study',
    enforce: 'pre',
    apply: 'build',
    transform(source, id) {
      if (id.endsWith('/src/observer/useObserver.ts')) {
        bound.add('time')
        let live = inject(
          observeStudy(source),
          '    if (skyTime) sampleMap(time)',
          `    const transportTime = time
    if(skyTime){
      const display = beginFrame(skyTime.utc(time))
      if(display !== skyTime.utc(time)) time=(display-skyTime.utc(0))/1000
      sampleMap(time)
    }`,
        )
        live = inject(live, 'presented(skyTime.utc(time))', 'presented(skyTime.utc(transportTime))')
        live = inject(live, '    return time\n  }', '    return transportTime\n  }')
        live = inject(
          live,
          '    if (dirty) {\n      const preview = relationship.active',
          '    if (skyTime && followHead(view, skyTime.utc(time))) dirty = true\n    if (dirty) {\n      const preview = relationship.active',
        )
        return "import { beginFrame, followHead } from '../../tools/visual/comets/bridge'\n" + live
      }
      if (id.endsWith('/src/renderer/renderer.ts')) {
        bound.add('diagnostics')
        let code = inject(
          source,
          'renderer.debug.onShaderError = () => {',
          `renderer.debug.onShaderError = (gl, program, vs, fs) => {
        console.error('Comet study shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
        )
        code = inject(
          code,
          '      return\n    }\n    sky.render(renderer, camera, backdrop, perception)',
          '      sky.comet.submitted()\n      return\n    }\n    sky.render(renderer, camera, backdrop, perception)',
        )
        return inject(
          code,
          '    renderer.render(scene, camera)\n    if (shaderFailed)',
          '    renderer.render(scene, camera)\n    sky.comet.submitted()\n    if (shaderFailed)',
        )
      }
      if (!id.endsWith('/src/renderer/sky.ts')) return
      bound.add('sky')
      let code = inject(
        source,
        "import { createCometLayer } from './comets'",
        "import {createCometLayer} from '../../tools/visual/comets/light'",
      )
      code = inject(
        code,
        'drawingSize.set(backdrop.width, backdrop.height)',
        'drawingSize.set(backdrop.width, backdrop.height)\n      comet.uniforms.cometWidth.value = backdrop.width',
      )
      code = inject(
        code,
        '    if (dirty || separated !== active || flash || wasExposed) {',
        '    if (dirty || separated !== active || flash || wasExposed) {\n      cometPerformance.diffuse++',
      )
      return "import {cometPerformance} from '../../tools/visual/comets/renderPolicy'\n" + code
    },
    buildEnd(error) {
      if (!error && bound.size !== 3) throw Error('Missing comet study integration')
    },
  }
}
