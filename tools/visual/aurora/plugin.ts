import type { Plugin } from 'vite'

// Limit study hooks to the separate review build. Refuse an ambiguous match
// when the observer changes rather than quietly measuring a different frame.
function inject(code: string, match: string, next: string) {
  if (!code.includes(match) || code.indexOf(match) !== code.lastIndexOf(match))
    throw Error('Unexpected study integration point: ' + match)
  return code.replace(match, () => next)
}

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
          const originalFlash = flash.material
          const curtains = createCurtains(renderer, camera, originalFlash)
          resources.push(curtains)`,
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
          `const auroraActive = curtains.draw(stellarTime, resolution, mapMode.value)
          flash.material = auroraActive ? curtains.composite : originalFlash
          flash.visible = flash.visible || auroraActive
          ` + draw,
        )
        return `import {createCurtains} from '../../tools/visual/aurora/render'\n` + code
      }
      if (!id.endsWith('/src/observer/useObserver.ts')) return
      bound.add('observer')
      const draw = 'let time = clock.seconds(now)'
      const sample =
        'renderer.setSceneTime(skyTime.utc(time), rate.value, stars, scenery.grassMotion)'
      let code = inject(
        source,
        'const clock = new Playback(performance.now())',
        `const clock = new Playback(performance.now())
        let studyStop: number | null = null`,
      )
      code = inject(
        code,
        draw,
        draw +
          `
        if (studyStop !== null && skyTime && skyTime.utc(time) >= studyStop) {
          time = skyTime.seek(studyStop, now)
          studyStop = null
          clock.setTransport(false, rate.value, now)
          playing.value = false
        }`,
      )
      code = inject(code, sample, sample + '\n      presented(skyTime.utc(time))')
      code = inject(
        code,
        'return {\n    nav,',
        `return {
        invalidateStudy: invalidateView,
        holdStudyAt(utcMs:number|null){ studyStop = utcMs },
        nav,`,
      )
      return `import {presented} from '../../tools/visual/aurora/bridge'\n` + code
    },
    buildEnd(error) {
      if (!error && bound.size !== 2) throw Error('Missing aurora study integration')
    },
  }
}
