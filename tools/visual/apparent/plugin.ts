import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// Only the study build has these uniforms. Each side sees one clock,
// atmosphere, cloud volume and camera. A wipe never renders a second sky.
const split = `
uniform vec4 studyScale;
uniform float studyCutPx;
vec2 diskFactors(float x) {
  return x < studyCutPx ? studyScale.xy : studyScale.zw;
}
`

// The production shaders own disk masks, lunar surface projection and solar
// compression. Only inject the per-side selection and the original research
// settings, so old comparisons retain the same reference brightness.
function atmosphere(source: string) {
  let code = inject(
    source,
    'vec2 diskFactors() { return diskScale; }',
    'vec2 diskFactors() { return diskFactors(gl_FragCoord.x); }',
  )
  code = inject(
    code,
    'float glareWeight() { return diskGlare; }',
    `float glareWeight() {
      if (reduceSolarGlare) return 0.;
      return gl_FragCoord.x < studyCutPx ? studyGlare.x : studyGlare.y;
    }`,
  )
  code = inject(
    code,
    'float crown = .017 * exp(-32.*max(0.,separation-drawnSun()));',
    'float crown = 0.;',
  )
  code = inject(
    code,
    'float enhancement = glareWeight();',
    `if (reduceSolarGlare) {
    vec3 transmission = redden(lossAt(sun.y));
    vec3 base = color + transmission * halo * smoothstep(-sunRadius,.045,sun.y);
    vec3 excess = max(vec3(0.),base-.58);
    vec3 compressed = base-excess+.32*(1.-exp(-excess/.32));
    return mix(compressed,base,smoothstep(.18,.96,separation)) + 2.*disk*transmission;
  }
  float enhancement = glareWeight();`,
  )
  return split + 'uniform bool reduceSolarGlare;\nuniform vec2 studyGlare;\n' + code
}

function starMask(source: string) {
  const clip = 'vec4 clip = projectionMatrix * modelViewMatrix * vec4(local,1.0);'
  // Mask the point's projected center before optical spreading.
  return (
    split +
    inject(
      inject(source, clip, ''),
      'vec2 factor = diskScale;',
      `${clip}
  float x = clamp(clip.x / max(clip.w,1.e-8)*.5+.5,0.,.9999999)*drawingSize.x;
  vec2 factor = diskFactors(x);`,
    )
  )
}

const shaders: Record<string, (source: string) => string> = {
  'shaders/stars.vert.glsl': starMask,
  'shaders/atmosphere.glsl': atmosphere,
  'shaders/guides.frag.glsl': (source) =>
    split +
    inject(source, 'vec2 factor = diskScale;', 'vec2 factor = diskFactors(gl_FragCoord.x);'),
}

function renderer(source: string) {
  let code = inject(
    source,
    'resources.push(illumination)',
    `resources.push(illumination)
    const scales = new Vector4(1,1,1,1)
    const glare = new Vector2()
    const cut = {value: -1}
    const solarDetail = {value:false}
    Object.assign(illumination.uniforms, {studyScale:{value:scales},studyGlare:{value:glare},studyCutPx:cut,reduceSolarGlare:solarDetail})`,
  )
  const draw = 'flash.visible = illumination.setFlash('
  code = inject(
    code,
    draw,
    `const {leftSun, leftMoon, leftGlare, rightSun, rightMoon, rightGlare, split} = diskDisplay
    const xCut = resolution.x * split
    if (solarDetail.value !== diskDisplay.reduceGlare || cut.value !== xCut || scales.x !== leftSun || scales.y !== leftMoon ||
        scales.z !== rightSun || scales.w !== rightMoon || glare.x !== leftGlare || glare.y !== rightGlare) {
      solarDetail.value = diskDisplay.reduceGlare
      glare.set(leftGlare,rightGlare)
      cut.value = xCut
      scales.set(leftSun,leftMoon,rightSun,rightMoon)
      sky.invalidateDisks()
    }
    ` + draw,
  )
  code = inject(
    code,
    'renderer.debug.onShaderError = () => {',
    `renderer.debug.onShaderError = (gl,program,vs,fs) => {
    console.error('Apparent scale shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
  )
  return `import {display as diskDisplay} from '../../tools/visual/apparent/display'\n` + code
}

const scripts: Record<string, (source: string) => string> = {
  'observer/useObserver.ts': observeStudy,
  'renderer/renderer.ts': renderer,
  'renderer/guidesLines.ts': (source) =>
    inject(
      source,
      'sunRadius: light.sunRadius,',
      `sunRadius: light.sunRadius,
      studyScale: light.studyScale,
      studyCutPx: light.studyCutPx,`,
    ),
}

export function apparentPlugin() {
  const bound = new Set<string>()
  return {
    name: 'emberwane-apparent-scale',
    apply: 'build',
    enforce: 'pre',
    load(this: void, id) {
      const [path, query] = id.split('?')
      if (!path || query !== 'raw') return
      const file = path.split('/src/renderer/').at(-1)
      if (!file || !Object.hasOwn(shaders, file)) return
      bound.add(file)
      const shader = shaders[file]!(readFileSync(path, 'utf8'))
      return 'export default ' + JSON.stringify(shader)
    },
    transform(this: void, source, id) {
      const file = id.split('/src/').at(-1)
      if (!file || !Object.hasOwn(scripts, file)) return
      bound.add(file)
      return scripts[file]!(source)
    },
    buildEnd(this: void, error) {
      if (error) return
      for (const file of [...Object.keys(scripts), ...Object.keys(shaders)])
        if (!bound.has(file)) throw Error('Apparent study integration missing: ' + file)
    },
  } satisfies Plugin
}
