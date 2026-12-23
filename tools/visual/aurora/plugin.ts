import type { Plugin } from 'vite'

import { inject, observeStudy } from '../studyPlugin.ts'
export function auroraStudy(): Plugin {
  const bound = new Set<string>()
  return {
    name: 'emberwane-aurora-study',
    enforce: 'pre',
    apply: 'build',
    transform(source, id) {
      if (id.endsWith('/src/renderer/renderer.ts')) {
        bound.add('sky')
        const mesh = 'resources.push(flash.material)'
        const draw = 'sky.render(renderer, camera, backdrop, perception)'
        let code = inject(
          source,
          mesh,
          mesh +
            `
          const reference = createCurtains(renderer, camera, flash.material)
          resources.push(reference)
          window.auroraStats = () => ({
            calls: reference.stats().calls,
            bytes: curtains?.bytes ?? (configuration.settings.method === 'off' ? 0 : reference.stats().bytes),
          })`,
        )
        code = inject(
          code,
          'renderer.debug.onShaderError = () => {',
          `renderer.debug.onShaderError = (gl, program, vs, fs) => {
          console.error('Study shader error',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
        )
        code = inject(
          code,
          draw,
          `if (reference.draw(stellarTime, resolution, mapMode.value)) {
            flash.material = reference.composite
            flash.visible = true
          }
          ` + draw,
        )
        return (
          `import {configuration} from '../../tools/visual/aurora/bridge'
          import {createCurtains} from '../../tools/visual/aurora/render'\n` + code
        )
      }
      if (!id.endsWith('/src/observer/useObserver.ts')) return
      bound.add('observer')
      const clock = 'const clock = new Playback(performance.now())'
      const code = inject(
        observeStudy(source),
        clock,
        clock + '\n        aurora.value = studyAurora()',
      )
      return "import {studyAurora} from '../../tools/visual/aurora/bridge'\n" + code
    },
    buildEnd(error) {
      if (!error && bound.size !== 2) throw Error('Missing aurora study integration')
    },
  }
}
