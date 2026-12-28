import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// Only the dedicated build places extended light in the diffuse background.
// The normal Moon, stars, Evolved cloud composite and terrain follow it.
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
        return inject(
          source,
          'renderer.debug.onShaderError = () => {',
          `renderer.debug.onShaderError = (gl, program, vs, fs) => {
        console.error('Comet study shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
        )
      }
      if (id.endsWith('/src/renderer/shaders/sky.frag.glsl?raw')) {
        bound.add('background')
        const call = 'return lunarDisk(color, d, pixel, day, light.r);'
        // Vite has loaded the raw GLSL as a module at this point.
        return inject(source, call, 'color = cometLight(color, d, pixel, light.r, loss); ' + call)
      }
      if (!id.endsWith('/src/renderer/sky.ts')) return
      bound.add('sky')
      let code = inject(
        source,
        'const air = clearLight()',
        'const air = clearLight()\n  const comet = createCometStudy()',
      )
      code = inject(code, '...air.uniforms,', '...air.uniforms, ...comet.uniforms,')
      code = inject(code, 'lunar, skyFragment]', 'lunar, comet.shader, skyFragment]')
      code = inject(
        code,
        'drawingSize.set(backdrop.width, backdrop.height)',
        'drawingSize.set(backdrop.width, backdrop.height)\n      comet.uniforms.cometWidth.value = backdrop.width',
      )
      code = inject(
        code,
        'const next = motion.nextSnapshot',
        'comet.update(utcMs)\n      dirty = true\n      const next = motion.nextSnapshot',
      )
      code = inject(code, 'air.dispose()', 'comet.dispose()\n      air.dispose()')
      return "import {createCometStudy} from '../../tools/visual/comets/light'\n" + code
    },
    buildEnd(error) {
      if (!error && bound.size !== 4) throw Error('Missing comet study integration')
    },
  }
}
