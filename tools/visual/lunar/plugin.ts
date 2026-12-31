import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'
import { transformLunar } from './shader.ts'
import { environmentScripts, environmentShaders } from './environment.ts'

function camera(source: string) {
  let code = observeStudy(source)
  code = inject(code, "diskPreference.value === 'enhanced'", 'lunarDisplay.enhanced')
  code = inject(
    code,
    '    const updateDisks =',
    '    if (dirty) track(view,displayOptics)\n    const updateDisks =',
  )
  return "import {display as lunarDisplay, track} from '../../tools/visual/lunar/display'\n" + code
}

function renderer(source: string) {
  let code = inject(
    source,
    'resources.push(illumination)',
    `resources.push(illumination)
  const lunarFields={
    eclipseLight:{value:1},eclipseRadii:{value:new Vector2()},
    eclipseAxis:{value:new Vector3()},eclipseOffset:{value:new Vector3()},
    eclipseStyles:{value:new Vector2()},eclipseCutPx:{value:0}
  }
  Object.assign(illumination.uniforms,lunarFields)`,
  )
  code = inject(
    code,
    'moonPhase: illumination.uniforms.moonPhase,',
    `moonPhase: illumination.uniforms.moonPhase,
  eclipseLight:lunarFields.eclipseLight,`,
  )
  code = inject(
    code,
    '    illumination.setEnvironment(environment)',
    `
    const eclipse = environment && !lunarDisplay.reference ? shadowSample(environment.sky.utcMs) : null
    lunarFields.eclipseLight.value = eclipse?.light ?? 1
    if(environment && eclipse && eclipse.phase !== 'clear') {
      const {axis,offset}=shadowFor(environment.sky,eclipse)
      lunarFields.eclipseAxis.value.set(axis.x,axis.y,axis.z)
      lunarFields.eclipseOffset.value.set(offset.x,offset.y,offset.z)
      lunarFields.eclipseRadii.value.set(eclipse.umbraKm,eclipse.penumbraKm)
    } else lunarFields.eclipseRadii.value.set(0,0)
    lunarFields.eclipseStyles.value.set(lunarDisplay.left,lunarDisplay.right)
    lunarFields.eclipseCutPx.value=resolution.x*lunarDisplay.divider
    sky.invalidateDisks()
    illumination.setEnvironment(environment)`,
  )
  code = inject(
    code,
    '      !!activeWeather,\n      playing,\n    )',
    `      !!activeWeather,
      playing,
    )
    // In close-up even a second of drift is visible. Follow the same
    // interpolated center the shader renders, between whole-second poses.
    if (lunarDisplay.follow && camera.fov <= 18 && illumination.uniforms.moonRadius.value > 0) {
      const center = illumination.uniforms.moon.value
      if(center.y > 0){
        camera.rotation.set(Math.asin(Math.min(1,center.y)),-Math.atan2(center.x,-center.z),0,'YXZ')
        camera.updateMatrixWorld()
      }
    }`,
  )
  code = inject(
    code,
    'renderer.debug.onShaderError = () => {',
    `renderer.debug.onShaderError = (gl,program,vs,fs) => {
    console.error('Lunar study shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
  )
  return (
    "import {display as lunarDisplay,shadowSample} from '../../tools/visual/lunar/display'\nimport {shadowFor} from '../../tools/visual/lunar/geometry'\n" +
    code
  )
}

// The graphics and observer hooks are absent from the ordinary Vite build.
// Treat a future upstream rename as a build failure, never a silent fallback.
export function lunarPlugin() {
  const shaders: Record<string, (source: string) => string> = {
    'shaders/lunar.glsl': transformLunar,
    ...environmentShaders,
  }
  const scripts: Record<string, (source: string) => string> = {
    'observer/useObserver.ts': camera,
    'renderer/renderer.ts': renderer,
    ...environmentScripts,
  }
  const bound = new Set<string>()
  return {
    name: 'emberwane-lunar-study',
    apply: 'build',
    enforce: 'pre',
    load(this: void, id) {
      const [path, query] = id.split('?')
      const file = path?.split('/src/renderer/').at(-1)
      if (!path || query !== 'raw' || !file || !Object.hasOwn(shaders, file)) return
      bound.add(file)
      return 'export default ' + JSON.stringify(shaders[file]!(readFileSync(path, 'utf8')))
    },
    transform(this: void, source, id) {
      const file = id.split('/src/').at(-1)
      if (!file || !Object.hasOwn(scripts, file)) return
      bound.add(file)
      return scripts[file]!(source)
    },
    buildEnd(this: void, error) {
      if (error) return
      for (const file of [...Object.keys(shaders), ...Object.keys(scripts)])
        if (!bound.has(file)) throw Error('Missing lunar study input: ' + file)
    },
  } satisfies Plugin
}
