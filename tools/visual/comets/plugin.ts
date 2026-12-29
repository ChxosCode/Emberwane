import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// A cloudy Integrated pixel gets its comet here, after sky reconstruction
// but before stellar sources and terrain. The same shader supplies the clear
// path. Preserve even the cloud shader's open-ray early returns.
const compositeTail = `
void main(){
  vec3 d=normalize(ray);
  float angularPixel=max(length(dFdx(d)),length(dFdy(d)));
  compositeWeather();
  float method=cometSplit>=0. && gl_FragCoord.x>=cometSplit*cometWidth ? cometMethods.y : cometMethods.x;
  if(method>7.5)gl_FragColor.rgb=integratedLight(gl_FragColor.rgb,d,angularPixel,cometCloudT);
}`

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
          '    sky.setOrientation(snapshot)',
          '    sky.comet.setAir(environment?.air ?? null)\n    sky.setOrientation(snapshot)',
        )
        code = inject(code, '      settings.planets,', '      settings.planets, playing,')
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
      if (id.endsWith('/src/renderer/clouds/productionLayer.ts')) {
        bound.add('weather')
        return inject(
          source,
          '    uniforms: lighting.uniforms,',
          '    uniforms: { ...lighting.uniforms, ...sky.comet.uniforms },\n    cometShader:sky.comet.cloudShader,',
        )
      }
      if (id.endsWith('/src/renderer/clouds/index.ts')) {
        bound.add('composite')
        let code = inject(
          source,
          '    shader: string',
          '    shader: string\n    cometShader?: string',
        )
        return inject(
          code,
          '      composite,',
          `      interaction?.cometShader ?? '', composite, ${JSON.stringify(compositeTail)},`,
        )
      }
      if (id.endsWith('/src/renderer/clouds/composite.frag.glsl?raw')) {
        bound.add('beam')
        const code = inject(
          source,
          'void main(){',
          'float cometCloudT=1.; void compositeWeather(){',
        )
        return inject(code, 'if(mode==3){', 'cometCloudT=layer.a; if(mode==3){')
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
      code = inject(code, '    air,\n    render,', '    air, comet,\n    render,')
      code = inject(
        code,
        '      showPlanets: boolean,',
        '      showPlanets: boolean, playing=false,',
      )
      code = inject(
        code,
        'const next = motion.nextSnapshot',
        'comet.sample(utcMs,playing,focalLengthPx)\n      const next = motion.nextSnapshot',
      )
      code = inject(
        code,
        '    if (dirty || separated !== active || flash || wasExposed) {',
        '    if (comet.update(camera,separateStars,dirty)) dirty=true\n    if (dirty || separated !== active || flash || wasExposed) {\n      cometPerformance.diffuse++',
      )
      code = inject(code, 'air.dispose()', 'comet.dispose()\n      air.dispose()')
      return (
        "import {createCometStudy} from '../../tools/visual/comets/light'\nimport {cometPerformance} from '../../tools/visual/comets/renderPolicy'\n" +
        code
      )
    },
    buildEnd(error) {
      if (!error && bound.size !== 7) throw Error('Missing comet study integration')
    },
  }
}
