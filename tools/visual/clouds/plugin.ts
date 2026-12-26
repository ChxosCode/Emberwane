import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// Insert one isolated pass between the complete celestial frame and its
// foreground. Nothing in the application imports the viewer or its shaders.
export function clouds(): Plugin {
  const bound = new Set<string>()
  return {
    name: 'emberwane-cloud-comparison',
    enforce: 'pre',
    apply: 'build',
    transform(source, id) {
      if (id.endsWith('/src/observer/useObserver.ts')) {
        bound.add('observer')
        // Begin before setView and setSceneTime so that live GPU queries
        // include atmospheric preparation as well as the final sky.
        const sample = 'if (skyTime) sampleMap(time)'
        const code = inject(
          observeStudy(source),
          sample,
          'if (reconstructionStudy && window.reconstructionTrace?.begin(skyTime?.utc(time))) dirty = true\n    ' +
            sample,
        )
        return "import {reconstructionStudy} from '../../tools/visual/clouds/weather'\n" + code
      }
      if (id.endsWith('/src/renderer/sky.ts')) {
        bound.add('backdrop')
        // During a flash the ordinary renderer bakes stars into the cached
        // backdrop. Keep them out of the diffuse capture on the direct path.
        const code = inject(
          source,
          'preview?: PerceptionPreview | null,',
          'preview?: PerceptionPreview | null, separateStars=false,',
        )
        const backdrop = inject(
          code,
          'if (dirty || separated',
          'if (current?.settings.artSplit || dirty || separated',
        )
        return (
          "import { current } from '../../tools/visual/clouds/bridge'\n" +
          inject(
            backdrop,
            'const flash = mapMode.value',
            'const flash = !separateStars && mapMode.value',
          )
        )
      }
      if (!id.endsWith('/src/renderer/renderer.ts')) return
      bound.add('sky')
      let code = inject(
        source,
        'scene.add(terrain)',
        `
       const weather = artStudy ? createArtRenderer(renderer,camera,scene,terrain,illumination.uniforms,sky,directSources) : phaseC
         ? createStudyWeather(renderer,camera,scene,terrain,illumination.uniforms,sky,directSources)
         : createWeather(renderer,camera,scene,terrain,illumination.uniforms)
       resources.push(weather)`,
      )
      code = inject(
        code,
        'scene.add(flash, sky.points, sky.planets)',
        `
        const directSources=directStudy?new Scene():scene
        scene.add(flash)
        directSources.add(sky.points,sky.planets)`,
      )
      code = inject(
        code,
        'const flights = flightLayer(\n    renderer,\n    scene,',
        'const flights = flightLayer(renderer,directSources,',
      )
      code = inject(
        code,
        'sky.render(renderer, camera, backdrop, perception)',
        `
        const separate = directStudy && weather.prepareSources(stellarTime,frame,train)
        if (separate) {
          frame=separate.frame
          train=separate.train
        }
        sky.render(renderer,camera,backdrop,perception,!!separate?.active)`,
      )
      code = inject(
        code,
        '    render,\n    project,',
        '    render: artStudy ? weather.wrap(render) : render,\n    project,',
      )
      code = inject(code, 'sky.air.prepare(', 'weather.prepareAir(sky.air,')
      code = inject(
        code,
        'renderer.render(scene, camera)',
        `weather.draw(stellarTime,resolution,artificialLight.value,!!aurora)
         if (reconstructionStudy) window.reconstructionTrace?.end(stellarTime,frame?.flights)`,
      )
      code = inject(
        code,
        'renderer.debug.onShaderError = () => {',
        `renderer.debug.onShaderError = (gl,program,vs,fs) => {
       console.error('Cloud shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
      )
      return (
        `import {createWeather} from '../../tools/visual/clouds/render'
import {createStudyWeather} from '../../tools/visual/clouds/phaseC'
import {createArtRenderer} from '../../tools/visual/clouds/artRenderer'
import {artStudy,phaseC,reconstructionStudy,directStudy} from '../../tools/visual/clouds/weather'
` + code
      )
    },
    buildEnd(error) {
      if (!error && bound.size !== 3) throw Error('Cloud study integration unavailable')
    },
  }
}
